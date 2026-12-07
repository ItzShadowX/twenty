import {
  ConnectedAccountProvider,
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
  MessageChannelType,
} from 'twenty-shared/types';
import { type Repository } from 'typeorm';

import { type EmailingDomainService } from 'src/engine/core-modules/emailing-domain/services/emailing-domain.service';
import { EmailConnectionSecurity } from 'src/engine/core-modules/imap-smtp-caldav-connection/enums/email-connection-security.enum';
import { type ImapSmtpCaldavService } from 'src/engine/core-modules/imap-smtp-caldav-connection/services/imap-smtp-caldav-connection.service';
import { type MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { type ConnectedAccountMetadataService } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.service';
import { type ConnectedAccountTokenEncryptionService } from 'src/engine/metadata-modules/connected-account/services/connected-account-token-encryption.service';
import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { MessageChannelMetadataService } from 'src/engine/metadata-modules/message-channel/message-channel-metadata.service';
import {
  MessageChannelException,
  MessageChannelExceptionCode,
} from 'src/engine/metadata-modules/message-channel/message-channel.exception';
import { type ChannelVisibilityRuleSyncSchedulerService } from 'src/engine/permissions/channel-visibility/services/channel-visibility-rule-sync-scheduler.service';
import { type WorkspaceEventEmitter } from 'src/engine/workspace-event-emitter/workspace-event-emitter';
import { type MessageChannelSyncStatusService } from 'src/modules/messaging/common/services/message-channel-sync-status.service';
import { type SyncMessageFoldersService } from 'src/modules/messaging/message-folder-manager/services/sync-message-folders.service';

describe('MessageChannelMetadataService (Workspace SMTP/IMAP)', () => {
  const repository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    create: jest.fn((data) => ({ id: 'mc-1', ...data })),
    save: jest.fn((entity) => Promise.resolve(entity)),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const connectedAccountMetadataService = {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    findById: jest.fn(),
    isAdministrableByCaller: jest.fn(),
  };

  const emailingDomainService = {
    validateNoCampaignSendingOrThrow: jest.fn(),
  };

  const workspaceEventEmitter = {
    emitCustomBatchEvent: jest.fn(),
  };

  const channelVisibilityRuleSyncSchedulerService = {
    scheduleSync: jest.fn(),
  };

  const messageChannelSyncStatusService = {
    getImportProgress: jest.fn(),
    resetAndMarkAsMessagesListFetchPending: jest.fn(),
    markAsMessagesListFetchScheduled: jest.fn(),
  };

  const imapSmtpCaldavService = {
    validateAndTestConnectionParameters: jest.fn(),
  };

  const connectedAccountTokenEncryptionService = {
    encryptConnectionParameters: jest.fn(({ connectionParameters }) => ({
      ...connectionParameters,
      ...(connectionParameters.SMTP
        ? {
            SMTP: {
              ...connectionParameters.SMTP,
              password: 'enc:v2:smtp-secret',
            },
          }
        : {}),
      ...(connectionParameters.IMAP
        ? {
            IMAP: {
              ...connectionParameters.IMAP,
              password: 'enc:v2:imap-secret',
            },
          }
        : {}),
    })),
    decryptConnectionParameters: jest.fn(({ connectionParameters }) => ({
      ...connectionParameters,
    })),
  };

  const syncMessageFoldersService = {
    syncMessageFolders: jest.fn(),
  };

  const messageQueueService = {
    add: jest.fn(),
  };

  const service = new MessageChannelMetadataService(
    repository as unknown as Repository<MessageChannelEntity>,
    connectedAccountMetadataService as unknown as ConnectedAccountMetadataService,
    emailingDomainService as unknown as EmailingDomainService,
    workspaceEventEmitter as unknown as WorkspaceEventEmitter,
    channelVisibilityRuleSyncSchedulerService as unknown as ChannelVisibilityRuleSyncSchedulerService,
    messageChannelSyncStatusService as unknown as MessageChannelSyncStatusService,
    imapSmtpCaldavService as unknown as ImapSmtpCaldavService,
    connectedAccountTokenEncryptionService as unknown as ConnectedAccountTokenEncryptionService,
    syncMessageFoldersService as unknown as SyncMessageFoldersService,
    messageQueueService as unknown as MessageQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    repository.find.mockResolvedValue([]);
    connectedAccountMetadataService.create.mockResolvedValue({
      id: 'ca-1',
      handle: 'support@acme.com',
      provider: ConnectedAccountProvider.EMAIL_GROUP,
      scope: 'WORKSPACE',
    });
  });

  it('creates a workspace SMTP + IMAP email channel, encrypts credentials, and triggers IMAP sync', async () => {
    const smtpConfig = {
      host: 'smtp.acme.com',
      port: 587,
      username: 'support@acme.com',
      password: 'smtp-password',
      connectionSecurity: EmailConnectionSecurity.STARTTLS,
    };
    const imapConfig = {
      host: 'imap.acme.com',
      port: 993,
      username: 'support@acme.com',
      password: 'imap-password',
      connectionSecurity: EmailConnectionSecurity.SSL_TLS,
    };

    imapSmtpCaldavService.validateAndTestConnectionParameters.mockResolvedValue(
      {
        name: 'Support Team',
        SMTP: smtpConfig,
        IMAP: imapConfig,
      },
    );
    repository.findOne.mockResolvedValue({
      id: 'mc-1',
      connectedAccount: { id: 'ca-1', handle: 'support@acme.com' },
      messageFolders: [],
    });

    const result = await service.createEmailGroupChannel({
      handle: 'Support@Acme.com ',
      displayName: 'Support Team',
      connectionParameters: { SMTP: smtpConfig, IMAP: imapConfig },
      userWorkspaceId: 'uw-1',
      workspaceId: 'ws-1',
    });

    expect(
      imapSmtpCaldavService.validateAndTestConnectionParameters,
    ).toHaveBeenCalledWith({
      connectionParameters: {
        name: 'Support Team',
        SMTP: smtpConfig,
        IMAP: imapConfig,
      },
      handle: 'support@acme.com',
      existingConnectionParameters: null,
    });
    expect(connectedAccountMetadataService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'ws-1',
        handle: 'support@acme.com',
        provider: ConnectedAccountProvider.EMAIL_GROUP,
        scope: 'WORKSPACE',
        connectionParameters: expect.objectContaining({
          SMTP: expect.objectContaining({ password: 'enc:v2:smtp-secret' }),
          IMAP: expect.objectContaining({ password: 'enc:v2:imap-secret' }),
        }),
      }),
    );
    expect(result.messageChannel).toMatchObject({
      handle: 'support@acme.com',
      displayName: 'Support Team',
      type: MessageChannelType.EMAIL_GROUP,
      isSyncEnabled: true,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      syncStatus: MessageChannelSyncStatus.ACTIVE,
    });
    expect(syncMessageFoldersService.syncMessageFolders).toHaveBeenCalledTimes(
      1,
    );
    expect(messageQueueService.add).toHaveBeenCalledTimes(1);
  });

  it('creates an SMTP-only channel with IMAP sync disabled and does not enqueue IMAP polling', async () => {
    const smtpConfig = {
      host: 'smtp.acme.com',
      port: 587,
      username: 'noreply@acme.com',
      password: 'smtp-password',
      connectionSecurity: EmailConnectionSecurity.STARTTLS,
    };

    imapSmtpCaldavService.validateAndTestConnectionParameters.mockResolvedValue(
      {
        name: null,
        SMTP: smtpConfig,
      },
    );

    const result = await service.createEmailGroupChannel({
      handle: 'noreply@acme.com',
      connectionParameters: { SMTP: smtpConfig },
      userWorkspaceId: 'uw-1',
      workspaceId: 'ws-1',
    });

    expect(result.messageChannel).toMatchObject({
      handle: 'noreply@acme.com',
      isSyncEnabled: false,
      syncStage: MessageChannelSyncStage.PENDING_CONFIGURATION,
      syncStatus: MessageChannelSyncStatus.NOT_SYNCED,
    });
    expect(syncMessageFoldersService.syncMessageFolders).not.toHaveBeenCalled();
    expect(messageQueueService.add).not.toHaveBeenCalled();
  });

  it('rejects creating an email channel with neither SMTP nor IMAP', async () => {
    await expect(
      service.createEmailGroupChannel({
        handle: 'support@acme.com',
        connectionParameters: {},
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
      }),
    ).rejects.toThrow(MessageChannelException);

    await expect(
      service.createEmailGroupChannel({
        handle: 'support@acme.com',
        connectionParameters: {},
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
      }),
    ).rejects.toMatchObject({
      code: MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
    });
  });

  it('creates an email channel with CALDAV parameters', async () => {
    const caldavConfig = {
      host: 'caldav.acme.com',
      port: 443,
      username: 'support@acme.com',
      password: 'secret',
      connectionSecurity: EmailConnectionSecurity.SSL_TLS,
    };

    imapSmtpCaldavService.validateAndTestConnectionParameters.mockResolvedValueOnce(
      {
        name: null,
        CALDAV: caldavConfig,
      },
    );

    const result = await service.createEmailGroupChannel({
      handle: 'support@acme.com',
      connectionParameters: {
        CALDAV: caldavConfig,
      },
      userWorkspaceId: 'uw-1',
      workspaceId: 'ws-1',
    });

    expect(
      imapSmtpCaldavService.validateAndTestConnectionParameters,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionParameters: expect.objectContaining({
          CALDAV: caldavConfig,
        }),
      }),
    );
    expect(result.messageChannel).toBeDefined();
  });

  it('rejects duplicate workspace email channel handles', async () => {
    repository.find.mockResolvedValueOnce([
      {
        id: 'existing-mc',
        connectedAccount: { handle: 'support@acme.com' },
      },
    ]);

    await expect(
      service.createEmailGroupChannel({
        handle: 'SUPPORT@acme.com',
        connectionParameters: {
          SMTP: {
            host: 'smtp.acme.com',
            port: 587,
            password: 'secret',
          },
        },
        userWorkspaceId: 'uw-1',
        workspaceId: 'ws-1',
      }),
    ).rejects.toMatchObject({
      code: MessageChannelExceptionCode.INVALID_MESSAGE_CHANNEL_INPUT,
    });
  });

  it('updates SMTP/IMAP connection parameters and disables sync when IMAP is removed', async () => {
    const smtpConfig = {
      host: 'smtp.acme.com',
      port: 465,
      username: 'support@acme.com',
      password: 'new-password',
      connectionSecurity: EmailConnectionSecurity.SSL_TLS,
    };

    repository.findOne.mockResolvedValue({
      id: 'mc-1',
      connectedAccountId: 'ca-1',
      type: MessageChannelType.EMAIL_GROUP,
      displayName: 'Support Team',
    });
    connectedAccountMetadataService.findById.mockResolvedValue({
      id: 'ca-1',
      handle: 'support@acme.com',
      provider: ConnectedAccountProvider.EMAIL_GROUP,
      scope: 'WORKSPACE',
      connectionParameters: {
        IMAP: { host: 'imap.acme.com', port: 993, password: 'enc:v2:old' },
      },
    });
    connectedAccountMetadataService.isAdministrableByCaller.mockResolvedValue(
      true,
    );
    imapSmtpCaldavService.validateAndTestConnectionParameters.mockResolvedValue(
      {
        name: 'Support Team',
        SMTP: smtpConfig,
      },
    );
    repository.findOneOrFail.mockResolvedValue({
      id: 'mc-1',
      displayName: 'Support Team',
      isSyncEnabled: false,
      syncStatus: MessageChannelSyncStatus.NOT_SYNCED,
    });

    const updated = await service.updateEmailGroupChannel({
      id: 'mc-1',
      connectionParameters: { SMTP: smtpConfig },
      userWorkspaceId: 'uw-1',
      workspaceId: 'ws-1',
    });

    expect(connectedAccountMetadataService.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ca-1',
        workspaceId: 'ws-1',
        data: expect.objectContaining({
          authFailedAt: null,
          authFailedReason: null,
        }),
      }),
    );
    expect(repository.update).toHaveBeenCalledWith(
      { id: 'mc-1', workspaceId: 'ws-1' },
      expect.objectContaining({
        isSyncEnabled: false,
        syncStage: MessageChannelSyncStage.PENDING_CONFIGURATION,
        syncStatus: MessageChannelSyncStatus.NOT_SYNCED,
      }),
    );
    expect(updated.isSyncEnabled).toBe(false);
  });
});
