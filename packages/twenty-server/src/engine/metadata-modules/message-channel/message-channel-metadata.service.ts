import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { In, Repository } from 'typeorm';

import {
  ConnectedAccountProvider,
  MessageChannelContactAutoCreationPolicy,
  MessageChannelPendingGroupEmailsAction,
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
  MessageChannelType,
  MessageChannelVisibility,
} from 'twenty-shared/types';

import { EmailingDomainService } from 'src/engine/core-modules/emailing-domain/services/emailing-domain.service';
import { type EmailAccountConnectionParametersInput } from 'src/engine/core-modules/imap-smtp-caldav-connection/dtos/imap-smtp-caldav-connection.input';
import { ImapSmtpCaldavService } from 'src/engine/core-modules/imap-smtp-caldav-connection/services/imap-smtp-caldav-connection.service';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ConnectedAccountMetadataService } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.service';
import { ConnectedAccountTokenEncryptionService } from 'src/engine/metadata-modules/connected-account/services/connected-account-token-encryption.service';
import { MESSAGE_CHANNEL_DELETED_EVENT } from 'src/engine/metadata-modules/message-channel/constants/message-channel-deleted.constant';
import { CreateEmailGroupChannelOutput } from 'src/engine/metadata-modules/message-channel/dtos/create-email-group-channel.output';
import { MessageChannelDTO } from 'src/engine/metadata-modules/message-channel/dtos/message-channel.dto';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  MessageChannelException,
  MessageChannelExceptionCode,
} from 'src/engine/metadata-modules/message-channel/message-channel.exception';
import { type MessageChannelDeletedEvent } from 'src/engine/metadata-modules/message-channel/types/message-channel-deleted.type';
import { ChannelVisibilityRuleSyncSchedulerService } from 'src/engine/permissions/channel-visibility/services/channel-visibility-rule-sync-scheduler.service';
import { WorkspaceEventEmitter } from 'src/engine/workspace-event-emitter/workspace-event-emitter';
import { MessageChannelSyncStatusService } from 'src/modules/messaging/common/services/message-channel-sync-status.service';
import { SyncMessageFoldersService } from 'src/modules/messaging/message-folder-manager/services/sync-message-folders.service';
import {
  MessagingMessageListFetchJob,
  type MessagingMessageListFetchJobData,
} from 'src/modules/messaging/message-import-manager/jobs/messaging-message-list-fetch.job';

@Injectable()
export class MessageChannelMetadataService {
  private readonly logger = new Logger(MessageChannelMetadataService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly repository: Repository<MessageChannelEntity>,
    private readonly connectedAccountMetadataService: ConnectedAccountMetadataService,
    private readonly emailingDomainService: EmailingDomainService,
    private readonly workspaceEventEmitter: WorkspaceEventEmitter,
    private readonly channelVisibilityRuleSyncSchedulerService: ChannelVisibilityRuleSyncSchedulerService,
    private readonly messageChannelSyncStatusService: MessageChannelSyncStatusService,
    private readonly imapSmtpCaldavService: ImapSmtpCaldavService,
    private readonly connectedAccountTokenEncryptionService: ConnectedAccountTokenEncryptionService,
    private readonly syncMessageFoldersService: SyncMessageFoldersService,
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {}

  async getImportProgress({
    messageChannelId,
    workspaceId,
  }: {
    messageChannelId: string;
    workspaceId: string;
  }): Promise<number | null> {
    return this.messageChannelSyncStatusService.getImportProgress({
      messageChannelId,
      workspaceId,
    });
  }

  async findAll(workspaceId: string): Promise<MessageChannelDTO[]> {
    return this.repository.find({ where: { workspaceId } });
  }

  async findByUserWorkspaceId({
    userWorkspaceId,
    workspaceId,
  }: {
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO[]> {
    const userAccountIds =
      await this.connectedAccountMetadataService.getUserConnectedAccountIds({
        userWorkspaceId,
        workspaceId,
      });

    const sharedAccountIds =
      await this.connectedAccountMetadataService.getWorkspaceSharedConnectedAccountIds(
        { workspaceId },
      );

    return this.findByConnectedAccountIds({
      connectedAccountIds: [
        ...new Set([...userAccountIds, ...sharedAccountIds]),
      ],
      workspaceId,
    });
  }

  async findByConnectedAccountIdForUser({
    connectedAccountId,
    userWorkspaceId,
    workspaceId,
  }: {
    connectedAccountId: string;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO[]> {
    await this.connectedAccountMetadataService.verifyUsableByCaller({
      id: connectedAccountId,
      userWorkspaceId,
      workspaceId,
    });

    return this.findByConnectedAccountId({ connectedAccountId, workspaceId });
  }

  async findByConnectedAccountId({
    connectedAccountId,
    workspaceId,
  }: {
    connectedAccountId: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO[]> {
    return this.repository.find({
      where: { connectedAccountId, workspaceId },
    });
  }

  async findByConnectedAccountIds({
    connectedAccountIds,
    workspaceId,
  }: {
    connectedAccountIds: string[];
    workspaceId: string;
  }): Promise<MessageChannelDTO[]> {
    if (connectedAccountIds.length === 0) {
      return [];
    }

    return this.repository.find({
      where: { connectedAccountId: In(connectedAccountIds), workspaceId },
    });
  }

  async findById({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO | null> {
    return this.repository.findOne({ where: { id, workspaceId } });
  }

  async verifyUsableByCaller({
    id,
    userWorkspaceId,
    workspaceId,
  }: {
    id: string;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelEntity> {
    const messageChannel = await this.findByIdOrThrow({ id, workspaceId });

    await this.connectedAccountMetadataService.verifyUsableByCaller({
      id: messageChannel.connectedAccountId,
      userWorkspaceId,
      workspaceId,
    });

    return messageChannel;
  }

  async verifyAdministrableByCaller({
    id,
    userWorkspaceId,
    workspaceId,
  }: {
    id: string;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelEntity> {
    const messageChannel = await this.findByIdOrThrow({ id, workspaceId });

    const connectedAccount =
      await this.connectedAccountMetadataService.findById({
        id: messageChannel.connectedAccountId,
        workspaceId,
      });

    if (!isDefined(connectedAccount)) {
      throw new MessageChannelException(
        `Connected account ${messageChannel.connectedAccountId} of message channel ${id} not found`,
        MessageChannelExceptionCode.MESSAGE_CHANNEL_NOT_FOUND,
      );
    }

    const isAdministrableByCaller =
      await this.connectedAccountMetadataService.isAdministrableByCaller({
        connectedAccount,
        userWorkspaceId,
      });

    if (!isAdministrableByCaller) {
      throw new MessageChannelException(
        `Message channel ${id} cannot be administered by user workspace ${userWorkspaceId}`,
        MessageChannelExceptionCode.MESSAGE_CHANNEL_OWNERSHIP_VIOLATION,
      );
    }

    return messageChannel;
  }

  private async findByIdOrThrow({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<MessageChannelEntity> {
    const messageChannel = await this.repository.findOne({
      where: { id, workspaceId },
    });

    if (!isDefined(messageChannel)) {
      throw new MessageChannelException(
        `Message channel ${id} not found`,
        MessageChannelExceptionCode.MESSAGE_CHANNEL_NOT_FOUND,
      );
    }

    return messageChannel;
  }

  async create(
    data: Partial<MessageChannelEntity> & {
      workspaceId: string;
      handle: string;
      connectedAccountId: string;
      visibility: MessageChannelVisibility;
      type: MessageChannelType;
      syncStage: MessageChannelSyncStage;
    },
  ): Promise<MessageChannelDTO> {
    const entity = this.repository.create(data);
    const savedEntity = await this.repository.save(entity);

    await this.channelVisibilityRuleSyncSchedulerService.scheduleSync(
      data.workspaceId,
    );

    return savedEntity;
  }

  async update({
    id,
    workspaceId,
    data,
  }: {
    id: string;
    workspaceId: string;
    data: Partial<MessageChannelEntity>;
  }): Promise<MessageChannelDTO> {
    await this.repository.update(
      { id, workspaceId },
      data as Record<string, unknown>,
    );

    if ('visibility' in data) {
      await this.channelVisibilityRuleSyncSchedulerService.scheduleSync(
        workspaceId,
      );
    }

    return this.repository.findOneOrFail({ where: { id, workspaceId } });
  }

  async createEmailGroupChannel({
    handle,
    displayName,
    connectionParameters,
    userWorkspaceId,
    workspaceId,
  }: {
    handle: string;
    displayName?: string;
    connectionParameters: EmailAccountConnectionParametersInput;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<CreateEmailGroupChannelOutput> {
    const normalizedHandle = handle.trim().toLowerCase();

    this.assertEmailGroupConnectionProtocolsOrThrow(connectionParameters);

    const existingChannels = await this.repository.find({
      where: { workspaceId, type: MessageChannelType.EMAIL_GROUP },
      relations: { connectedAccount: true },
    });

    const duplicateChannel = existingChannels.find(
      (channel) =>
        channel.connectedAccount?.handle.trim().toLowerCase() ===
        normalizedHandle,
    );

    if (isDefined(duplicateChannel)) {
      throw new MessageChannelException(
        `Email channel for ${normalizedHandle} already exists in workspace ${workspaceId}`,
        MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
        {
          userFriendlyMessage: msg`An email channel for ${normalizedHandle} already exists in this workspace.`,
        },
      );
    }

    const trimmedDisplayName = displayName?.trim();
    const resolvedDisplayName = isNonEmptyString(trimmedDisplayName)
      ? trimmedDisplayName
      : null;

    const validatedConnectionParameters =
      await this.imapSmtpCaldavService.validateAndTestConnectionParameters({
        connectionParameters: {
          name: resolvedDisplayName,
          IMAP: connectionParameters.IMAP,
          SMTP: connectionParameters.SMTP,
        },
        handle: normalizedHandle,
        existingConnectionParameters: null,
      });

    const encryptedConnectionParameters =
      this.connectedAccountTokenEncryptionService.encryptConnectionParameters({
        connectionParameters: validatedConnectionParameters,
        workspaceId,
      });

    const connectedAccount = await this.connectedAccountMetadataService.create({
      workspaceId,
      handle: normalizedHandle,
      provider: ConnectedAccountProvider.EMAIL_GROUP,
      userWorkspaceId,
      accessToken: null,
      refreshToken: null,
      connectionParameters: encryptedConnectionParameters,
      scope: 'WORKSPACE',
    });

    const hasImap = isDefined(validatedConnectionParameters.IMAP);

    const messageChannel = await this.create({
      workspaceId,
      handle: normalizedHandle,
      displayName: resolvedDisplayName,
      connectedAccountId: connectedAccount.id,
      type: MessageChannelType.EMAIL_GROUP,
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      syncStage: hasImap
        ? MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING
        : MessageChannelSyncStage.PENDING_CONFIGURATION,
      syncStatus: hasImap
        ? MessageChannelSyncStatus.ACTIVE
        : MessageChannelSyncStatus.NOT_SYNCED,
      isSyncEnabled: hasImap,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy:
        MessageChannelContactAutoCreationPolicy.SENT_AND_RECEIVED,
      excludeGroupEmails: false,
      excludeNonProfessionalEmails: false,
      pendingGroupEmailsAction: MessageChannelPendingGroupEmailsAction.NONE,
    });

    if (hasImap) {
      await this.triggerInitialImapSync({
        messageChannelId: messageChannel.id,
        workspaceId,
      });
    }

    return { messageChannel };
  }

  async delete({
    id,
    workspaceId,
  }: {
    id: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO> {
    const messageChannel = await this.repository.findOneOrFail({
      where: { id, workspaceId },
    });

    await this.repository.delete({ id, workspaceId });

    await this.channelVisibilityRuleSyncSchedulerService.scheduleSync(
      workspaceId,
    );

    this.workspaceEventEmitter.emitCustomBatchEvent<MessageChannelDeletedEvent>(
      MESSAGE_CHANNEL_DELETED_EVENT,
      [{ messageChannelId: id }],
      workspaceId,
    );

    return messageChannel;
  }

  async updateEmailGroupChannel({
    id,
    displayName,
    connectionParameters,
    userWorkspaceId,
    workspaceId,
  }: {
    id: string;
    displayName?: string | null;
    connectionParameters?: EmailAccountConnectionParametersInput;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO> {
    const messageChannel = await this.verifyAdministrableByCaller({
      id,
      userWorkspaceId,
      workspaceId,
    });

    if (messageChannel.type !== MessageChannelType.EMAIL_GROUP) {
      throw new MessageChannelException(
        `Message channel ${id} is not an email group`,
        MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
      );
    }

    const connectedAccount =
      await this.connectedAccountMetadataService.findById({
        id: messageChannel.connectedAccountId,
        workspaceId,
      });

    if (!isDefined(connectedAccount)) {
      throw new MessageChannelException(
        `Connected account ${messageChannel.connectedAccountId} of message channel ${id} not found`,
        MessageChannelExceptionCode.MESSAGE_CHANNEL_NOT_FOUND,
      );
    }

    const resolvedDisplayName =
      displayName === undefined
        ? messageChannel.displayName
        : isNonEmptyString(displayName?.trim())
          ? displayName.trim()
          : null;

    if (isDefined(connectionParameters)) {
      this.assertEmailGroupConnectionProtocolsOrThrow(connectionParameters);

      const existingPlaintextConnectionParameters = isDefined(
        connectedAccount.connectionParameters,
      )
        ? this.connectedAccountTokenEncryptionService.decryptConnectionParameters(
            {
              connectionParameters: connectedAccount.connectionParameters,
              workspaceId,
            },
          )
        : null;

      const validatedConnectionParameters =
        await this.imapSmtpCaldavService.validateAndTestConnectionParameters({
          connectionParameters: {
            name: resolvedDisplayName,
            IMAP: connectionParameters.IMAP,
            SMTP: connectionParameters.SMTP,
          },
          handle: connectedAccount.handle,
          existingConnectionParameters: existingPlaintextConnectionParameters,
        });

      const encryptedConnectionParameters =
        this.connectedAccountTokenEncryptionService.encryptConnectionParameters(
          {
            connectionParameters: validatedConnectionParameters,
            workspaceId,
          },
        );

      await this.connectedAccountMetadataService.update({
        id: connectedAccount.id,
        workspaceId,
        data: {
          connectionParameters: encryptedConnectionParameters,
          authFailedAt: null,
          authFailedReason: null,
        },
      });

      const hasImap = isDefined(validatedConnectionParameters.IMAP);

      const updatedChannel = await this.update({
        id,
        workspaceId,
        data: {
          displayName: resolvedDisplayName,
          isSyncEnabled: hasImap,
          syncStage: hasImap
            ? MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING
            : MessageChannelSyncStage.PENDING_CONFIGURATION,
          syncStatus: hasImap
            ? MessageChannelSyncStatus.ACTIVE
            : MessageChannelSyncStatus.NOT_SYNCED,
        },
      });

      if (hasImap) {
        await this.triggerInitialImapSync({
          messageChannelId: updatedChannel.id,
          workspaceId,
        });
      }

      return updatedChannel;
    }

    if (displayName === undefined) {
      return messageChannel;
    }

    if (isDefined(connectedAccount.connectionParameters)) {
      await this.connectedAccountMetadataService.update({
        id: connectedAccount.id,
        workspaceId,
        data: {
          connectionParameters: {
            ...connectedAccount.connectionParameters,
            name: resolvedDisplayName,
          },
        },
      });
    }

    return this.update({
      id,
      workspaceId,
      data: {
        displayName: resolvedDisplayName,
      },
    });
  }

  async deleteEmailGroupChannel({
    id,
    userWorkspaceId,
    workspaceId,
  }: {
    id: string;
    userWorkspaceId: string;
    workspaceId: string;
  }): Promise<MessageChannelDTO> {
    const messageChannel = await this.verifyAdministrableByCaller({
      id,
      userWorkspaceId,
      workspaceId,
    });

    if (messageChannel.type !== MessageChannelType.EMAIL_GROUP) {
      throw new MessageChannelException(
        `Message channel ${id} is not an email group`,
        MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
      );
    }

    await this.emailingDomainService.validateNoCampaignSendingOrThrow(
      workspaceId,
    );

    await this.connectedAccountMetadataService.delete({
      id: messageChannel.connectedAccountId,
      workspaceId,
    });

    return messageChannel;
  }

  private assertEmailGroupConnectionProtocolsOrThrow(
    connectionParameters: EmailAccountConnectionParametersInput,
  ): void {
    if (isDefined(connectionParameters.CALDAV)) {
      throw new MessageChannelException(
        'CalDAV is not supported on workspace communication email channels',
        MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
        {
          userFriendlyMessage: msg`Only SMTP and IMAP settings are supported for workspace email channels.`,
        },
      );
    }

    if (
      !isDefined(connectionParameters.SMTP) &&
      !isDefined(connectionParameters.IMAP)
    ) {
      throw new MessageChannelException(
        'At least SMTP or IMAP connection parameters must be provided',
        MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
        {
          userFriendlyMessage: msg`Please configure at least SMTP or IMAP settings for this email channel.`,
        },
      );
    }
  }

  private async triggerInitialImapSync({
    messageChannelId,
    workspaceId,
  }: {
    messageChannelId: string;
    workspaceId: string;
  }): Promise<void> {
    const channelWithRelations = await this.repository.findOne({
      where: { id: messageChannelId, workspaceId },
      relations: ['connectedAccount', 'messageFolders'],
    });

    if (isDefined(channelWithRelations)) {
      try {
        await this.syncMessageFoldersService.syncMessageFolders({
          messageChannel: channelWithRelations,
          workspaceId,
        });
      } catch (error) {
        this.logger.warn(
          `Initial IMAP folder sync failed for email channel ${messageChannelId}, will retry on next scheduled sync: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    await this.messageChannelSyncStatusService.resetAndMarkAsMessagesListFetchPending(
      [messageChannelId],
      workspaceId,
    );

    await this.messageQueueService.add<MessagingMessageListFetchJobData>(
      MessagingMessageListFetchJob.name,
      { workspaceId, messageChannelId },
      {
        workspaceId,
        isWorkspaceJob: true,
      },
    );
  }
}
