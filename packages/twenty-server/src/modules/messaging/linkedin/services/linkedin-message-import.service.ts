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
  LINKEDIN_OFF_HOURS_POLL_INTERVAL_MINUTES,
  LINKEDIN_SYNC_INTER_REQUEST_DELAY_MAX_MS,
  LINKEDIN_SYNC_INTER_REQUEST_DELAY_MIN_MS,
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
  computeJitteredNextPollDate,
  normalizeLinkedInProfileUrl,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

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

    if (!messageChannel.isSyncEnabled || isDefined(connectedAccount.authFailedAt)) {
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
      const isInitialSync = lastCursorMs === 0;
      const conversations = isInitialSync
        ? allConversations.slice(0, LINKEDIN_INITIAL_SYNC_MAX_CONVERSATIONS)
        : allConversations;

      const messagesToPersist: LinkedInVoyagerMessage[] = [];
      let newestCursorMs = lastCursorMs;
      let eventFetchCount = 0;

      for (const conversation of conversations) {
        if (
          lastCursorMs > 0 &&
          conversation.lastActivityAtMs > 0 &&
          conversation.lastActivityAtMs <= lastCursorMs
        ) {
          continue;
        }

        const embeddedMessages = conversation.embeddedMessages ?? [];
        const newEmbeddedMessages = embeddedMessages.filter(
          (message) => lastCursorMs === 0 || message.createdAtMs > lastCursorMs,
        );
        const embeddedCoversLatestActivity =
          !isInitialSync &&
          newEmbeddedMessages.length > 0 &&
          embeddedMessages.some(
            (message) => message.createdAtMs <= lastCursorMs,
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
          if (lastCursorMs > 0 && event.createdAtMs <= lastCursorMs) {
            continue;
          }

          messagesToPersist.push(event);

          if (event.createdAtMs > newestCursorMs) {
            newestCursorMs = event.createdAtMs;
          }
        }
      }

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
        const formattedMessages = messagesToPersist.map((message) =>
          this.toMessageWithParticipants({
            message,
            ownProfileUrl,
            ownMemberUrn: connectedAccount.externalAccountId,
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

      await this.connectedAccountRepository.update(
        { id: connectedAccount.id, workspaceId },
        {
          oidcTokenClaims: {
            ...config,
            lastSyncCursorMs: newestCursorMs > 0 ? newestCursorMs : null,
            nextPollAfter,
          } as Record<string, unknown>,
        } as Record<string, unknown>,
      );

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

  private toMessageWithParticipants({
    message,
    ownProfileUrl,
    ownMemberUrn,
  }: {
    message: LinkedInVoyagerMessage;
    ownProfileUrl: string;
    ownMemberUrn: string | null;
  }): MessageWithParticipants {
    const isOutgoing =
      normalizeLinkedInProfileUrl(message.sender.profileUrl) ===
        ownProfileUrl ||
      (isDefined(ownMemberUrn) &&
        toLinkedInMailboxUrn(message.sender.urn) ===
          toLinkedInMailboxUrn(ownMemberUrn));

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
      attachments: [],
      participants: [
        {
          role: MessageParticipantRole.FROM,
          handle: normalizeLinkedInProfileUrl(message.sender.profileUrl),
          displayName: message.sender.name,
        },
        ...message.recipients.map((recipient) => ({
          role: MessageParticipantRole.TO,
          handle: normalizeLinkedInProfileUrl(recipient.profileUrl),
          displayName: recipient.name,
        })),
      ],
    };
  }
}
