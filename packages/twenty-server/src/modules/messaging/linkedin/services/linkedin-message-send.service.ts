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
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PersonHandleFieldService } from 'src/modules/match-participant/person-handle-field/person-handle-field.service';
import { MessageDirection } from 'src/modules/messaging/common/enums/message-direction.enum';
import { type MessageChannelMessageAssociationWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-channel-message-association.workspace-entity';
import { type MessageParticipantWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-participant.workspace-entity';
import { type MessageThreadTargetWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-thread-target.workspace-entity';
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
import { LinkedInSafetyGuardService } from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import {
  extractLinkedInVanitySlug,
  normalizeLinkedInProfileUrl,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

const LINKEDIN_VANITY_MAP_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const LINKEDIN_MESSAGE_SEND_JOB_NAME = 'LinkedInMessageSendJob';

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

    await this.safetyGuard.assertWithinHardLimitsOrThrow({
      connectedAccountId: connectedAccount.id,
      dailySendLimit: config.dailySendLimit,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      isNewConversation: false,
    });

    const { conversationUrn, recipientParticipants } =
      await this.resolveThreadContextOrThrow({
        workspaceId,
        messageChannelId,
        messageThreadId,
        ownHandle: normalizeLinkedInProfileUrl(connectedAccount.handle),
      });

    const queueDelayMs = await this.safetyGuard.getSendQueueDelayMs(
      connectedAccount.id,
    );

    if (queueDelayMs > 0) {
      const slot = await this.safetyGuard.reserveQueuedSendSlot(
        connectedAccount.id,
      );
      const queuedExternalId = `linkedin-queued:${randomUUID()}`;
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: queuedExternalId,
        conversationUrn,
        text: trimmedText,
        sentAt: new Date().toISOString(),
        recipients: recipientParticipants,
      });

      await this.messageQueueService.add<LinkedInMessageSendJobData>(
        LINKEDIN_MESSAGE_SEND_JOB_NAME,
        {
          workspaceId,
          messageChannelId,
          kind: 'reply',
          text: trimmedText,
          persistedMessageId: persisted.messageId,
          persistedMessageThreadId: persisted.messageThreadId || messageThreadId,
          conversationUrn,
        },
        {
          workspaceId,
          isWorkspaceJob: true,
          delay: slot.delayMs,
          retryLimit: 1,
        },
      );

      this.logger.log(
        `Queued LinkedIn reply for channel ${messageChannelId} (delay ${Math.round(slot.delayMs / 1000)}s)`,
      );

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId || messageThreadId,
      };
    }

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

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

    await this.safetyGuard.recordSuccessfulSend(connectedAccount.id);
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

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
  }

  async startConversation({
    workspaceId,
    messageChannelId,
    personId,
    text,
  }: {
    workspaceId: string;
    messageChannelId: string;
    personId: string;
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

    await this.safetyGuard.assertWithinHardLimitsOrThrow({
      connectedAccountId: connectedAccount.id,
      dailySendLimit: config.dailySendLimit,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      isNewConversation: true,
    });

    const person = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const personRepository =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<PersonWorkspaceEntity>(
            'person',
          );

        return personRepository.findOne({ where: { id: personId } });
      },
      buildSystemAuthContext(workspaceId),
    );

    const linkedInUrl = person?.linkedinLink?.primaryLinkUrl ?? '';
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

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);
    const recipientHandle = normalizeLinkedInProfileUrl(vanitySlug);

    let resolvedProfileUrn: string;
    let recipientName = `${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`.trim();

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
        vanityUrl: recipientHandle,
      });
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
      }

      throw error;
    }

    const queueDelayMs = await this.safetyGuard.getSendQueueDelayMs(
      connectedAccount.id,
    );

    if (queueDelayMs > 0) {
      const slot = await this.safetyGuard.reserveQueuedSendSlot(
        connectedAccount.id,
      );
      const queuedToken = randomUUID();
      const provisionalConversationUrn = `urn:li:msg_conversation:queued:${queuedToken}`;
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: `linkedin-queued:${queuedToken}`,
        conversationUrn: provisionalConversationUrn,
        text: trimmedText,
        sentAt: new Date().toISOString(),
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
          delay: slot.delayMs,
          retryLimit: 1,
        },
      );

      this.logger.log(
        `Queued new LinkedIn conversation for channel ${messageChannelId} (delay ${Math.round(slot.delayMs / 1000)}s)`,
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
        clientOptions,
      );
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
      }

      throw error;
    }

    await this.safetyGuard.recordSuccessfulSend(
      connectedAccount.id,
      Math.random,
      { isNewConversation: true },
    );
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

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
  }

  async sendToLinkedInUrl({
    workspaceId,
    messageChannelId,
    linkedInUrl,
    text,
  }: {
    workspaceId: string;
    messageChannelId: string;
    linkedInUrl: string;
    text: string;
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
    const matchingPerson = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const personRepository =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<PersonWorkspaceEntity>(
            'person',
          );

        return personRepository
          .createQueryBuilder('person')
          .where(
            'LOWER(person."linkedinLinkPrimaryLinkUrl") LIKE :slugPattern',
            { slugPattern: `%/in/${vanitySlug.toLowerCase()}%` },
          )
          .getOne();
      },
      buildSystemAuthContext(workspaceId),
    );

    if (isDefined(matchingPerson)) {
      return this.startConversation({
        workspaceId,
        messageChannelId,
        personId: matchingPerson.id,
        text,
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

    await this.safetyGuard.assertWithinHardLimitsOrThrow({
      connectedAccountId: connectedAccount.id,
      dailySendLimit: config.dailySendLimit,
      hourlySendLimit: config.hourlySendLimit,
      dailyNewConversationLimit: config.dailyNewConversationLimit,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      isNewConversation: true,
    });

    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

    const resolved = await this.voyagerClient.resolveProfileUrnByVanity(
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

    const queueDelayMs = await this.safetyGuard.getSendQueueDelayMs(
      connectedAccount.id,
    );

    if (queueDelayMs > 0) {
      const slot = await this.safetyGuard.reserveQueuedSendSlot(
        connectedAccount.id,
      );
      const queuedToken = randomUUID();
      const persisted = await this.persistSentMessage({
        workspaceId,
        messageChannel,
        externalId: `linkedin-queued:${queuedToken}`,
        conversationUrn: `urn:li:msg_conversation:queued:${queuedToken}`,
        text: trimmedText,
        sentAt: new Date().toISOString(),
        recipients: [
          {
            handle: normalizedUrl,
            displayName: resolved.fullName || vanitySlug,
          },
        ],
      });

      await this.messageQueueService.add<LinkedInMessageSendJobData>(
        LINKEDIN_MESSAGE_SEND_JOB_NAME,
        {
          workspaceId,
          messageChannelId,
          kind: 'start',
          text: trimmedText,
          persistedMessageId: persisted.messageId,
          persistedMessageThreadId: persisted.messageThreadId,
          recipientProfileUrn: resolved.profileUrn,
          recipientHandle: normalizedUrl,
        },
        {
          workspaceId,
          isWorkspaceJob: true,
          delay: slot.delayMs,
          retryLimit: 1,
        },
      );

      return {
        messageId: persisted.messageId,
        messageThreadId: persisted.messageThreadId,
      };
    }

    const memberUrn =
      connectedAccount.externalAccountId ??
      (await this.voyagerClient.verifySession(credentials, clientOptions))
        .memberUrn;

    const started = await this.voyagerClient.startConversationWithRecipient(
      credentials,
      memberUrn,
      resolved.profileUrn,
      trimmedText,
      clientOptions,
    );

    await this.safetyGuard.recordSuccessfulSend(
      connectedAccount.id,
      Math.random,
      { isNewConversation: true },
    );
    await this.schedulePostSendFollowUpSync({ workspaceId, messageChannelId });

    const persisted = await this.persistSentMessage({
      workspaceId,
      messageChannel,
      externalId: started.externalId,
      conversationUrn: started.conversationUrn,
      text: trimmedText,
      sentAt: started.sentAt,
      recipients: [
        {
          handle: normalizedUrl,
          displayName: resolved.fullName || vanitySlug,
        },
      ],
    });

    return {
      messageId: persisted.messageId,
      messageThreadId: persisted.messageThreadId,
    };
  }

  async executeQueuedSend(data: LinkedInMessageSendJobData): Promise<void> {
    const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
      workspaceId: data.workspaceId,
      messageChannelId: data.messageChannelId,
    });
    const { connectedAccount } = messageChannel;

    try {
      const config = this.credentialsService.readConfig(connectedAccount);

      await this.safetyGuard.assertWithinHardLimitsOrThrow({
        connectedAccountId: connectedAccount.id,
        dailySendLimit: config.dailySendLimit,
        hourlySendLimit: config.hourlySendLimit,
        dailyNewConversationLimit: config.dailyNewConversationLimit,
        isWarmupEnabled: config.isWarmupEnabled,
        accountCreatedAt: connectedAccount.createdAt,
        isNewConversation: data.kind === 'start',
      });

      const credentials =
        this.credentialsService.extractCredentialsOrThrow(connectedAccount);
      const clientOptions =
        this.credentialsService.buildClientOptions(connectedAccount);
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
        }

        throw error;
      }

      await this.safetyGuard.recordSuccessfulSend(
        connectedAccount.id,
        Math.random,
        { isNewConversation: data.kind === 'start' },
      );

      await this.reconcileQueuedPersistedMessage({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
        persistedMessageId: data.persistedMessageId,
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
          messageThreadId: data.persistedMessageThreadId,
          personId: data.personId,
          profileUrn: data.recipientProfileUrn,
          recipientHandle: data.recipientHandle,
        });
      }

      await this.schedulePostSendFollowUpSync({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
      });
    } finally {
      await this.safetyGuard.releaseQueuedSendSlot(connectedAccount.id);
    }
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

    const existingConfig = this.credentialsService.readConfig(connectedAccount);
    const nextMap: Record<string, string> = {
      ...(existingConfig.vanityUrlByMailboxUrn ?? {}),
      [mailboxUrn]: vanityUrl,
    };
    const entries = Object.entries(nextMap);
    const trimmedMap =
      entries.length > LINKEDIN_VANITY_MAP_MAX_ENTRIES
        ? Object.fromEntries(entries.slice(-LINKEDIN_VANITY_MAP_MAX_ENTRIES))
        : nextMap;

    await this.connectedAccountRepository.update(
      { id: connectedAccount.id, workspaceId },
      {
        oidcTokenClaims: {
          ...existingConfig,
          vanityUrlByMailboxUrn: trimmedMap,
        } as Record<string, unknown>,
      } as Record<string, unknown>,
    );
  }

  private async reconcileQueuedPersistedMessage({
    workspaceId,
    messageChannelId,
    persistedMessageId,
    realExternalId,
    realConversationUrn,
  }: {
    workspaceId: string;
    messageChannelId: string;
    persistedMessageId: string;
    realExternalId: string;
    realConversationUrn: string;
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

      await messageRepository.update(
        { id: persistedMessageId },
        { headerMessageId: `linkedin:${realExternalId}` },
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
    }, buildSystemAuthContext(workspaceId));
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

    const memberId = toLinkedInMailboxUrn(profileUrn).replace(
      /^urn:li:fsd_profile:/i,
      '',
    );
    const opaqueHandle = isNonEmptyString(memberId)
      ? normalizeLinkedInProfileUrl(memberId)
      : null;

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

      if (messageIds.length > 0 && isDefined(opaqueHandle)) {
        await participantRepository.update(
          {
            messageId: In(messageIds),
            handle: opaqueHandle,
          },
          {
            handle: recipientHandle,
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
      const associationRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageChannelMessageAssociationWorkspaceEntity>(
          'messageChannelMessageAssociation',
        );
      const participantRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<MessageParticipantWorkspaceEntity>(
          'messageParticipant',
        );

      const latestMessage = await messageRepository.findOne({
        where: { messageThreadId },
        order: { receivedAt: 'DESC' },
      });

      if (!isDefined(latestMessage)) {
        throw new LinkedInChannelException(
          `No messages found in thread ${messageThreadId}`,
          LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
        );
      }

      const association = await associationRepository.findOne({
        where: {
          messageId: latestMessage.id,
          messageChannelId,
        },
      });

      const conversationUrn = association?.messageThreadExternalId;

      if (!isNonEmptyString(conversationUrn)) {
        throw new LinkedInChannelException(
          `Thread ${messageThreadId} has no LinkedIn conversation URN`,
          LinkedInChannelExceptionCode.INVALID_INPUT,
        );
      }

      const participants = await participantRepository.find({
        where: { messageId: latestMessage.id },
      });

      const recipients = participants
        .filter(
          (participant): participant is MessageParticipantWorkspaceEntity & { handle: string } =>
            isNonEmptyString(participant.handle) &&
            normalizeLinkedInProfileUrl(participant.handle) !== ownHandle,
        )
        .map((participant) => ({
          handle: normalizeLinkedInProfileUrl(participant.handle),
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

    const ownHandle = normalizeLinkedInProfileUrl(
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
              isDraft: false,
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
                  handle: recipient.handle,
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
