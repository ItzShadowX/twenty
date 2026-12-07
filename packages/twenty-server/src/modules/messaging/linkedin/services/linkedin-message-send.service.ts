import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import {
  ConnectedAccountProvider,
  MessageParticipantRole,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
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
import { type MessageWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message.workspace-entity';
import { MessagingSaveMessagesAndEnqueueContactCreationService } from 'src/modules/messaging/message-import-manager/services/messaging-save-messages-and-enqueue-contact-creation.service';
import { type PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';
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

@Injectable()
export class LinkedInMessageSendService {
  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly safetyGuard: LinkedInSafetyGuardService,
    private readonly saveMessagesService: MessagingSaveMessagesAndEnqueueContactCreationService,
    private readonly personHandleFieldService: PersonHandleFieldService,
    private readonly cacheLockService: CacheLockService,
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly cacheStorage: CacheStorageService,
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

    await this.safetyGuard.assertCanSendOrThrow({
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

    await this.safetyGuard.assertCanSendOrThrow({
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

    let started: {
      conversationUrn: string;
      externalId: string;
      sentAt: string;
    };
    let recipientName = `${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`.trim();

    try {
      const resolved = await this.voyagerClient.resolveProfileUrnByVanity(
        credentials,
        vanitySlug,
        clientOptions,
      );

      await this.cacheStorage.set(
        `linkedin:vanity-url:${workspaceId}:${toLinkedInMailboxUrn(resolved.profileUrn)}`,
        normalizeLinkedInProfileUrl(vanitySlug),
        LINKEDIN_VANITY_MAP_TTL_MS,
      );

      if (!isNonEmptyString(recipientName)) {
        recipientName = resolved.fullName;
      }

      const memberUrn =
        connectedAccount.externalAccountId ??
        (await this.voyagerClient.verifySession(credentials, clientOptions))
          .memberUrn;

      started = await this.voyagerClient.startConversationWithRecipient(
        credentials,
        memberUrn,
        resolved.profileUrn,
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

    const recipientHandle = normalizeLinkedInProfileUrl(vanitySlug);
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

    return {
      messageId: persisted.messageId,
      messageThreadId: persisted.messageThreadId,
    };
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
