import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isNonEmptyString } from '@sniptt/guards';
import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import {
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

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ConnectedAccountMetadataService } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { MessageChannelMetadataService } from 'src/engine/metadata-modules/message-channel/message-channel-metadata.service';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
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
  computeEffectiveLinkedInLimits,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import { type LinkedInChannelConfig } from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';
import {
  computeJitteredNextPollDate,
  formatProxyHostDisplay,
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
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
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
    displayName,
    proxyUrl,
    userAgent,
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
    displayName?: string;
    proxyUrl?: string;
    userAgent?: string;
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

    if (!isNonEmptyString(trimmedLiAt) || !isNonEmptyString(trimmedJsessionId)) {
      throw new LinkedInChannelException(
        'Both li_at and JSESSIONID cookies are required',
        LinkedInChannelExceptionCode.INVALID_COOKIES,
      );
    }

    const proxyHostDisplay = isNonEmptyString(trimmedProxyUrl)
      ? this.parseProxyDisplayOrThrow(trimmedProxyUrl)
      : null;

    const profile = await this.voyagerClient.verifySession(
      { liAt: trimmedLiAt, jsessionId: trimmedJsessionId },
      {
        proxyUrl: isNonEmptyString(trimmedProxyUrl) ? trimmedProxyUrl : null,
        userAgent: isNonEmptyString(trimmedUserAgent) ? trimmedUserAgent : null,
      },
    );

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
        (channel) => channel.connectedAccount?.handle === profile.profileUrl,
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
      userAgent: isNonEmptyString(trimmedUserAgent) ? trimmedUserAgent : null,
      encryptedProxyUrl: isNonEmptyString(trimmedProxyUrl)
        ? this.credentialsService.encryptSecret(trimmedProxyUrl, workspaceId)
        : null,
      proxyHostDisplay,
      dailySendLimit: clampedDailyLimit,
      hourlySendLimit: clampedHourlyLimit,
      dailyNewConversationLimit: clampedDailyNewConvLimit,
      isWarmupEnabled: isWarmupEnabled ?? true,
      pollIntervalMinutes: clampedPollInterval,
      activeHoursEnabled: activeHoursEnabled ?? true,
      activeHoursStart: clampedActiveStart,
      activeHoursEnd: clampedActiveEnd,
      timezone: normalizedTimezone,
      nextPollAfter: computeJitteredNextPollDate(
        clampedPollInterval,
      ).toISOString(),
      lastSyncCursorMs: null,
    };

    const connectedAccount = await this.connectedAccountMetadataService.create({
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

    const messageChannel = await this.messageChannelMetadataService.create({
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
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy:
        MessageChannelContactAutoCreationPolicy.SENT_AND_RECEIVED,
      excludeGroupEmails: false,
      excludeNonProfessionalEmails: false,
      pendingGroupEmailsAction: MessageChannelPendingGroupEmailsAction.NONE,
    });

    await this.enqueueSync({
      workspaceId,
      messageChannelId: messageChannel.id,
      force: true,
    });

    const reloaded = await this.messageChannelRepository.findOneOrFail({
      where: { id: messageChannel.id, workspaceId },
      relations: { connectedAccount: true },
    });

    return this.toDTO(reloaded);
  }

  async updateChannel({
    id,
    workspaceId,
    liAt,
    jsessionId,
    displayName,
    proxyUrl,
    clearProxy,
    userAgent,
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
    displayName?: string | null;
    proxyUrl?: string;
    clearProxy?: boolean;
    userAgent?: string | null;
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
      nextProxyHostDisplay = this.parseProxyDisplayOrThrow(trimmedProxy);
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

    if (credentialsChanged || proxyChanged) {
      await this.voyagerClient.verifySession(
        { liAt: nextLiAt, jsessionId: nextJsessionId },
        {
          proxyUrl: nextProxyUrl,
          userAgent: nextUserAgent,
        },
      );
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

    const nextConfig: LinkedInChannelConfig = {
      ...existingConfig,
      userAgent: nextUserAgent,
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
    };

    await this.connectedAccountRepository.update(
      { id: connectedAccount.id, workspaceId },
      {
        ...(credentialsChanged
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
          : {}),
        oidcTokenClaims: nextConfig as Record<string, unknown>,
      } as Record<string, unknown>,
    );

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
        ...(isContactAutoCreationEnabled !== undefined
          ? { isContactAutoCreationEnabled }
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

  private parseProxyDisplayOrThrow(proxyUrl: string): string {
    try {
      const parsed = new URL(proxyUrl);

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only http:// and https:// proxy URLs are supported');
      }

      return formatProxyHostDisplay(proxyUrl);
    } catch (error) {
      throw new LinkedInChannelException(
        error instanceof Error ? error.message : 'Invalid proxy URL',
        LinkedInChannelExceptionCode.PROXY_ERROR,
      );
    }
  }

  private async toDTO(
    channel: MessageChannelEntity,
  ): Promise<LinkedInChannelDTO> {
    const { connectedAccount } = channel;
    const config = this.credentialsService.readConfig(connectedAccount);
    const usage = await this.safetyGuard.getQuotaUsage(connectedAccount.id);
    const { effectiveDailySendLimit, effectiveDailyNewConversationLimit } =
      computeEffectiveLinkedInLimits({
        dailySendLimit: config.dailySendLimit,
        dailyNewConversationLimit: config.dailyNewConversationLimit,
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
      pollIntervalMinutes: config.pollIntervalMinutes,
      activeHoursEnabled: config.activeHoursEnabled,
      activeHoursStart: config.activeHoursStart,
      activeHoursEnd: config.activeHoursEnd,
      timezone: config.timezone,
      proxyHostDisplay: config.proxyHostDisplay ?? null,
      hasProxy: isDefined(config.encryptedProxyUrl),
      userAgent: config.userAgent ?? null,
      createdAt: channel.createdAt.toISOString(),
    };
  }
}
