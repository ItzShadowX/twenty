import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import {
  ConnectedAccountProvider,
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
  MessageParticipantRole,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { CacheLockException } from 'src/engine/core-modules/cache-lock/exceptions/cache-lock.exception';
import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { APP_INGESTION_LOCK_OPTIONS } from 'src/engine/metadata-modules/message-channel/constants/app-ingestion-lock-options.constant';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { buildAppIngestionLockKey } from 'src/engine/metadata-modules/message-channel/utils/build-app-ingestion-lock-key.util';
import { PersonHandleFieldService } from 'src/modules/match-participant/person-handle-field/person-handle-field.service';
import { MessageDirection } from 'src/modules/messaging/common/enums/message-direction.enum';
import { MessagingSaveMessagesAndEnqueueContactCreationService } from 'src/modules/messaging/message-import-manager/services/messaging-save-messages-and-enqueue-contact-creation.service';
import { type MessageWithParticipants } from 'src/modules/messaging/message-import-manager/types/message.type';
import {
  LINKEDIN_INITIAL_SYNC_MAX_CONVERSATIONS,
  LINKEDIN_MAX_VANITY_LOOKUPS_PER_SYNC,
  LINKEDIN_OFF_HOURS_POLL_INTERVAL_MINUTES,
  LINKEDIN_PROXY_HEALTH_CHECK_INTERVAL_MS,
  LINKEDIN_SYNC_INTER_REQUEST_DELAY_MAX_MS,
  LINKEDIN_SYNC_INTER_REQUEST_DELAY_MIN_MS,
  LINKEDIN_VANITY_MAP_MAX_ENTRIES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { LinkedInChannelException } from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import {
  isWithinLinkedInActiveHours,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import { type LinkedInVoyagerMessage } from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';
import {
  canonicalizeLinkedInParticipantHandle,
  computeJitteredNextPollDate,
  isOpaqueLinkedInMemberUrl,
  normalizeLinkedInProfileUrl,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

const LINKEDIN_VANITY_CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const LINKEDIN_SYNC_CURSOR_OVERLAP_MS = 60_000;

@Injectable()
export class LinkedInMessageImportService {
  private readonly logger = new Logger(LinkedInMessageImportService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository: Repository<ConnectedAccountEntity>,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly safetyGuard: LinkedInSafetyGuardService,
    private readonly saveMessagesService: MessagingSaveMessagesAndEnqueueContactCreationService,
    private readonly personHandleFieldService: PersonHandleFieldService,
    private readonly cacheLockService: CacheLockService,
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly cacheStorage: CacheStorageService,
  ) {}

  async syncChannel({
    workspaceId,
    messageChannelId,
    force = false,
  }: {
    workspaceId: string;
    messageChannelId: string;
    force?: boolean;
  }): Promise<{ syncedCount: number }> {
    try {
      return await this.cacheLockService.withLock(
        () =>
          this.syncChannelLocked({
            workspaceId,
            messageChannelId,
            force,
          }),
        `linkedin:channel-sync:${workspaceId}:${messageChannelId}`,
        { ttl: 180_000, maxRetries: 1, ms: 50 },
      );
    } catch (error) {
      if (error instanceof CacheLockException) {
        return { syncedCount: 0 };
      }

      throw error;
    }
  }

  private async syncChannelLocked({
    workspaceId,
    messageChannelId,
    force = false,
  }: {
    workspaceId: string;
    messageChannelId: string;
    force?: boolean;
  }): Promise<{ syncedCount: number }> {
    const messageChannel = await this.messageChannelRepository.findOne({
      where: { id: messageChannelId, workspaceId },
      relations: { connectedAccount: true },
    });

    if (
      !isDefined(messageChannel) ||
      !isDefined(messageChannel.connectedAccount) ||
      messageChannel.connectedAccount.provider !==
        ConnectedAccountProvider.LINKEDIN
    ) {
      return { syncedCount: 0 };
    }

    const { connectedAccount } = messageChannel;

    if (
      !messageChannel.isSyncEnabled ||
      isDefined(connectedAccount.authFailedAt)
    ) {
      return { syncedCount: 0 };
    }

    if (
      !force &&
      isDefined(messageChannel.throttleRetryAfter) &&
      messageChannel.throttleRetryAfter.getTime() > Date.now()
    ) {
      return { syncedCount: 0 };
    }

    const config = this.credentialsService.readConfig(connectedAccount);

    if (
      !force &&
      isDefined(config.nextPollAfter) &&
      Date.parse(config.nextPollAfter) > Date.now()
    ) {
      return { syncedCount: 0 };
    }

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

    try {
      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      const allConversations = await this.voyagerClient.fetchConversations(
        credentials,
        memberUrn,
        clientOptions,
      );
      const lastCursorMs = config.lastSyncCursorMs ?? 0;
      const effectiveCursorMs =
        lastCursorMs > 0
          ? Math.max(0, lastCursorMs - LINKEDIN_SYNC_CURSOR_OVERLAP_MS)
          : 0;
      const isInitialSync = lastCursorMs === 0;
      const conversations = isInitialSync
        ? allConversations.slice(0, LINKEDIN_INITIAL_SYNC_MAX_CONVERSATIONS)
        : allConversations;

      const messagesToPersist: LinkedInVoyagerMessage[] = [];
      let newestCursorMs = lastCursorMs;
      let eventFetchCount = 0;

      for (const conversation of conversations) {
        if (
          effectiveCursorMs > 0 &&
          conversation.lastActivityAtMs > 0 &&
          conversation.lastActivityAtMs <= effectiveCursorMs
        ) {
          continue;
        }

        const embeddedMessages = conversation.embeddedMessages ?? [];
        const newEmbeddedMessages = embeddedMessages.filter(
          (message) =>
            effectiveCursorMs === 0 || message.createdAtMs > effectiveCursorMs,
        );
        const embeddedCoversLatestActivity =
          !isInitialSync &&
          newEmbeddedMessages.length > 0 &&
          embeddedMessages.some(
            (message) => message.createdAtMs <= effectiveCursorMs,
          );

        let events: LinkedInVoyagerMessage[];

        if (embeddedCoversLatestActivity) {
          events = newEmbeddedMessages;
        } else {
          if (eventFetchCount > 0) {
            await this.sleepBetweenRequests();
          }

          events = await this.voyagerClient.fetchConversationEvents(
            credentials,
            conversation.conversationUrn,
            conversation.participants,
            clientOptions,
          );
          eventFetchCount += 1;
        }

        for (const event of events) {
          if (effectiveCursorMs > 0 && event.createdAtMs <= effectiveCursorMs) {
            continue;
          }

          messagesToPersist.push(event);

          if (
            event.hasSyntheticTimestamp !== true &&
            event.createdAtMs > newestCursorMs
          ) {
            newestCursorMs = event.createdAtMs;
          }
        }
      }

      let updatedVanityMap: Record<string, string> = {
        ...(config.vanityUrlByMailboxUrn ?? {}),
      };

      if (messagesToPersist.length > 0) {
        const personHandleField = isDefined(
          messageChannel.participantHandleFieldUniversalIdentifier,
        )
          ? await this.personHandleFieldService.findByUniversalIdentifier({
              workspaceId,
              fieldUniversalIdentifier:
                messageChannel.participantHandleFieldUniversalIdentifier,
            })
          : null;

        const ownProfileUrl = normalizeLinkedInProfileUrl(
          connectedAccount.handle,
        );
        const ownMailboxUrn = isDefined(connectedAccount.externalAccountId)
          ? toLinkedInMailboxUrn(connectedAccount.externalAccountId)
          : null;
        const vanityUrlByMailboxUrn = await this.resolveVanityUrlsForMessages({
          workspaceId,
          messages: messagesToPersist,
          persistedVanityMap: updatedVanityMap,
          ownMailboxUrn,
          credentials,
          clientOptions,
        });

        updatedVanityMap = this.trimVanityMap(
          Object.fromEntries(vanityUrlByMailboxUrn.entries()),
        );

        const formattedMessages = messagesToPersist.map((message) =>
          this.toMessageWithParticipants({
            message,
            ownProfileUrl,
            ownMemberUrn: connectedAccount.externalAccountId,
            vanityUrlByMailboxUrn,
          }),
        );

        await this.cacheLockService.withLock(
          async () => {
            await this.saveMessagesService.saveMessagesAndEnqueueContactCreation(
              {
                messagesToSave: formattedMessages,
                messageChannel,
                connectedAccount,
                workspaceId,
                folderLinkUpdate: 'add',
                personHandleField: personHandleField ?? undefined,
              },
            );
          },
          buildAppIngestionLockKey({ workspaceId, messageChannelId }),
          APP_INGESTION_LOCK_OPTIONS,
        );
      }

      const proxyCheckUpdate = await this.maybeCheckProxyDrift({
        proxyUrl: clientOptions.proxyUrl,
        initialProxyIp: config.initialProxyIp ?? null,
        initialProxyCountry: config.initialProxyCountry ?? null,
        lastProxyCheckedAt: config.lastProxyCheckedAt ?? null,
        messageChannelId,
      });

      const inActiveHours = isWithinLinkedInActiveHours({
        activeHoursEnabled: config.activeHoursEnabled,
        activeHoursStart: config.activeHoursStart,
        activeHoursEnd: config.activeHoursEnd,
        timezone: config.timezone,
      });
      const effectiveIntervalMinutes = inActiveHours
        ? config.pollIntervalMinutes
        : Math.max(
            config.pollIntervalMinutes,
            LINKEDIN_OFF_HOURS_POLL_INTERVAL_MINUTES,
          );
      const nextPollAfter = computeJitteredNextPollDate(
        effectiveIntervalMinutes,
      ).toISOString();

      await this.credentialsService.mergeChannelConfigAtomically({
        workspaceId,
        connectedAccountId: connectedAccount.id,
        buildPatch: (latestConfig) => ({
          vanityUrlByMailboxUrn: this.trimVanityMap({
            ...(latestConfig.vanityUrlByMailboxUrn ?? {}),
            ...updatedVanityMap,
          }),
          ...proxyCheckUpdate,
          lastSyncCursorMs:
            newestCursorMs > (latestConfig.lastSyncCursorMs ?? 0)
              ? newestCursorMs
              : (latestConfig.lastSyncCursorMs ?? null),
          nextPollAfter,
        }),
      });

      await this.messageChannelRepository.update(
        { id: messageChannel.id, workspaceId },
        {
          syncedAt: new Date(),
          syncStatus: MessageChannelSyncStatus.ACTIVE,
          syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
          throttleFailureCount: 0,
          throttleRetryAfter: null,
        },
      );

      return { syncedCount: messagesToPersist.length };
    } catch (error) {
      if (
        error instanceof LinkedInChannelException &&
        error.shouldTripCircuitBreaker
      ) {
        await this.safetyGuard.tripCircuitBreaker({
          workspaceId,
          connectedAccountId: connectedAccount.id,
          messageChannelId: messageChannel.id,
          reason: error.message,
        });
      } else {
        const retryAfter = await this.safetyGuard.recordTransientSyncFailure({
          workspaceId,
          messageChannelId: messageChannel.id,
          currentFailureCount: messageChannel.throttleFailureCount,
        });

        this.logger.warn(
          `LinkedIn sync failed for channel ${messageChannelId} (backing off until ${retryAfter.toISOString()}): ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      throw error;
    }
  }

  private async sleepBetweenRequests(): Promise<void> {
    const delayMs = Math.round(
      LINKEDIN_SYNC_INTER_REQUEST_DELAY_MIN_MS +
        Math.random() *
          (LINKEDIN_SYNC_INTER_REQUEST_DELAY_MAX_MS -
            LINKEDIN_SYNC_INTER_REQUEST_DELAY_MIN_MS),
    );

    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  private async resolveVanityUrlsForMessages({
    workspaceId,
    messages,
    persistedVanityMap,
    ownMailboxUrn,
    credentials,
    clientOptions,
  }: {
    workspaceId: string;
    messages: LinkedInVoyagerMessage[];
    persistedVanityMap: Record<string, string>;
    ownMailboxUrn: string | null;
    credentials: ReturnType<
      LinkedInChannelCredentialsService['extractCredentialsOrThrow']
    >;
    clientOptions: ReturnType<
      LinkedInChannelCredentialsService['buildClientOptions']
    >;
  }): Promise<Map<string, string>> {
    const map = new Map<string, string>(Object.entries(persistedVanityMap));
    const unknownOpaqueUrns = new Set<string>();

    const inspectParticipant = (participant: {
      urn: string;
      profileUrl: string;
    }) => {
      const mailboxUrn = toLinkedInMailboxUrn(participant.urn);

      if (isDefined(ownMailboxUrn) && mailboxUrn === ownMailboxUrn) {
        return;
      }

      if (map.has(mailboxUrn)) {
        return;
      }

      if (isOpaqueLinkedInMemberUrl(participant.profileUrl)) {
        unknownOpaqueUrns.add(mailboxUrn);
      }
    };

    for (const message of messages) {
      inspectParticipant(message.sender);

      for (const recipient of message.recipients) {
        inspectParticipant(recipient);
      }
    }

    // Check Redis cache first before making any LinkedIn profile lookup
    const stillUnresolved: string[] = [];

    for (const mailboxUrn of unknownOpaqueUrns) {
      const cached = await this.cacheStorage.get<string>(
        `linkedin:vanity-url:${workspaceId}:${mailboxUrn}`,
      );

      if (cached) {
        map.set(mailboxUrn, cached);
      } else {
        stillUnresolved.push(mailboxUrn);
      }
    }

    // Lazily resolve up to LINKEDIN_MAX_VANITY_LOOKUPS_PER_SYNC opaque member URNs per sync
    const toResolve = stillUnresolved.slice(
      0,
      LINKEDIN_MAX_VANITY_LOOKUPS_PER_SYNC,
    );

    for (const mailboxUrn of toResolve) {
      await this.sleepBetweenRequests();

      const resolvedVanityUrl =
        await this.voyagerClient.resolveProfileVanityByMemberUrn(
          credentials,
          mailboxUrn,
          clientOptions,
        );

      if (isDefined(resolvedVanityUrl)) {
        map.set(mailboxUrn, resolvedVanityUrl);
        await this.cacheStorage.set(
          `linkedin:vanity-url:${workspaceId}:${mailboxUrn}`,
          resolvedVanityUrl,
          LINKEDIN_VANITY_CACHE_TTL_MS,
        );
      }
    }

    return map;
  }

  private trimVanityMap(
    entries: Record<string, string>,
  ): Record<string, string> {
    const pairs = Object.entries(entries);

    if (pairs.length <= LINKEDIN_VANITY_MAP_MAX_ENTRIES) {
      return entries;
    }

    return Object.fromEntries(pairs.slice(-LINKEDIN_VANITY_MAP_MAX_ENTRIES));
  }

  private async maybeCheckProxyDrift({
    proxyUrl,
    initialProxyIp,
    initialProxyCountry,
    lastProxyCheckedAt,
    messageChannelId,
  }: {
    proxyUrl?: string | null;
    initialProxyIp: string | null;
    initialProxyCountry: string | null;
    lastProxyCheckedAt: string | null;
    messageChannelId: string;
  }): Promise<Record<string, unknown>> {
    if (!isDefined(proxyUrl) || proxyUrl.trim().length === 0) {
      return {};
    }

    const lastCheckedMs = isDefined(lastProxyCheckedAt)
      ? Date.parse(lastProxyCheckedAt)
      : 0;

    if (
      Number.isFinite(lastCheckedMs) &&
      Date.now() - lastCheckedMs < LINKEDIN_PROXY_HEALTH_CHECK_INTERVAL_MS
    ) {
      return {};
    }

    const ipInfo = await this.voyagerClient.checkProxyExitIp(proxyUrl);

    if (!isDefined(ipInfo)) {
      return {
        lastProxyCheckedAt: new Date().toISOString(),
      };
    }

    const resolvedInitialIp = initialProxyIp ?? ipInfo.ip;
    const resolvedInitialCountry = initialProxyCountry ?? ipInfo.country;
    let proxyDriftWarning: string | null = null;

    if (
      isDefined(resolvedInitialCountry) &&
      isDefined(ipInfo.country) &&
      resolvedInitialCountry !== ipInfo.country
    ) {
      proxyDriftWarning = `Proxy exit country changed from ${resolvedInitialCountry} to ${ipInfo.country} (${ipInfo.ip})`;
      this.logger.warn(
        `LinkedIn proxy country drift for channel ${messageChannelId}: ${proxyDriftWarning}`,
      );
    }

    return {
      initialProxyIp: resolvedInitialIp,
      initialProxyCountry: resolvedInitialCountry,
      lastProxyIp: ipInfo.ip,
      lastProxyCountry: ipInfo.country,
      lastProxyCheckedAt: new Date().toISOString(),
      proxyDriftWarning,
    };
  }

  private toMessageWithParticipants({
    message,
    ownProfileUrl,
    ownMemberUrn,
    vanityUrlByMailboxUrn,
  }: {
    message: LinkedInVoyagerMessage;
    ownProfileUrl: string;
    ownMemberUrn: string | null;
    vanityUrlByMailboxUrn: Map<string, string>;
  }): MessageWithParticipants {
    const ownMailboxUrn = isDefined(ownMemberUrn)
      ? toLinkedInMailboxUrn(ownMemberUrn)
      : null;
    const resolveHandle = (participant: {
      urn: string;
      profileUrl: string;
    }): string => {
      const mailboxUrn = toLinkedInMailboxUrn(participant.urn);

      if (isDefined(ownMailboxUrn) && mailboxUrn === ownMailboxUrn) {
        return canonicalizeLinkedInParticipantHandle(ownProfileUrl);
      }

      const cachedVanityUrl = vanityUrlByMailboxUrn.get(mailboxUrn);

      if (isDefined(cachedVanityUrl)) {
        return canonicalizeLinkedInParticipantHandle(cachedVanityUrl);
      }

      return canonicalizeLinkedInParticipantHandle(participant.profileUrl);
    };

    const isOutgoing =
      normalizeLinkedInProfileUrl(message.sender.profileUrl) ===
        ownProfileUrl ||
      (isDefined(ownMailboxUrn) &&
        toLinkedInMailboxUrn(message.sender.urn) === ownMailboxUrn);

    return {
      externalId: message.externalId,
      headerMessageId: `linkedin:${message.externalId}`,
      messageThreadExternalId: message.conversationUrn,
      subject: '',
      text: message.text,
      receivedAt: new Date(message.createdAtMs),
      isDraft: false,
      direction: isOutgoing
        ? MessageDirection.OUTGOING
        : MessageDirection.INCOMING,
      attachments: (message.attachments ?? []).map((attachment) => ({
        externalId: attachment.path,
        filename: attachment.filename,
        size: 0,
        contentType: 'application/octet-stream',
        isInline: false,
      })),
      participants: [
        {
          role: MessageParticipantRole.FROM,
          handle: resolveHandle(message.sender),
          displayName: message.sender.name,
        },
        ...message.recipients.map((recipient) => ({
          role: MessageParticipantRole.TO,
          handle: resolveHandle(recipient),
          displayName: recipient.name,
        })),
      ],
    };
  }
}
