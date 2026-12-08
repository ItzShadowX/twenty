import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import {
  ConnectedAccountProvider,
  MessageParticipantRole,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { In, Repository } from 'typeorm';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { APP_INGESTION_LOCK_OPTIONS } from 'src/engine/metadata-modules/message-channel/constants/app-ingestion-lock-options.constant';
import { type SendAppChannelMessageOutput } from 'src/engine/metadata-modules/message-channel/dtos/send-app-channel-message.output';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { buildAppIngestionLockKey } from 'src/engine/metadata-modules/message-channel/utils/build-app-ingestion-lock-key.util';
import { PermissionsException } from 'src/engine/permissions/permissions.exception';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PersonHandleFieldService } from 'src/modules/match-participant/person-handle-field/person-handle-field.service';
import { MessageDirection } from 'src/modules/messaging/common/enums/message-direction.enum';
import { type MessageChannelMessageAssociationWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-channel-message-association.workspace-entity';
import { type MessageParticipantWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-participant.workspace-entity';
import { type MessageThreadTargetWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-thread-target.workspace-entity';
import { type MessageThreadWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-thread.workspace-entity';
import { type MessageWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message.workspace-entity';
import { MessagingSaveMessagesAndEnqueueContactCreationService } from 'src/modules/messaging/message-import-manager/services/messaging-save-messages-and-enqueue-contact-creation.service';
import { type PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';
import {
  LINKEDIN_POST_SEND_SYNC_DELAY_MAX_MS,
  LINKEDIN_POST_SEND_SYNC_DELAY_MIN_MS,
  LINKEDIN_VANITY_MAP_MAX_ENTRIES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { type LinkedInMessageSendJobData } from 'src/modules/messaging/linkedin/jobs/linkedin-message-send.job';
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
  computeNextActiveHoursDelayMs,
  isWithinLinkedInActiveHours,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import {
  canonicalizeLinkedInParticipantHandle,
  extractLinkedInVanitySlug,
  normalizeLinkedInProfileUrl,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

const LINKEDIN_VANITY_MAP_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const LINKEDIN_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const LINKEDIN_MESSAGE_SEND_JOB_NAME = 'LinkedInMessageSendJob';
const MAX_QUEUED_SEND_RESCHEDULES = 3;

const escapeSqlLikePattern = (value: string): string =>
  value.replace(/[\\%_]/g, (match) => `\\${match}`);

@Injectable()
export class LinkedInMessageSendService {
  private readonly logger = new Logger(LinkedInMessageSendService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository: Repository<ConnectedAccountEntity>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly safetyGuard: LinkedInSafetyGuardService,
    private readonly saveMessagesService: MessagingSaveMessagesAndEnqueueContactCreationService,
    private readonly personHandleFieldService: PersonHandleFieldService,
    private readonly cacheLockService: CacheLockService,
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly cacheStorage: CacheStorageService,
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {}

  async sendReply({
    workspaceId,
    messageChannelId,
    messageThreadId,
    text,
    idempotencyKey,
  }: {
    workspaceId: string;
    messageChannelId: string;
    messageThreadId: string;
    text: string;
    idempotencyKey?: string;
  }): Promise<SendAppChannelMessageOutput> {
    return this.runIdempotentSend({
      workspaceId,
      messageChannelId,
      scopeKey: `reply:${messageThreadId}`,
      idempotencyKey,
      fn: () =>
        this.sendReplyInternal({
          workspaceId,
          messageChannelId,
          messageThreadId,
          text,
        }),
    });
  }

  private async sendReplyInternal({
    workspaceId,
    messageChannelId,
    messageThreadId,
    text,
  }: {
    workspaceId: string;
    messageChannelId: string;
    messageThreadId: string;
    text: string;
  }): Promise<SendAppChannelMessageOutput> {
    const trimmedText = text.trim();

    if (!isNonEmptyString(trimmedText)) {
      throw new LinkedInChannelException(
        'Message text is required',
        LinkedInChannelExceptionCode.INVALID_INPUT,
        { userFriendlyMessage: msg`Please enter a message before sending.` },
      );
    }

    const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
      workspaceId,
      messageChannelId,
    });
    const { connectedAccount } = messageChannel;
    const config = this.credentialsService.readConfig(connectedAccount);

    const { conversationUrn, recipientParticipants } =
      await this.resolveThreadContextOrThrow({
        workspaceId,
        messageChannelId,
        messageThreadId,
        ownHandle: canonicalizeLinkedInParticipantHandle(
          connectedAccount.handle,
        ),
      });

    const admission = await this.safetyGuard.admitSendOrReserveSlot({
      connectedAccountId: connectedAccount.id,
      dailySendLimit: config.dailySendLimit,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      isNewConversation: false,
      activeHoursEnabled: config.activeHoursEnabled,
      activeHoursStart: config.activeHoursStart,
      activeHoursEnd: config.activeHoursEnd,
      timezone: config.timezone,
    });

    if (admission.mode === 'queued') {
      const originToken = randomUUID();
      const queuedExternalId = `linkedin-queued:${originToken}`;
      let persisted: { messageId: string; messageThreadId: string } | null =
        null;

      try {
        persisted = await this.persistSentMessage({
          workspaceId,
          messageChannel,
          externalId: queuedExternalId,
          conversationUrn,
          text: trimmedText,
          sentAt: new Date().toISOString(),
          recipients: recipientParticipants,
          isDraft: true,
        });

        await this.messageQueueService.add<LinkedInMessageSendJobData>(
          LINKEDIN_MESSAGE_SEND_JOB_NAME,
          {
            workspaceId,
            messageChannelId,
            connectedAccountId: connectedAccount.id,
            originToken,
            kind: 'reply',
            text: trimmedText,
            persistedMessageId: persisted.messageId,
            persistedMessageThreadId:
              persisted.messageThreadId || messageThreadId,
            conversationUrn,
          },
          {
            workspaceId,
            isWorkspaceJob: true,
            delay: admission.delayMs,
            retryLimit: 0,
          },
        );
      } catch (error) {
        await this.safetyGuard
          .releaseQueuedSendSlot(connectedAccount.id, {
            isNewConversation: false,
          })
          .catch(() => undefined);

        if (
          isDefined(persisted?.messageId) &&
          isNonEmptyString(persisted.messageId)
        ) {
          await this.deleteProvisionalMessage({
            workspaceId,
            messageId: persisted.messageId,
            messageThreadId: persisted.messageThreadId,
            deleteThreadIfEmpty: false,
          }).catch(() => undefined);
        }

        throw error;
      }

      this.logger.log(
        `Queued LinkedIn reply for channel ${messageChannelId} (delay ${Math.round(admission.delayMs / 1000)}s)`,
      );

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId || messageThreadId,
      };
    }

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions = {
      ...this.credentialsService.buildClientOptions(connectedAccount),
      originToken: randomUUID(),
    };

    let sentResult: { externalId: string; sentAt: string };

    try {
      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      sentResult = await this.voyagerClient.sendReplyToConversation(
        credentials,
        memberUrn,
        conversationUrn,
        trimmedText,
        clientOptions,
      );
    } catch (error) {
      await this.safetyGuard
        .releaseImmediateSendReservation(
          connectedAccount.id,
          admission.reservationUntilMs,
        )
        .catch(() => undefined);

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
      }

      throw error;
    }

    await this.safetyGuard.recordSuccessfulSend(
      connectedAccount.id,
      Math.random,
      { isNewConversation: false, timezone: config.timezone },
    );
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

    try {
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: sentResult.externalId,
        conversationUrn,
        text: trimmedText,
        sentAt: sentResult.sentAt,
        recipients: recipientParticipants,
      });

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId || messageThreadId,
      };
    } catch (persistError) {
      this.logger.error(
        `LinkedIn reply ${sentResult.externalId} was delivered but local persistence failed (follow-up sync will reconcile): ${persistError instanceof Error ? persistError.message : String(persistError)}`,
      );

      return {
        messageId: '',
        messageThreadId,
      };
    }
  }

  async startConversation({
    workspaceId,
    messageChannelId,
    personId,
    text,
    callerAuthContext,
    idempotencyKey,
    fallbackLinkedInUrl,
    allowQueueing = true,
  }: {
    workspaceId: string;
    messageChannelId: string;
    personId: string;
    text: string;
    callerAuthContext?: WorkspaceAuthContext;
    idempotencyKey?: string;
    fallbackLinkedInUrl?: string;
    allowQueueing?: boolean;
  }): Promise<SendAppChannelMessageOutput> {
    return this.runIdempotentSend({
      workspaceId,
      messageChannelId,
      scopeKey: `start:${personId}`,
      idempotencyKey,
      fn: () =>
        this.startConversationInternal({
          workspaceId,
          messageChannelId,
          personId,
          text,
          callerAuthContext,
          fallbackLinkedInUrl,
          allowQueueing,
        }),
    });
  }

  private async startConversationInternal({
    workspaceId,
    messageChannelId,
    personId,
    text,
    callerAuthContext,
    fallbackLinkedInUrl,
    allowQueueing = true,
  }: {
    workspaceId: string;
    messageChannelId: string;
    personId: string;
    text: string;
    callerAuthContext?: WorkspaceAuthContext;
    fallbackLinkedInUrl?: string;
    allowQueueing?: boolean;
  }): Promise<SendAppChannelMessageOutput> {
    const trimmedText = text.trim();

    if (!isNonEmptyString(trimmedText)) {
      throw new LinkedInChannelException(
        'Message text is required',
        LinkedInChannelExceptionCode.INVALID_INPUT,
        { userFriendlyMessage: msg`Please enter a message before sending.` },
      );
    }

    const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
      workspaceId,
      messageChannelId,
    });
    const { connectedAccount } = messageChannel;
    const config = this.credentialsService.readConfig(connectedAccount);

    const person = await this.findPersonForCaller({
      workspaceId,
      personId,
      callerAuthContext,
    });

    const linkedInUrl = isNonEmptyString(
      person?.linkedinLink?.primaryLinkUrl?.trim(),
    )
      ? person!.linkedinLink!.primaryLinkUrl!.trim()
      : (fallbackLinkedInUrl?.trim() ?? '');
    const vanitySlug = extractLinkedInVanitySlug(linkedInUrl);

    if (!isDefined(person) || !isDefined(vanitySlug)) {
      throw new LinkedInChannelException(
        `Person ${personId} does not have a valid LinkedIn URL`,
        LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND,
        {
          userFriendlyMessage: msg`This contact does not have a valid LinkedIn profile URL.`,
        },
      );
    }

    const admission = allowQueueing
      ? await this.safetyGuard.admitSendOrReserveSlot({
          connectedAccountId: connectedAccount.id,
          dailySendLimit: config.dailySendLimit,
          hourlySendLimit: config.hourlySendLimit,
          dailyNewConversationLimit: config.dailyNewConversationLimit,
          isWarmupEnabled: config.isWarmupEnabled,
          accountCreatedAt: connectedAccount.createdAt,
          isNewConversation: true,
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        })
      : await this.admitImmediateOnlyOrThrow({
          connectedAccount,
          config,
          isNewConversation: true,
        });

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);
    const recipientProfileUrl = normalizeLinkedInProfileUrl(vanitySlug);
    const recipientHandle = canonicalizeLinkedInParticipantHandle(vanitySlug);

    let resolvedProfileUrn: string;
    let recipientName =
      `${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`.trim();

    try {
      const resolved = await this.voyagerClient.resolveProfileUrnByVanity(
        credentials,
        vanitySlug,
        clientOptions,
      );

      resolvedProfileUrn = resolved.profileUrn;

      if (!isNonEmptyString(recipientName)) {
        recipientName = resolved.fullName;
      }

      await this.persistVanityMapping({
        workspaceId,
        connectedAccount,
        profileUrn: resolved.profileUrn,
        vanityUrl: recipientProfileUrl,
      });
    } catch (error) {
      await this.releaseAdmissionOnFailure({
        connectedAccountId: connectedAccount.id,
        admission,
        isNewConversation: true,
      });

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
      }

      throw error;
    }

    if (admission.mode === 'queued') {
      const originToken = randomUUID();
      const provisionalConversationUrn = `urn:li:msg_conversation:queued:${originToken}`;
      let persisted: { messageId: string; messageThreadId: string } | null =
        null;

      try {
        persisted = await this.persistSentMessage({
          workspaceId,
          messageChannel,
          externalId: `linkedin-queued:${originToken}`,
          conversationUrn: provisionalConversationUrn,
          text: trimmedText,
          sentAt: new Date().toISOString(),
          isDraft: true,
          recipients: [
            {
              handle: recipientHandle,
              displayName: recipientName || vanitySlug,
              personId: person.id,
            },
          ],
        });

        await this.messageQueueService.add<LinkedInMessageSendJobData>(
          LINKEDIN_MESSAGE_SEND_JOB_NAME,
          {
            workspaceId,
            messageChannelId,
            connectedAccountId: connectedAccount.id,
            originToken,
            kind: 'start',
            text: trimmedText,
            persistedMessageId: persisted.messageId,
            persistedMessageThreadId: persisted.messageThreadId,
            recipientProfileUrn: resolvedProfileUrn,
            recipientHandle,
            personId: person.id,
          },
          {
            workspaceId,
            isWorkspaceJob: true,
            delay: admission.delayMs,
            retryLimit: 0,
          },
        );
      } catch (error) {
        await this.safetyGuard
          .releaseQueuedSendSlot(connectedAccount.id, {
            isNewConversation: true,
          })
          .catch(() => undefined);

        if (
          isDefined(persisted?.messageId) &&
          isNonEmptyString(persisted.messageId)
        ) {
          await this.deleteProvisionalMessage({
            workspaceId,
            messageId: persisted.messageId,
            messageThreadId: persisted.messageThreadId,
            deleteThreadIfEmpty: true,
          }).catch(() => undefined);
        }

        throw error;
      }

      this.logger.log(
        `Queued new LinkedIn conversation for channel ${messageChannelId} (delay ${Math.round(admission.delayMs / 1000)}s)`,
      );

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId,
      };
    }

    let started: {
      conversationUrn: string;
      externalId: string;
      sentAt: string;
    };

    try {
      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      started = await this.voyagerClient.startConversationWithRecipient(
        credentials,
        memberUrn,
        resolvedProfileUrn,
        trimmedText,
        {
          ...clientOptions,
          originToken: randomUUID(),
        },
      );
    } catch (error) {
      await this.safetyGuard
        .releaseImmediateSendReservation(
          connectedAccount.id,
          admission.reservationUntilMs,
        )
        .catch(() => undefined);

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
      }

      throw error;
    }

    await this.safetyGuard.recordSuccessfulSend(
      connectedAccount.id,
      Math.random,
      { isNewConversation: true, timezone: config.timezone },
    );
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

    try {
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: started.externalId,
        conversationUrn: started.conversationUrn,
        text: trimmedText,
        sentAt: started.sentAt,
        recipients: [
          {
            handle: recipientHandle,
            displayName: recipientName || vanitySlug,
            personId: person.id,
          },
        ],
      });

      await this.backfillThreadPersonLink({
        workspaceId,
        messageThreadId: persisted.messageThreadId,
        personId: person.id,
        profileUrn: resolvedProfileUrn,
        recipientHandle,
      });

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId,
      };
    } catch (persistError) {
      this.logger.error(
        `LinkedIn conversation start ${started.externalId} was delivered but local persistence failed (follow-up sync will reconcile): ${persistError instanceof Error ? persistError.message : String(persistError)}`,
      );

      return {
        messageId: '',
        messageThreadId: '',
      };
    }
  }

  async sendToLinkedInUrl({
    workspaceId,
    messageChannelId,
    linkedInUrl,
    text,
    allowQueueing = true,
  }: {
    workspaceId: string;
    messageChannelId: string;
    linkedInUrl: string;
    text: string;
    allowQueueing?: boolean;
  }): Promise<SendAppChannelMessageOutput> {
    const vanitySlug = extractLinkedInVanitySlug(linkedInUrl);

    if (!isDefined(vanitySlug)) {
      throw new LinkedInChannelException(
        `Invalid LinkedIn profile URL: ${linkedInUrl}`,
        LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND,
        {
          userFriendlyMessage: msg`Recipient does not have a valid LinkedIn profile URL.`,
        },
      );
    }

    const normalizedUrl = normalizeLinkedInProfileUrl(vanitySlug);
    const recipientHandle = canonicalizeLinkedInParticipantHandle(vanitySlug);
    const escapedSlug = escapeSqlLikePattern(vanitySlug.toLowerCase());
    const matchingCandidates =
      await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
        const personRepository =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<PersonWorkspaceEntity>(
            'person',
          );

        return personRepository
          .createQueryBuilder('person')
          .where(
            `LOWER(person."linkedinLinkPrimaryLinkUrl") LIKE :slugPattern ESCAPE '\\'`,
            { slugPattern: `%/in/${escapedSlug}%` },
          )
          .take(25)
          .getMany();
      }, buildSystemAuthContext(workspaceId));

    const matchingPerson = matchingCandidates.find(
      (candidate) =>
        extractLinkedInVanitySlug(
          candidate.linkedinLink?.primaryLinkUrl ?? '',
        ) === vanitySlug,
    );

    if (isDefined(matchingPerson)) {
      return this.startConversation({
        workspaceId,
        messageChannelId,
        personId: matchingPerson.id,
        text,
        allowQueueing,
      });
    }

    const trimmedText = text.trim();

    if (!isNonEmptyString(trimmedText)) {
      throw new LinkedInChannelException(
        'Message text is required',
        LinkedInChannelExceptionCode.INVALID_INPUT,
        { userFriendlyMessage: msg`Please enter a message before sending.` },
      );
    }

    const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
      workspaceId,
      messageChannelId,
    });
    const { connectedAccount } = messageChannel;
    const config = this.credentialsService.readConfig(connectedAccount);

    const admission = allowQueueing
      ? await this.safetyGuard.admitSendOrReserveSlot({
          connectedAccountId: connectedAccount.id,
          dailySendLimit: config.dailySendLimit,
          hourlySendLimit: config.hourlySendLimit,
          dailyNewConversationLimit: config.dailyNewConversationLimit,
          isWarmupEnabled: config.isWarmupEnabled,
          accountCreatedAt: connectedAccount.createdAt,
          isNewConversation: true,
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        })
      : await this.admitImmediateOnlyOrThrow({
          connectedAccount,
          config,
          isNewConversation: true,
        });

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

    let resolved: { profileUrn: string; fullName: string };

    try {
      resolved = await this.voyagerClient.resolveProfileUrnByVanity(
        credentials,
        vanitySlug,
        clientOptions,
      );

      await this.persistVanityMapping({
        workspaceId,
        connectedAccount,
        profileUrn: resolved.profileUrn,
        vanityUrl: normalizedUrl,
      });
    } catch (error) {
      await this.releaseAdmissionOnFailure({
        connectedAccountId: connectedAccount.id,
        admission,
        isNewConversation: true,
      });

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
      }

      throw error;
    }

    if (admission.mode === 'queued') {
      const originToken = randomUUID();
      let persisted: { messageId: string; messageThreadId: string } | null =
        null;

      try {
        persisted = await this.persistSentMessage({
          workspaceId,
          messageChannel,
          externalId: `linkedin-queued:${originToken}`,
          conversationUrn: `urn:li:msg_conversation:queued:${originToken}`,
          text: trimmedText,
          sentAt: new Date().toISOString(),
          isDraft: true,
          recipients: [
            {
              handle: recipientHandle,
              displayName: resolved.fullName || vanitySlug,
            },
          ],
        });

        await this.messageQueueService.add<LinkedInMessageSendJobData>(
          LINKEDIN_MESSAGE_SEND_JOB_NAME,
          {
            workspaceId,
            messageChannelId,
            connectedAccountId: connectedAccount.id,
            originToken,
            kind: 'start',
            text: trimmedText,
            persistedMessageId: persisted.messageId,
            persistedMessageThreadId: persisted.messageThreadId,
            recipientProfileUrn: resolved.profileUrn,
            recipientHandle,
          },
          {
            workspaceId,
            isWorkspaceJob: true,
            delay: admission.delayMs,
            retryLimit: 0,
          },
        );
      } catch (error) {
        await this.safetyGuard
          .releaseQueuedSendSlot(connectedAccount.id, {
            isNewConversation: true,
          })
          .catch(() => undefined);

        if (
          isDefined(persisted?.messageId) &&
          isNonEmptyString(persisted.messageId)
        ) {
          await this.deleteProvisionalMessage({
            workspaceId,
            messageId: persisted.messageId,
            messageThreadId: persisted.messageThreadId,
            deleteThreadIfEmpty: true,
          }).catch(() => undefined);
        }

        throw error;
      }

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId,
      };
    }

    let started: {
      conversationUrn: string;
      externalId: string;
      sentAt: string;
    };

    try {
      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      started = await this.voyagerClient.startConversationWithRecipient(
        credentials,
        memberUrn,
        resolved.profileUrn,
        trimmedText,
        {
          ...clientOptions,
          originToken: randomUUID(),
        },
      );
    } catch (error) {
      await this.safetyGuard
        .releaseImmediateSendReservation(
          connectedAccount.id,
          admission.reservationUntilMs,
        )
        .catch(() => undefined);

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
      }

      throw error;
    }

    await this.safetyGuard.recordSuccessfulSend(
      connectedAccount.id,
      Math.random,
      { isNewConversation: true, timezone: config.timezone },
    );
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

    try {
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: started.externalId,
        conversationUrn: started.conversationUrn,
        text: trimmedText,
        sentAt: started.sentAt,
        recipients: [
          {
            handle: recipientHandle,
            displayName: resolved.fullName || vanitySlug,
          },
        ],
      });

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId,
      };
    } catch (persistError) {
      this.logger.error(
        `LinkedIn DM ${started.externalId} was delivered but local persistence failed (follow-up sync will reconcile): ${persistError instanceof Error ? persistError.message : String(persistError)}`,
      );

      return {
        messageId: '',
        messageThreadId: '',
      };
    }
  }

  async executeQueuedSend(data: LinkedInMessageSendJobData): Promise<void> {
    let resolvedConnectedAccountId = data.connectedAccountId;
    let voyagerDelivered = false;
    let rescheduled = false;
    const currentRescheduleCount = data.rescheduleCount ?? 0;

    try {
      const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
      });
      const { connectedAccount } = messageChannel;

      resolvedConnectedAccountId = connectedAccount.id;
      const config = this.credentialsService.readConfig(connectedAccount);

      if (
        !isWithinLinkedInActiveHours({
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        })
      ) {
        if (currentRescheduleCount < MAX_QUEUED_SEND_RESCHEDULES) {
          const minDelayMs = computeNextActiveHoursDelayMs({
            activeHoursEnabled: config.activeHoursEnabled,
            activeHoursStart: config.activeHoursStart,
            activeHoursEnd: config.activeHoursEnd,
            timezone: config.timezone,
          });
          const { delayMs } = await this.safetyGuard.rescheduleQueuedSendSlot(
            connectedAccount.id,
            minDelayMs,
            Math.random,
            Date.now(),
            { isNewConversation: data.kind === 'start' },
          );

          await this.messageQueueService.add<LinkedInMessageSendJobData>(
            LINKEDIN_MESSAGE_SEND_JOB_NAME,
            { ...data, rescheduleCount: currentRescheduleCount + 1 },
            {
              workspaceId: data.workspaceId,
              isWorkspaceJob: true,
              delay: delayMs,
              retryLimit: 0,
            },
          );
          rescheduled = true;
          this.logger.log(
            `Rescheduled queued LinkedIn send for channel ${data.messageChannelId} until next active hours window (${Math.round(delayMs / 60_000)}m)`,
          );

          return;
        }

        this.safetyGuard.assertWithinActiveHoursOrThrow({
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        });
      }

      await this.safetyGuard.assertWithinHardLimitsOrThrow({
        connectedAccountId: connectedAccount.id,
        dailySendLimit: config.dailySendLimit,
        hourlySendLimit: config.hourlySendLimit,
        dailyNewConversationLimit: config.dailyNewConversationLimit,
        isWarmupEnabled: config.isWarmupEnabled,
        accountCreatedAt: connectedAccount.createdAt,
        isNewConversation: data.kind === 'start',
        timezone: config.timezone,
        includeQueued: false,
      });

      const credentials =
        this.credentialsService.extractCredentialsOrThrow(connectedAccount);
      const clientOptions = {
        ...this.credentialsService.buildClientOptions(connectedAccount),
        ...(isNonEmptyString(data.originToken)
          ? { originToken: data.originToken }
          : {}),
      };
      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      let realExternalId: string;
      let realConversationUrn: string;

      try {
        if (data.kind === 'reply' && isNonEmptyString(data.conversationUrn)) {
          const sent = await this.voyagerClient.sendReplyToConversation(
            credentials,
            memberUrn,
            data.conversationUrn,
            data.text,
            clientOptions,
          );

          realExternalId = sent.externalId;
          realConversationUrn = data.conversationUrn;
        } else if (
          data.kind === 'start' &&
          isNonEmptyString(data.recipientProfileUrn)
        ) {
          const started =
            await this.voyagerClient.startConversationWithRecipient(
              credentials,
              memberUrn,
              data.recipientProfileUrn,
              data.text,
              clientOptions,
            );

          realExternalId = started.externalId;
          realConversationUrn = started.conversationUrn;
        } else {
          throw new LinkedInChannelException(
            'Queued LinkedIn send job is missing conversation or recipient URN',
            LinkedInChannelExceptionCode.INVALID_INPUT,
          );
        }

        voyagerDelivered = true;
      } catch (error) {
        if (
          error instanceof LinkedInChannelException &&
          error.shouldTripCircuitBreaker
        ) {
          await this.safetyGuard.tripCircuitBreaker({
            workspaceId: data.workspaceId,
            connectedAccountId: connectedAccount.id,
            messageChannelId: messageChannel.id,
            reason: error.message,
          });
        } else if (
          currentRescheduleCount < MAX_QUEUED_SEND_RESCHEDULES &&
          this.isRetryableQueuedError(error)
        ) {
          const minRetryDelayMs = 120_000 * 2 ** currentRescheduleCount;
          const { delayMs: retryDelayMs } =
            await this.safetyGuard.rescheduleQueuedSendSlot(
              connectedAccount.id,
              minRetryDelayMs,
              Math.random,
              Date.now(),
              { isNewConversation: data.kind === 'start' },
            );

          await this.messageQueueService.add<LinkedInMessageSendJobData>(
            LINKEDIN_MESSAGE_SEND_JOB_NAME,
            { ...data, rescheduleCount: currentRescheduleCount + 1 },
            {
              workspaceId: data.workspaceId,
              isWorkspaceJob: true,
              delay: retryDelayMs,
              retryLimit: 0,
            },
          );
          rescheduled = true;
          this.logger.warn(
            `Rescheduling queued LinkedIn send (attempt ${currentRescheduleCount + 1}/${MAX_QUEUED_SEND_RESCHEDULES}) after transient error: ${error instanceof Error ? error.message : String(error)}`,
          );

          return;
        }

        throw error;
      }

      await this.safetyGuard.recordSuccessfulSend(
        connectedAccount.id,
        Math.random,
        { isNewConversation: data.kind === 'start', timezone: config.timezone },
      );

      const finalThreadId = await this.reconcileQueuedPersistedMessage({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
        persistedMessageId: data.persistedMessageId,
        persistedMessageThreadId: data.persistedMessageThreadId,
        realExternalId,
        realConversationUrn,
      });

      if (
        data.kind === 'start' &&
        isNonEmptyString(data.personId) &&
        isNonEmptyString(data.recipientProfileUrn) &&
        isNonEmptyString(data.recipientHandle)
      ) {
        await this.backfillThreadPersonLink({
          workspaceId: data.workspaceId,
          messageThreadId: finalThreadId,
          personId: data.personId,
          profileUrn: data.recipientProfileUrn,
          recipientHandle: data.recipientHandle,
        });
      }

      await this.schedulePostSendFollowUpSync({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
      });
    } catch (error) {
      if (
        !voyagerDelivered &&
        !rescheduled &&
        isNonEmptyString(data.persistedMessageId)
      ) {
        await this.deleteProvisionalMessage({
          workspaceId: data.workspaceId,
          messageId: data.persistedMessageId,
          messageThreadId: data.persistedMessageThreadId,
          deleteThreadIfEmpty: data.kind === 'start',
        }).catch(() => undefined);
      }

      throw error;
    } finally {
      if (!rescheduled && isNonEmptyString(resolvedConnectedAccountId)) {
        await this.safetyGuard
          .releaseQueuedSendSlot(resolvedConnectedAccountId, {
            isNewConversation: data.kind === 'start',
          })
          .catch(() => undefined);
      }
    }
  }

  private isRetryableQueuedError(error: unknown): boolean {
    if (!(error instanceof LinkedInChannelException)) {
      return true;
    }

    if (error.shouldTripCircuitBreaker) {
      return false;
    }

    return (
      error.code === LinkedInChannelExceptionCode.RATE_LIMITED ||
      error.code === LinkedInChannelExceptionCode.PROXY_ERROR ||
      error.code === LinkedInChannelExceptionCode.API_ERROR
    );
  }

  private async schedulePostSendFollowUpSync({
    workspaceId,
    messageChannelId,
  }: {
    workspaceId: string;
    messageChannelId: string;
  }): Promise<void> {
    const delayMs = Math.round(
      LINKEDIN_POST_SEND_SYNC_DELAY_MIN_MS +
        Math.random() *
          (LINKEDIN_POST_SEND_SYNC_DELAY_MAX_MS -
            LINKEDIN_POST_SEND_SYNC_DELAY_MIN_MS),
    );

    await this.messageQueueService.add<LinkedInMessagesFetchJobData>(
      LinkedInMessagesFetchJob.name,
      {
        workspaceId,
        messageChannelId,
        force: true,
      },
      {
        workspaceId,
        isWorkspaceJob: true,
        delay: delayMs,
        deduplication: {
          id: `linkedin-post-send-sync:${messageChannelId}`,
          keepLastIfActive: true,
        },
      },
    );
  }

  private async runIdempotentSend({
    workspaceId,
    messageChannelId,
    scopeKey,
    idempotencyKey,
    fn,
  }: {
    workspaceId: string;
    messageChannelId: string;
    scopeKey: string;
    idempotencyKey?: string;
    fn: () => Promise<SendAppChannelMessageOutput>;
  }): Promise<SendAppChannelMessageOutput> {
    if (!isNonEmptyString(idempotencyKey?.trim())) {
      return fn();
    }

    const cacheKey = `linkedin:send-idempotency:${workspaceId}:${messageChannelId}:${scopeKey}:${idempotencyKey.trim()}`;

    return this.cacheLockService.withLock(
      async () => {
        const cached =
          await this.cacheStorage.get<SendAppChannelMessageOutput>(cacheKey);

        if (isDefined(cached) && isNonEmptyString(cached.messageId)) {
          return cached;
        }

        const result = await fn();

        await this.cacheStorage.set(
          cacheKey,
          result,
          LINKEDIN_IDEMPOTENCY_TTL_MS,
        );

        return result;
      },
      `linkedin:send-idempotency-lock:${cacheKey}`,
      { ttl: 30_000, maxRetries: 40, ms: 100 },
    );
  }

  private async findPersonForCaller({
    workspaceId,
    personId,
    callerAuthContext,
  }: {
    workspaceId: string;
    personId: string;
    callerAuthContext?: WorkspaceAuthContext;
  }): Promise<PersonWorkspaceEntity | null> {
    if (isDefined(callerAuthContext)) {
      try {
        return await this.workspaceOrmManager.executeInWorkspaceContext(
          () =>
            this.workspaceOrmManager
              .getRepository<PersonWorkspaceEntity>('person')
              .findOne({ where: { id: personId } }),
          callerAuthContext,
        );
      } catch (error) {
        if (error instanceof PermissionsException) {
          return null;
        }

        throw error;
      }
    }

    return this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks<PersonWorkspaceEntity>('person')
          .findOne({ where: { id: personId } }),
      buildSystemAuthContext(workspaceId),
    );
  }

  private async admitImmediateOnlyOrThrow({
    connectedAccount,
    config,
    isNewConversation,
  }: {
    connectedAccount: ConnectedAccountEntity;
    config: ReturnType<LinkedInChannelCredentialsService['readConfig']>;
    isNewConversation: boolean;
  }): Promise<{ mode: 'immediate'; reservationUntilMs: number }> {
    return this.safetyGuard.admitImmediateSendOrThrow({
      connectedAccountId: connectedAccount.id,
      dailySendLimit: config.dailySendLimit,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      isNewConversation,
      activeHoursEnabled: config.activeHoursEnabled,
      activeHoursStart: config.activeHoursStart,
      activeHoursEnd: config.activeHoursEnd,
      timezone: config.timezone,
    });
  }

  private async releaseAdmissionOnFailure({
    connectedAccountId,
    admission,
    isNewConversation,
  }: {
    connectedAccountId: string;
    admission:
      | { mode: 'immediate'; reservationUntilMs: number }
      | { mode: 'queued'; delayMs: number; scheduledAtMs: number };
    isNewConversation: boolean;
  }): Promise<void> {
    if (admission.mode === 'queued') {
      await this.safetyGuard
        .releaseQueuedSendSlot(connectedAccountId, { isNewConversation })
        .catch(() => undefined);

      return;
    }

    if (admission.reservationUntilMs > 0) {
      await this.safetyGuard
        .releaseImmediateSendReservation(
          connectedAccountId,
          admission.reservationUntilMs,
        )
        .catch(() => undefined);
    }
  }

  private async deleteProvisionalMessage({
    workspaceId,
    messageId,
    messageThreadId,
    deleteThreadIfEmpty,
  }: {
    workspaceId: string;
    messageId: string;
    messageThreadId: string;
    deleteThreadIfEmpty: boolean;
  }): Promise<void> {
    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const messageRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageWorkspaceEntity>(
          'message',
        );
      const associationRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageChannelMessageAssociationWorkspaceEntity>(
          'messageChannelMessageAssociation',
        );
      const participantRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageParticipantWorkspaceEntity>(
          'messageParticipant',
        );

      await associationRepository.delete({ messageId });
      await participantRepository.delete({ messageId });
      await messageRepository.delete({ id: messageId });

      if (deleteThreadIfEmpty && isNonEmptyString(messageThreadId)) {
        const remainingCount = await messageRepository.count({
          where: { messageThreadId },
        });

        if (remainingCount === 0) {
          const targetRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageThreadTargetWorkspaceEntity>(
              'messageThreadTarget',
            );
          const threadRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageThreadWorkspaceEntity>(
              'messageThread',
            );

          await targetRepository.delete({ messageThreadId });
          await threadRepository.delete({ id: messageThreadId });
        }
      }
    }, buildSystemAuthContext(workspaceId));
  }

  private async persistVanityMapping({
    workspaceId,
    connectedAccount,
    profileUrn,
    vanityUrl,
  }: {
    workspaceId: string;
    connectedAccount: ConnectedAccountEntity;
    profileUrn: string;
    vanityUrl: string;
  }): Promise<void> {
    const mailboxUrn = toLinkedInMailboxUrn(profileUrn);

    await this.cacheStorage.set(
      `linkedin:vanity-url:${workspaceId}:${mailboxUrn}`,
      vanityUrl,
      LINKEDIN_VANITY_MAP_TTL_MS,
    );

    await this.credentialsService.mergeChannelConfigAtomically({
      workspaceId,
      connectedAccountId: connectedAccount.id,
      buildPatch: (latestConfig) => {
        const nextMap: Record<string, string> = {
          ...(latestConfig.vanityUrlByMailboxUrn ?? {}),
          [mailboxUrn]: vanityUrl,
        };
        const entries = Object.entries(nextMap);
        const trimmedMap =
          entries.length > LINKEDIN_VANITY_MAP_MAX_ENTRIES
            ? Object.fromEntries(
                entries.slice(-LINKEDIN_VANITY_MAP_MAX_ENTRIES),
              )
            : nextMap;

        return { vanityUrlByMailboxUrn: trimmedMap };
      },
    });
  }

  private async reconcileQueuedPersistedMessage({
    workspaceId,
    messageChannelId,
    persistedMessageId,
    persistedMessageThreadId,
    realExternalId,
    realConversationUrn,
  }: {
    workspaceId: string;
    messageChannelId: string;
    persistedMessageId: string;
    persistedMessageThreadId: string;
    realExternalId: string;
    realConversationUrn: string;
  }): Promise<string> {
    return this.cacheLockService.withLock(
      async () =>
        this.workspaceOrmManager.executeInWorkspaceContext(async () => {
          const messageRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageWorkspaceEntity>(
              'message',
            );
          const associationRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageChannelMessageAssociationWorkspaceEntity>(
              'messageChannelMessageAssociation',
            );
          const targetRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageThreadTargetWorkspaceEntity>(
              'messageThreadTarget',
            );
          const threadRepository =
            this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageThreadWorkspaceEntity>(
              'messageThread',
            );

          // If LinkedIn reused an existing conversation thread, merge into it
          const existingThreadAssoc = await associationRepository
            .createQueryBuilder('assoc')
            .innerJoin('message', 'msg', 'msg.id = assoc."messageId"')
            .where('assoc."messageChannelId" = :messageChannelId', {
              messageChannelId,
            })
            .andWhere(
              'assoc."messageThreadExternalId" = :realConversationUrn',
              {
                realConversationUrn,
              },
            )
            .andWhere('assoc."messageId" != :persistedMessageId', {
              persistedMessageId,
            })
            .select(['assoc.messageId', 'msg.messageThreadId'])
            .getRawOne<{ msg_messageThreadId?: string }>();

          const existingThreadId = existingThreadAssoc?.msg_messageThreadId;
          const finalThreadId =
            isNonEmptyString(existingThreadId) &&
            existingThreadId !== persistedMessageThreadId
              ? existingThreadId
              : persistedMessageThreadId;

          await messageRepository.update(
            { id: persistedMessageId },
            {
              headerMessageId: `linkedin:${realExternalId}`,
              isDraft: false,
              ...(finalThreadId !== persistedMessageThreadId
                ? { messageThreadId: finalThreadId }
                : {}),
            },
          );

          await associationRepository.update(
            {
              messageId: persistedMessageId,
              messageChannelId,
            },
            {
              messageExternalId: realExternalId,
              messageThreadExternalId: realConversationUrn,
            },
          );

          if (
            finalThreadId !== persistedMessageThreadId &&
            isNonEmptyString(persistedMessageThreadId)
          ) {
            const remaining = await messageRepository.count({
              where: { messageThreadId: persistedMessageThreadId },
            });

            if (remaining === 0) {
              await targetRepository.delete({
                messageThreadId: persistedMessageThreadId,
              });
              await threadRepository.delete({ id: persistedMessageThreadId });
            }
          }

          return finalThreadId;
        }, buildSystemAuthContext(workspaceId)),
      buildAppIngestionLockKey({ workspaceId, messageChannelId }),
      APP_INGESTION_LOCK_OPTIONS,
    );
  }

  private async backfillThreadPersonLink({
    workspaceId,
    messageThreadId,
    personId,
    profileUrn,
    recipientHandle,
  }: {
    workspaceId: string;
    messageThreadId: string;
    personId: string;
    profileUrn: string;
    recipientHandle: string;
  }): Promise<void> {
    if (!isNonEmptyString(messageThreadId)) {
      return;
    }

    const canonicalRecipientHandle =
      canonicalizeLinkedInParticipantHandle(recipientHandle);
    const memberId = toLinkedInMailboxUrn(profileUrn).replace(
      /^urn:li:fsd_profile:/i,
      '',
    );
    const opaqueHandles = isNonEmptyString(memberId)
      ? [
          canonicalizeLinkedInParticipantHandle(memberId),
          normalizeLinkedInProfileUrl(memberId),
        ]
      : [];

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const messageRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageWorkspaceEntity>(
          'message',
        );
      const participantRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageParticipantWorkspaceEntity>(
          'messageParticipant',
        );
      const targetRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageThreadTargetWorkspaceEntity>(
          'messageThreadTarget',
        );

      const threadMessages = await messageRepository.find({
        where: { messageThreadId },
        select: { id: true },
      });
      const messageIds = threadMessages.map((msgRow) => msgRow.id);

      if (messageIds.length > 0 && opaqueHandles.length > 0) {
        await participantRepository.update(
          {
            messageId: In(messageIds),
            handle: In(opaqueHandles),
          },
          {
            handle: canonicalRecipientHandle,
            personId,
          },
        );
      }

      const existingTarget = await targetRepository.findOne({
        where: {
          messageThreadId,
          targetPersonId: personId,
        },
      });

      if (!isDefined(existingTarget)) {
        await targetRepository.save({
          messageThreadId,
          targetPersonId: personId,
          isAutomaticallyAssigned: true,
          isManuallyAssigned: false,
        });
      }
    }, buildSystemAuthContext(workspaceId));
  }

  private async loadActiveLinkedInChannelOrThrow({
    workspaceId,
    messageChannelId,
  }: {
    workspaceId: string;
    messageChannelId: string;
  }): Promise<MessageChannelEntity> {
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
      throw new LinkedInChannelException(
        `LinkedIn message channel ${messageChannelId} not found`,
        LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      );
    }

    if (
      !messageChannel.isSyncEnabled ||
      isDefined(messageChannel.connectedAccount.authFailedAt)
    ) {
      throw new LinkedInChannelException(
        `LinkedIn channel ${messageChannelId} is paused or failed authentication`,
        LinkedInChannelExceptionCode.CHANNEL_PAUSED,
      );
    }

    return messageChannel;
  }

  private async resolveThreadContextOrThrow({
    workspaceId,
    messageChannelId,
    messageThreadId,
    ownHandle,
  }: {
    workspaceId: string;
    messageChannelId: string;
    messageThreadId: string;
    ownHandle: string;
  }): Promise<{
    conversationUrn: string;
    recipientParticipants: Array<{
      handle: string;
      displayName: string;
      personId?: string | null;
    }>;
  }> {
    return this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const messageRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageWorkspaceEntity>(
          'message',
        );
      const participantRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageParticipantWorkspaceEntity>(
          'messageParticipant',
        );

      const latestRow = await messageRepository
        .createQueryBuilder('message')
        .innerJoin(
          'messageChannelMessageAssociation',
          'assoc',
          'assoc."messageId" = message.id',
        )
        .where('message."messageThreadId" = :messageThreadId', {
          messageThreadId,
        })
        .andWhere('assoc."messageChannelId" = :messageChannelId', {
          messageChannelId,
        })
        .andWhere('assoc."messageThreadExternalId" IS NOT NULL')
        .andWhere(
          `assoc."messageThreadExternalId" NOT LIKE 'urn:li:msg_conversation:queued:%'`,
        )
        .orderBy('message."receivedAt"', 'DESC')
        .select([
          'message.id AS "messageId"',
          'assoc."messageThreadExternalId" AS "conversationUrn"',
        ])
        .getRawOne<{ messageId?: string; conversationUrn?: string }>();

      const latestMessageId = latestRow?.messageId;
      const conversationUrn = latestRow?.conversationUrn;

      if (
        !isNonEmptyString(latestMessageId) ||
        !isNonEmptyString(conversationUrn)
      ) {
        const queuedRow = await messageRepository
          .createQueryBuilder('message')
          .innerJoin(
            'messageChannelMessageAssociation',
            'assoc',
            'assoc."messageId" = message.id',
          )
          .where('message."messageThreadId" = :messageThreadId', {
            messageThreadId,
          })
          .andWhere('assoc."messageChannelId" = :messageChannelId', {
            messageChannelId,
          })
          .andWhere(
            `assoc."messageThreadExternalId" LIKE 'urn:li:msg_conversation:queued:%'`,
          )
          .select(['message.id AS "messageId"'])
          .getRawOne<{ messageId?: string }>();

        if (isNonEmptyString(queuedRow?.messageId)) {
          throw new LinkedInChannelException(
            `Thread ${messageThreadId} is waiting for its initial queued LinkedIn message to finish sending`,
            LinkedInChannelExceptionCode.RATE_LIMITED,
            {
              userFriendlyMessage: msg`The first message in this LinkedIn conversation is still queued. Please wait a moment before sending another reply.`,
            },
          );
        }

        throw new LinkedInChannelException(
          `Thread ${messageThreadId} has no LinkedIn conversation URN`,
          LinkedInChannelExceptionCode.INVALID_INPUT,
          {
            userFriendlyMessage: msg`Could not locate the LinkedIn conversation for this thread. Sync your LinkedIn channel and try again.`,
          },
        );
      }

      const participants = await participantRepository.find({
        where: { messageId: latestMessageId },
      });

      const canonicalOwnHandle =
        canonicalizeLinkedInParticipantHandle(ownHandle);
      const recipients = participants
        .filter(
          (
            participant,
          ): participant is MessageParticipantWorkspaceEntity & {
            handle: string;
          } =>
            isNonEmptyString(participant.handle) &&
            canonicalizeLinkedInParticipantHandle(participant.handle) !==
              canonicalOwnHandle,
        )
        .map((participant) => ({
          handle: canonicalizeLinkedInParticipantHandle(participant.handle),
          displayName: participant.displayName ?? participant.handle,
          personId: participant.personId ?? null,
        }));

      return { conversationUrn, recipientParticipants: recipients };
    }, buildSystemAuthContext(workspaceId));
  }

  private async persistSentMessage({
    workspaceId,
    messageChannel,
    externalId,
    conversationUrn,
    text,
    sentAt,
    recipients,
    isDraft = false,
  }: {
    workspaceId: string;
    messageChannel: MessageChannelEntity;
    externalId: string;
    conversationUrn: string;
    text: string;
    sentAt: string;
    recipients: Array<{
      handle: string;
      displayName: string;
      personId?: string | null;
    }>;
    isDraft?: boolean;
  }): Promise<{ messageId: string; messageThreadId: string }> {
    const personHandleField = isDefined(
      messageChannel.participantHandleFieldUniversalIdentifier,
    )
      ? await this.personHandleFieldService.findByUniversalIdentifier({
          workspaceId,
          fieldUniversalIdentifier:
            messageChannel.participantHandleFieldUniversalIdentifier,
        })
      : null;

    const ownHandle = canonicalizeLinkedInParticipantHandle(
      messageChannel.connectedAccount.handle,
    );

    const saved = await this.cacheLockService.withLock(
      async () =>
        this.saveMessagesService.saveMessagesAndEnqueueContactCreation({
          messagesToSave: [
            {
              externalId,
              headerMessageId: `linkedin:${externalId}`,
              messageThreadExternalId: conversationUrn,
              subject: '',
              text,
              receivedAt: new Date(sentAt),
              isDraft,
              direction: MessageDirection.OUTGOING,
              attachments: [],
              participants: [
                {
                  role: MessageParticipantRole.FROM,
                  handle: ownHandle,
                  displayName:
                    messageChannel.displayName ??
                    messageChannel.connectedAccount.handle,
                },
                ...recipients.map((recipient) => ({
                  role: MessageParticipantRole.TO,
                  handle: canonicalizeLinkedInParticipantHandle(
                    recipient.handle,
                  ),
                  displayName: recipient.displayName,
                  personId: recipient.personId,
                })),
              ],
            },
          ],
          messageChannel,
          connectedAccount: messageChannel.connectedAccount,
          workspaceId,
          folderLinkUpdate: 'add',
          personHandleField: personHandleField ?? undefined,
        }),
      buildAppIngestionLockKey({
        workspaceId,
        messageChannelId: messageChannel.id,
      }),
      APP_INGESTION_LOCK_OPTIONS,
    );

    const messageId = saved?.messageExternalIdsAndIdsMap.get(externalId) ?? '';
    const messageThreadId =
      saved?.messageExternalIdToMessageThreadIdMap.get(externalId) ?? '';

    return { messageId, messageThreadId };
  }
}
