import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import {
  CommunicationChannelKind,
  ConnectedAccountProvider,
  MessageChannelContactAutoCreationPolicy,
  MessageChannelPendingGroupEmailsAction,
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
  MessageChannelType,
  MessageChannelVisibility,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ConnectedAccountMetadataService } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.service';
import { CommunicationRotationGroupMetadataService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-metadata.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { MessageChannelMetadataService } from 'src/engine/metadata-modules/message-channel/message-channel-metadata.service';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { type TestLinkedInProxyOutput } from 'src/modules/messaging/linkedin/dtos/test-linkedin-proxy.output';
import {
  LinkedInMessagesFetchJob,
  type LinkedInMessagesFetchJobData,
} from 'src/modules/messaging/linkedin/jobs/linkedin-messages-fetch.job';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import {
  computeEffectiveLinkedInConnectionLimits,
  computeEffectiveLinkedInLimits,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import { type LinkedInChannelConfig } from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';
import { validateProxyUrlSsrfOrThrow } from 'src/modules/messaging/linkedin/utils/linkedin-proxy-validation.util';
import {
  computeJitteredNextPollDate,
  formatProxyHostDisplay,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

@Injectable()
export class LinkedInChannelMetadataService {
  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository: Repository<ConnectedAccountEntity>,
    private readonly connectedAccountMetadataService: ConnectedAccountMetadataService,
    private readonly messageChannelMetadataService: MessageChannelMetadataService,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly safetyGuard: LinkedInSafetyGuardService,
    private readonly cacheLockService: CacheLockService,
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
    @Optional()
    private readonly rotationGroupMetadataService?: CommunicationRotationGroupMetadataService,
  ) {}

  async listChannels(workspaceId: string): Promise<LinkedInChannelDTO[]> {
    const channels = await this.messageChannelRepository.find({
      where: {
        workspaceId,
        type: MessageChannelType.APP,
        connectedAccount: {
          provider: ConnectedAccountProvider.LINKEDIN,
        },
      },
      relations: { connectedAccount: true },
      order: { createdAt: 'DESC' },
    });

    return Promise.all(channels.map((channel) => this.toDTO(channel)));
  }

  async createChannel({
    workspaceId,
    userWorkspaceId,
    liAt,
    jsessionId,
    extraCookies,
    displayName,
    proxyUrl,
    userAgent,
    secChUa,
    secChUaPlatform,
    conversationsQueryId,
    messagesQueryId,
    dailySendLimit,
    hourlySendLimit,
    dailyNewConversationLimit,
    isWarmupEnabled,
    pollIntervalMinutes,
    activeHoursEnabled,
    activeHoursStart,
    activeHoursEnd,
    timezone,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    liAt: string;
    jsessionId: string;
    extraCookies?: Record<string, string>;
    displayName?: string;
    proxyUrl?: string;
    userAgent?: string;
    secChUa?: string;
    secChUaPlatform?: string;
    conversationsQueryId?: string;
    messagesQueryId?: string;
    dailySendLimit?: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    pollIntervalMinutes?: number;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
  }): Promise<LinkedInChannelDTO> {
    const trimmedLiAt = liAt.trim();
    const trimmedJsessionId = jsessionId.trim();
    const trimmedProxyUrl = proxyUrl?.trim();
    const trimmedUserAgent = userAgent?.trim();

    if (
      !isNonEmptyString(trimmedLiAt) ||
      !isNonEmptyString(trimmedJsessionId)
    ) {
      throw new LinkedInChannelException(
        'Both li_at and JSESSIONID cookies are required',
        LinkedInChannelExceptionCode.INVALID_COOKIES,
      );
    }

    const proxyHostDisplay = isNonEmptyString(trimmedProxyUrl)
      ? await this.validateAndFormatProxyDisplayOrThrow(trimmedProxyUrl)
      : null;

    const profile = await this.voyagerClient.verifySession(
      {
        liAt: trimmedLiAt,
        jsessionId: trimmedJsessionId,
        ...(isDefined(extraCookies) ? { extraCookies } : {}),
      },
      {
        proxyUrl: isNonEmptyString(trimmedProxyUrl) ? trimmedProxyUrl : null,
        userAgent: isNonEmptyString(trimmedUserAgent) ? trimmedUserAgent : null,
        secChUa: isNonEmptyString(secChUa) ? secChUa : null,
        secChUaPlatform: isNonEmptyString(secChUaPlatform)
          ? secChUaPlatform
          : null,
      },
    );

    const proxyIpInfo = isNonEmptyString(trimmedProxyUrl)
      ? await this.voyagerClient.checkProxyExitIp(trimmedProxyUrl)
      : null;

    const createdChannelId = await this.cacheLockService.withLock(
      async () => {
        const existingChannels = await this.messageChannelRepository.find({
          where: {
            workspaceId,
            type: MessageChannelType.APP,
            connectedAccount: { provider: ConnectedAccountProvider.LINKEDIN },
          },
          relations: { connectedAccount: true },
        });

        if (
          existingChannels.some(
            (channel) =>
              channel.connectedAccount?.handle === profile.profileUrl,
          )
        ) {
          throw new LinkedInChannelException(
            `LinkedIn account ${profile.profileUrl} is already connected`,
            LinkedInChannelExceptionCode.DUPLICATE_CHANNEL,
          );
        }

        const resolvedDisplayName = isNonEmptyString(displayName?.trim())
          ? displayName.trim()
          : profile.fullName;

        const clampedDailyLimit =
          this.credentialsService.clampDailySendLimit(dailySendLimit);
        const clampedHourlyLimit =
          this.credentialsService.clampHourlySendLimit(hourlySendLimit);
        const clampedDailyNewConvLimit =
          this.credentialsService.clampDailyNewConversationLimit(
            dailyNewConversationLimit,
          );
        const clampedPollInterval =
          this.credentialsService.clampPollIntervalMinutes(pollIntervalMinutes);
        const clampedActiveStart = this.credentialsService.clampHour(
          activeHoursStart ?? 8,
        );
        const clampedActiveEnd = this.credentialsService.clampHour(
          activeHoursEnd ?? 20,
        );
        const normalizedTimezone =
          this.credentialsService.normalizeTimezone(timezone);

        const config: LinkedInChannelConfig = {
          userAgent: isNonEmptyString(trimmedUserAgent)
            ? trimmedUserAgent
            : null,
          secChUa: isNonEmptyString(secChUa) ? secChUa.trim() : null,
          secChUaPlatform: isNonEmptyString(secChUaPlatform)
            ? secChUaPlatform.trim()
            : null,
          encryptedExtraCookies: this.credentialsService.encryptExtraCookies(
            extraCookies,
            workspaceId,
          ),
          encryptedProxyUrl: isNonEmptyString(trimmedProxyUrl)
            ? this.credentialsService.encryptSecret(
                trimmedProxyUrl,
                workspaceId,
              )
            : null,
          proxyHostDisplay,
          initialProxyIp: proxyIpInfo?.ip ?? null,
          initialProxyCountry: proxyIpInfo?.country ?? null,
          lastProxyIp: proxyIpInfo?.ip ?? null,
          lastProxyCountry: proxyIpInfo?.country ?? null,
          lastProxyCheckedAt: isDefined(proxyIpInfo)
            ? new Date().toISOString()
            : null,
          proxyDriftWarning: null,
          conversationsQueryId: isNonEmptyString(conversationsQueryId)
            ? conversationsQueryId.trim()
            : null,
          messagesQueryId: isNonEmptyString(messagesQueryId)
            ? messagesQueryId.trim()
            : null,
          vanityUrlByMailboxUrn: {},
          dailySendLimit: clampedDailyLimit,
          hourlySendLimit: clampedHourlyLimit,
          dailyNewConversationLimit: clampedDailyNewConvLimit,
          isWarmupEnabled: isWarmupEnabled ?? true,
          pollIntervalMinutes: clampedPollInterval,
          activeHoursEnabled: activeHoursEnabled ?? true,
          activeHoursStart: clampedActiveStart,
          activeHoursEnd: clampedActiveEnd,
          timezone: normalizedTimezone,
          nextPollAfter:
            computeJitteredNextPollDate(clampedPollInterval).toISOString(),
          lastSyncCursorMs: null,
        };

        const connectedAccount =
          await this.connectedAccountMetadataService.create({
            workspaceId,
            handle: profile.profileUrl,
            provider: ConnectedAccountProvider.LINKEDIN,
            userWorkspaceId,
            accessToken: this.credentialsService.encryptSecret(
              trimmedLiAt,
              workspaceId,
            ),
            refreshToken: this.credentialsService.encryptSecret(
              trimmedJsessionId,
              workspaceId,
            ),
            externalAccountId: profile.memberUrn,
            oidcTokenClaims: config,
            scope: 'WORKSPACE',
          });

        try {
          const messageChannel =
            await this.messageChannelMetadataService.create({
              workspaceId,
              handle: profile.profileUrl,
              displayName: resolvedDisplayName,
              connectedAccountId: connectedAccount.id,
              type: MessageChannelType.APP,
              visibility: MessageChannelVisibility.SHARE_EVERYTHING,
              syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
              syncStatus: MessageChannelSyncStatus.ACTIVE,
              isSyncEnabled: true,
              participantHandleFieldUniversalIdentifier:
                STANDARD_OBJECTS.person.fields.linkedinLink.universalIdentifier,
              isContactAutoCreationEnabled: false,
              contactAutoCreationPolicy:
                MessageChannelContactAutoCreationPolicy.NONE,
              excludeGroupEmails: false,
              excludeNonProfessionalEmails: false,
              pendingGroupEmailsAction:
                MessageChannelPendingGroupEmailsAction.NONE,
            });

          await this.rotationGroupMetadataService
            ?.assignChannelToAutoAddGroupIfConfigured({
              workspaceId,
              messageChannelId: messageChannel.id,
              channelKind: CommunicationChannelKind.LINKEDIN,
            })
            .catch(() => undefined);

          return messageChannel.id;
        } catch (error) {
          await this.connectedAccountRepository
            .delete({ id: connectedAccount.id, workspaceId })
            .catch(() => undefined);
          throw error;
        }
      },
      `linkedin:create-channel:${workspaceId}:${profile.profileUrl}`,
      { ttl: 15_000, maxRetries: 40, ms: 100 },
    );

    await this.enqueueSync({
      workspaceId,
      messageChannelId: createdChannelId,
      force: true,
    });

    const reloaded = await this.messageChannelRepository.findOneOrFail({
      where: { id: createdChannelId, workspaceId },
      relations: { connectedAccount: true },
    });

    return this.toDTO(reloaded);
  }

  async updateChannel({
    id,
    workspaceId,
    liAt,
    jsessionId,
    extraCookies,
    displayName,
    proxyUrl,
    clearProxy,
    userAgent,
    secChUa,
    secChUaPlatform,
    conversationsQueryId,
    messagesQueryId,
    dailySendLimit,
    hourlySendLimit,
    dailyNewConversationLimit,
    isWarmupEnabled,
    pollIntervalMinutes,
    activeHoursEnabled,
    activeHoursStart,
    activeHoursEnd,
    timezone,
    isSyncEnabled,
    isContactAutoCreationEnabled,
  }: {
    id: string;
    workspaceId: string;
    liAt?: string;
    jsessionId?: string;
    extraCookies?: Record<string, string>;
    displayName?: string | null;
    proxyUrl?: string;
    clearProxy?: boolean;
    userAgent?: string | null;
    secChUa?: string | null;
    secChUaPlatform?: string | null;
    conversationsQueryId?: string | null;
    messagesQueryId?: string | null;
    dailySendLimit?: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    pollIntervalMinutes?: number;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
    isSyncEnabled?: boolean;
    isContactAutoCreationEnabled?: boolean;
  }): Promise<LinkedInChannelDTO> {
    const channel = await this.findLinkedInChannelOrThrow({ id, workspaceId });
    const { connectedAccount } = channel;
    const existingConfig = this.credentialsService.readConfig(connectedAccount);
    const existingCreds =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const existingClientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

    const nextLiAt = isNonEmptyString(liAt?.trim())
      ? liAt.trim()
      : existingCreds.liAt;
    const nextJsessionId = isNonEmptyString(jsessionId?.trim())
      ? jsessionId.trim()
      : existingCreds.jsessionId;
    const credentialsChanged =
      isNonEmptyString(liAt?.trim()) || isNonEmptyString(jsessionId?.trim());

    const trimmedProxy = proxyUrl?.trim();
    let nextProxyUrl = existingClientOptions.proxyUrl;
    let nextEncryptedProxy = existingConfig.encryptedProxyUrl ?? null;
    let nextProxyHostDisplay = existingConfig.proxyHostDisplay ?? null;
    let proxyChanged = false;

    if (clearProxy === true) {
      nextProxyUrl = null;
      nextEncryptedProxy = null;
      nextProxyHostDisplay = null;
      proxyChanged = true;
    } else if (isNonEmptyString(trimmedProxy)) {
      nextProxyHostDisplay =
        await this.validateAndFormatProxyDisplayOrThrow(trimmedProxy);
      nextProxyUrl = trimmedProxy;
      nextEncryptedProxy = this.credentialsService.encryptSecret(
        trimmedProxy,
        workspaceId,
      );
      proxyChanged = true;
    }

    const nextUserAgent =
      userAgent === undefined
        ? existingConfig.userAgent
        : isNonEmptyString(userAgent?.trim())
          ? userAgent.trim()
          : null;
    const nextSecChUa =
      secChUa === undefined
        ? (existingConfig.secChUa ?? null)
        : isNonEmptyString(secChUa?.trim())
          ? secChUa.trim()
          : null;
    const nextSecChUaPlatform =
      secChUaPlatform === undefined
        ? (existingConfig.secChUaPlatform ?? null)
        : isNonEmptyString(secChUaPlatform?.trim())
          ? secChUaPlatform.trim()
          : null;
    const nextEncryptedExtraCookies =
      extraCookies !== undefined
        ? this.credentialsService.encryptExtraCookies(extraCookies, workspaceId)
        : (existingConfig.encryptedExtraCookies ?? null);
    const nextConversationsQueryId =
      conversationsQueryId === undefined
        ? (existingConfig.conversationsQueryId ?? null)
        : isNonEmptyString(conversationsQueryId?.trim())
          ? conversationsQueryId.trim()
          : null;
    const nextMessagesQueryId =
      messagesQueryId === undefined
        ? (existingConfig.messagesQueryId ?? null)
        : isNonEmptyString(messagesQueryId?.trim())
          ? messagesQueryId.trim()
          : null;

    if (credentialsChanged || proxyChanged) {
      const verifiedProfile = await this.voyagerClient.verifySession(
        {
          liAt: nextLiAt,
          jsessionId: nextJsessionId,
          ...(isDefined(extraCookies)
            ? { extraCookies }
            : isDefined(existingCreds.extraCookies)
              ? { extraCookies: existingCreds.extraCookies }
              : {}),
        },
        {
          proxyUrl: nextProxyUrl,
          userAgent: nextUserAgent,
          secChUa: nextSecChUa,
          secChUaPlatform: nextSecChUaPlatform,
        },
      );

      if (credentialsChanged) {
        const expectedMailboxUrn = isNonEmptyString(
          connectedAccount.externalAccountId,
        )
          ? toLinkedInMailboxUrn(connectedAccount.externalAccountId)
          : null;
        const verifiedMailboxUrn = toLinkedInMailboxUrn(
          verifiedProfile.memberUrn,
        );
        const profileHandleMatches =
          verifiedProfile.profileUrl === connectedAccount.handle;
        const memberUrnMatches =
          !isDefined(expectedMailboxUrn) ||
          verifiedMailboxUrn === expectedMailboxUrn;

        if (!profileHandleMatches && !memberUrnMatches) {
          throw new LinkedInChannelException(
            `Reconnected LinkedIn session belongs to ${verifiedProfile.profileUrl}, which does not match ${connectedAccount.handle}`,
            LinkedInChannelExceptionCode.INVALID_INPUT,
            {
              userFriendlyMessage: msg`The LinkedIn account you signed into does not match this channel. Sign in with the same LinkedIn account or connect a new channel.`,
            },
          );
        }
      }
    }

    let nextProxyIpMeta: Partial<LinkedInChannelConfig> = {};

    if (proxyChanged) {
      if (isNonEmptyString(nextProxyUrl)) {
        const ipInfo = await this.voyagerClient.checkProxyExitIp(nextProxyUrl);

        nextProxyIpMeta = {
          initialProxyIp: ipInfo?.ip ?? null,
          initialProxyCountry: ipInfo?.country ?? null,
          lastProxyIp: ipInfo?.ip ?? null,
          lastProxyCountry: ipInfo?.country ?? null,
          lastProxyCheckedAt: isDefined(ipInfo)
            ? new Date().toISOString()
            : null,
          proxyDriftWarning: null,
        };
      } else {
        nextProxyIpMeta = {
          initialProxyIp: null,
          initialProxyCountry: null,
          lastProxyIp: null,
          lastProxyCountry: null,
          lastProxyCheckedAt: null,
          proxyDriftWarning: null,
        };
      }
    }

    const nextDailySendLimit =
      dailySendLimit !== undefined
        ? this.credentialsService.clampDailySendLimit(dailySendLimit)
        : existingConfig.dailySendLimit;
    const nextHourlySendLimit =
      hourlySendLimit !== undefined
        ? this.credentialsService.clampHourlySendLimit(hourlySendLimit)
        : existingConfig.hourlySendLimit;
    const nextDailyNewConversationLimit =
      dailyNewConversationLimit !== undefined
        ? this.credentialsService.clampDailyNewConversationLimit(
            dailyNewConversationLimit,
          )
        : existingConfig.dailyNewConversationLimit;
    const nextIsWarmupEnabled =
      isWarmupEnabled !== undefined
        ? isWarmupEnabled
        : existingConfig.isWarmupEnabled;
    const nextPollInterval =
      pollIntervalMinutes !== undefined
        ? this.credentialsService.clampPollIntervalMinutes(pollIntervalMinutes)
        : existingConfig.pollIntervalMinutes;
    const nextActiveHoursEnabled =
      activeHoursEnabled !== undefined
        ? activeHoursEnabled
        : existingConfig.activeHoursEnabled;
    const nextActiveHoursStart =
      activeHoursStart !== undefined
        ? this.credentialsService.clampHour(activeHoursStart)
        : existingConfig.activeHoursStart;
    const nextActiveHoursEnd =
      activeHoursEnd !== undefined
        ? this.credentialsService.clampHour(activeHoursEnd)
        : existingConfig.activeHoursEnd;
    const nextTimezone =
      timezone !== undefined
        ? this.credentialsService.normalizeTimezone(timezone)
        : existingConfig.timezone;

    await this.credentialsService.mergeChannelConfigAtomically({
      workspaceId,
      connectedAccountId: connectedAccount.id,
      extraAccountUpdate: credentialsChanged
        ? {
            accessToken: this.credentialsService.encryptSecret(
              nextLiAt,
              workspaceId,
            ),
            refreshToken: this.credentialsService.encryptSecret(
              nextJsessionId,
              workspaceId,
            ),
            authFailedAt: null,
            authFailedReason: null,
          }
        : undefined,
      buildPatch: () => ({
        ...nextProxyIpMeta,
        userAgent: nextUserAgent,
        secChUa: nextSecChUa,
        secChUaPlatform: nextSecChUaPlatform,
        encryptedExtraCookies: nextEncryptedExtraCookies,
        conversationsQueryId: nextConversationsQueryId,
        messagesQueryId: nextMessagesQueryId,
        encryptedProxyUrl: nextEncryptedProxy,
        proxyHostDisplay: nextProxyHostDisplay,
        dailySendLimit: nextDailySendLimit,
        hourlySendLimit: nextHourlySendLimit,
        dailyNewConversationLimit: nextDailyNewConversationLimit,
        isWarmupEnabled: nextIsWarmupEnabled,
        pollIntervalMinutes: nextPollInterval,
        activeHoursEnabled: nextActiveHoursEnabled,
        activeHoursStart: nextActiveHoursStart,
        activeHoursEnd: nextActiveHoursEnd,
        timezone: nextTimezone,
      }),
    });

    const nextIsSyncEnabled =
      isSyncEnabled !== undefined
        ? isSyncEnabled
        : credentialsChanged
          ? true
          : channel.isSyncEnabled;

    await this.messageChannelRepository.update(
      { id: channel.id, workspaceId },
      {
        ...(displayName !== undefined
          ? {
              displayName: isNonEmptyString(displayName?.trim())
                ? displayName.trim()
                : null,
            }
          : {}),
        isSyncEnabled: nextIsSyncEnabled,
        ...(credentialsChanged
          ? {
              syncStatus: MessageChannelSyncStatus.ACTIVE,
              syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
              throttleFailureCount: 0,
              throttleRetryAfter: null,
            }
          : {}),
        // Email-based contact auto-creation is incompatible with LinkedIn profile handles
        ...(isContactAutoCreationEnabled !== undefined
          ? {
              isContactAutoCreationEnabled: false,
              contactAutoCreationPolicy:
                MessageChannelContactAutoCreationPolicy.NONE,
            }
          : {}),
      },
    );

    if (credentialsChanged && nextIsSyncEnabled) {
      await this.enqueueSync({
        workspaceId,
        messageChannelId: channel.id,
        force: true,
      });
    }

    const updated = await this.messageChannelRepository.findOneOrFail({
      where: { id: channel.id, workspaceId },
      relations: { connectedAccount: true },
    });

    return this.toDTO(updated);
  }

  async deleteChannel({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<boolean> {
    const channel = await this.findLinkedInChannelOrThrow({ id, workspaceId });

    await this.connectedAccountMetadataService.delete({
      id: channel.connectedAccountId,
      workspaceId,
    });

    return true;
  }

  async triggerSync({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<boolean> {
    const channel = await this.findLinkedInChannelOrThrow({ id, workspaceId });

    await this.enqueueSync({
      workspaceId,
      messageChannelId: channel.id,
      force: true,
    });

    return true;
  }

  async testProxy(rawProxyUrl: string): Promise<TestLinkedInProxyOutput> {
    const trimmed = rawProxyUrl.trim();
    const proxyHostDisplay =
      await this.validateAndFormatProxyDisplayOrThrow(trimmed);
    const ipInfo = await this.voyagerClient.checkProxyExitIp(trimmed);

    if (!isDefined(ipInfo)) {
      return {
        ok: false,
        ip: null,
        country: null,
        proxyHostDisplay,
        errorMessage:
          'Could not connect through this proxy. Verify the host, port, and username/password.',
      };
    }

    return {
      ok: true,
      ip: ipInfo.ip,
      country: ipInfo.country,
      proxyHostDisplay,
      errorMessage: null,
    };
  }

  private async enqueueSync(data: LinkedInMessagesFetchJobData): Promise<void> {
    await this.messageQueueService.add<LinkedInMessagesFetchJobData>(
      LinkedInMessagesFetchJob.name,
      data,
      {
        workspaceId: data.workspaceId,
        isWorkspaceJob: true,
      },
    );
  }

  private async findLinkedInChannelOrThrow({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<MessageChannelEntity> {
    const channel = await this.messageChannelRepository.findOne({
      where: { id, workspaceId },
      relations: { connectedAccount: true },
    });

    if (
      !isDefined(channel) ||
      !isDefined(channel.connectedAccount) ||
      channel.connectedAccount.provider !== ConnectedAccountProvider.LINKEDIN
    ) {
      throw new LinkedInChannelException(
        `LinkedIn channel ${id} not found`,
        LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      );
    }

    return channel;
  }

  private async validateAndFormatProxyDisplayOrThrow(
    proxyUrl: string,
  ): Promise<string> {
    await validateProxyUrlSsrfOrThrow(proxyUrl);

    return formatProxyHostDisplay(proxyUrl);
  }

  private async toDTO(
    channel: MessageChannelEntity,
  ): Promise<LinkedInChannelDTO> {
    const { connectedAccount } = channel;
    const config = this.credentialsService.readConfig(connectedAccount);
    const [usage, queuedSendCount, connectionUsage] = await Promise.all([
      this.safetyGuard.getQuotaUsage(connectedAccount.id, config.timezone),
      this.safetyGuard.getQueuedSendCount(connectedAccount.id),
      this.safetyGuard.getConnectionQuotaUsage(
        connectedAccount.id,
        config.timezone,
      ),
    ]);
    const {
      effectiveDailySendLimit,
      effectiveDailyNewConversationLimit,
      warmupStage,
      warmupDayNumber,
    } = computeEffectiveLinkedInLimits({
      dailySendLimit: config.dailySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
    });
    const { effectiveDailyConnectionLimit, weeklyConnectionLimit } =
      computeEffectiveLinkedInConnectionLimits({
        isWarmupEnabled: config.isWarmupEnabled,
        accountCreatedAt: connectedAccount.createdAt,
      });

    return {
      id: channel.id,
      connectedAccountId: connectedAccount.id,
      handle: connectedAccount.handle,
      displayName: channel.displayName,
      isSyncEnabled: channel.isSyncEnabled,
      isContactAutoCreationEnabled: channel.isContactAutoCreationEnabled,
      syncStatus: channel.syncStatus,
      syncedAt: channel.syncedAt ? channel.syncedAt.toISOString() : null,
      authFailedAt: connectedAccount.authFailedAt
        ? connectedAccount.authFailedAt.toISOString()
        : null,
      authFailedReason: connectedAccount.authFailedReason ?? null,
      dailySendCount: usage.dailySendCount,
      dailySendLimit: config.dailySendLimit,
      effectiveDailySendLimit,
      hourlySendCount: usage.hourlySendCount,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationCount: usage.dailyNewConversationCount,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      effectiveDailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      warmupStage,
      warmupDayNumber,
      queuedSendCount,
      dailyConnectionCount: connectionUsage.dailyConnectionCount,
      effectiveDailyConnectionLimit,
      weeklyConnectionCount: connectionUsage.weeklyConnectionCount,
      weeklyConnectionLimit,
      queuedConnectionCount: connectionUsage.queuedConnectionCount,
      pollIntervalMinutes: config.pollIntervalMinutes,
      nextPollAfter: config.nextPollAfter ?? null,
      throttleRetryAfter: channel.throttleRetryAfter
        ? channel.throttleRetryAfter.toISOString()
        : null,
      throttleFailureCount: channel.throttleFailureCount ?? 0,
      activeHoursEnabled: config.activeHoursEnabled,
      activeHoursStart: config.activeHoursStart,
      activeHoursEnd: config.activeHoursEnd,
      timezone: config.timezone,
      proxyHostDisplay: config.proxyHostDisplay ?? null,
      hasProxy: isDefined(config.encryptedProxyUrl),
      lastProxyIp: config.lastProxyIp ?? null,
      lastProxyCountry: config.lastProxyCountry ?? null,
      proxyDriftWarning: config.proxyDriftWarning ?? null,
      hasCompanionCookies: isDefined(config.encryptedExtraCookies),
      userAgent: config.userAgent ?? null,
      createdAt: channel.createdAt.toISOString(),
    };
  }
}
