import { type QueryRunner } from 'typeorm';

import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import {
  CalendarChannelVisibility,
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
  MessageChannelType,
  MessageChannelVisibility,
  MessageFolderPendingSyncAction,
} from 'twenty-shared/types';

import { EmailConnectionSecurity } from 'src/engine/core-modules/imap-smtp-caldav-connection/enums/email-connection-security.enum';

import {
  SEED_APPLE_WORKSPACE_ID,
  SEED_YCOMBINATOR_WORKSPACE_ID,
} from 'src/engine/workspace-manager/dev-seeder/core/constants/seeder-workspaces.constant';
import { USER_WORKSPACE_DATA_SEED_IDS } from 'src/engine/workspace-manager/dev-seeder/core/utils/seed-user-workspaces.util';
import { CALENDAR_CHANNEL_DATA_SEED_IDS } from 'src/engine/workspace-manager/dev-seeder/core/constants/calendar-channel-seed-ids.constant';
import { getCommunicationSeedIds } from 'src/engine/workspace-manager/dev-seeder/core/constants/communication-seed-ids.constant';
import { MESSAGE_CHANNEL_DATA_SEED_IDS } from 'src/engine/workspace-manager/dev-seeder/core/constants/message-channel-seed-ids.constant';
import { MESSAGE_FOLDER_DATA_SEED_IDS } from 'src/engine/workspace-manager/dev-seeder/core/constants/message-folder-seed-ids.constant';
import { getSeededEmailGroupDomains } from 'src/engine/workspace-manager/dev-seeder/core/utils/seed-emailing-domains.util';
import { CONNECTED_ACCOUNT_DATA_SEED_IDS } from 'src/engine/workspace-manager/dev-seeder/data/constants/connected-account-data-seeds.constant';

type SeedMetadataEntitiesArgs = {
  queryRunner: QueryRunner;
  schemaName: string;
  workspaceId: string;
  encryptSecret: (plaintext: string) => string;
};

const DAY_IN_MS = 24 * 60 * 60 * 1000;

// YC workspace needs its own entity IDs since core tables have a single PK
const YC_CONNECTED_ACCOUNT_IDS = {
  TIM: '30303030-9ac0-4390-9a1a-ab4d2c4e1bb7',
  JONY: '30303030-0cc8-4d60-a3a4-803245698908',
  PHIL: '30303030-cafc-4323-908d-e5b42ad69fdf',
  JANE: '30303030-b5c7-46f0-bf5c-3f4e4b3f7c1a',
  JANE_DELETABLE: '30303030-d1e5-4a8f-9c3b-7f6d5e4c3b2a',
  JONY_SHARED: '30303030-c7b4-4f1a-8e2d-6b9a0f3c5d18',
  TIM_SHARED_ARCHIVED: '30303030-e3a9-4d76-b0c1-5f8e2a7d4c93',
  SUPPORT_GROUP: '30303030-5a1e-4b2c-9d3e-100000000001',
  CONTACT_GROUP: '30303030-5a1e-4b2c-9d3e-100000000002',
};

const YC_MESSAGE_CHANNEL_IDS = {
  TIM: '30303030-9b80-4c2c-a597-383db48de1d6',
  JONY: '30303030-5ffe-4b32-814a-983d5e4911cd',
  PHIL: '30303030-e2f1-49b5-85d2-5d3a3386990c',
  JANE: '30303030-8c4d-4e71-a672-2e6a8c9f1b3d',
  SUPPORT: '30303030-e2f1-49b5-85d2-5d3a3386990d',
  SALES: '30303030-e2f1-49b5-85d2-5d3a3386990e',
  SUPPORT_GROUP: '30303030-5a1e-4b2c-9d3e-200000000001',
  CONTACT_GROUP: '30303030-5a1e-4b2c-9d3e-200000000002',
} as const;

const YC_CALENDAR_CHANNEL_IDS = {
  TIM: '30303030-a40f-4faf-bb9f-c6f9945b8203',
  JONY: '30303030-a40f-4faf-bb9f-c6f9945b8204',
  PHIL: '30303030-a40f-4faf-bb9f-c6f9945b8205',
  JANE: '30303030-a40f-4faf-bb9f-c6f9945b8208',
  COMPANY_MAIN: '30303030-a40f-4faf-bb9f-c6f9945b8206',
  TEAM_CALENDAR: '30303030-a40f-4faf-bb9f-c6f9945b8207',
} as const;

const YC_MESSAGE_FOLDER_IDS = {
  TIM_INBOX: '30303030-1234-4567-8901-abcdef012345',
  TIM_SENT: '30303030-1234-4567-8901-abcdef012349',
  JONY_INBOX: '30303030-1234-4567-8901-abcdef012346',
  JANE_INBOX: '30303030-1234-4567-8901-abcdef012347',
  JANE_SENT: '30303030-1234-4567-8901-abcdef012348',
} as const;

const getSeedIds = (workspaceId: string) => {
  if (workspaceId === SEED_YCOMBINATOR_WORKSPACE_ID) {
    return {
      userWorkspaceIds: {
        TIM: USER_WORKSPACE_DATA_SEED_IDS.TIM_ACME,
        JONY: USER_WORKSPACE_DATA_SEED_IDS.JONY_ACME,
        PHIL: USER_WORKSPACE_DATA_SEED_IDS.PHIL_ACME,
        JANE: USER_WORKSPACE_DATA_SEED_IDS.JANE_ACME,
      },
      connectedAccountIds: YC_CONNECTED_ACCOUNT_IDS,
      messageChannelIds: YC_MESSAGE_CHANNEL_IDS,
      calendarChannelIds: YC_CALENDAR_CHANNEL_IDS,
      messageFolderIds: YC_MESSAGE_FOLDER_IDS,
    };
  }

  return {
    userWorkspaceIds: {
      TIM: USER_WORKSPACE_DATA_SEED_IDS.TIM,
      JONY: USER_WORKSPACE_DATA_SEED_IDS.JONY,
      PHIL: USER_WORKSPACE_DATA_SEED_IDS.PHIL,
      JANE: USER_WORKSPACE_DATA_SEED_IDS.JANE,
    },
    connectedAccountIds: CONNECTED_ACCOUNT_DATA_SEED_IDS,
    messageChannelIds: MESSAGE_CHANNEL_DATA_SEED_IDS,
    calendarChannelIds: CALENDAR_CHANNEL_DATA_SEED_IDS,
    messageFolderIds: MESSAGE_FOLDER_DATA_SEED_IDS,
  };
};

export const seedMetadataEntities = async (args: SeedMetadataEntitiesArgs) => {
  if (
    args.workspaceId !== SEED_APPLE_WORKSPACE_ID &&
    args.workspaceId !== SEED_YCOMBINATOR_WORKSPACE_ID
  ) {
    return;
  }

  await seedConnectedAccounts(args);
  await seedMessageChannels(args);
  await seedCalendarChannels(args);
  await seedMessageFolders(args);
  await seedRotationGroups(args);
};

const buildLinkedInChannelConfig = ({
  dailySendLimit,
  timezone,
}: {
  dailySendLimit: number;
  timezone: string;
}) => ({
  userAgent: null,
  secChUa: null,
  secChUaPlatform: null,
  encryptedExtraCookies: null,
  encryptedProxyUrl: null,
  proxyHostDisplay: null,
  initialProxyIp: null,
  initialProxyCountry: null,
  lastProxyIp: null,
  lastProxyCountry: null,
  lastProxyCheckedAt: null,
  proxyDriftWarning: null,
  conversationsQueryId: null,
  messagesQueryId: null,
  vanityUrlByMailboxUrn: {},
  dailySendLimit,
  hourlySendLimit: 8,
  dailyNewConversationLimit: 15,
  isWarmupEnabled: true,
  pollIntervalMinutes: 15,
  activeHoursEnabled: true,
  activeHoursStart: 8,
  activeHoursEnd: 20,
  timezone,
  nextPollAfter: null,
  lastSyncCursorMs: null,
});

const seedConnectedAccounts = async ({
  queryRunner,
  schemaName,
  workspaceId,
  encryptSecret,
}: SeedMetadataEntitiesArgs) => {
  const ids = getSeedIds(workspaceId);
  const communicationIds = getCommunicationSeedIds(workspaceId);
  const emailGroupDomains = getSeededEmailGroupDomains(workspaceId);
  const supportHandle = `support@${emailGroupDomains.verified}`;
  const contactHandle = `contact@${emailGroupDomains.pending}`;
  const seedPassword = encryptSecret('seed-mailbox-password');

  const connectedAccounts = [
    {
      id: ids.connectedAccountIds.TIM,
      handle: 'tim@apple.dev',
      provider: 'google',
      userWorkspaceId: ids.userWorkspaceIds.TIM,
      scope: 'USER',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.JONY,
      handle: 'jony.ive@apple.dev',
      provider: 'google',
      userWorkspaceId: ids.userWorkspaceIds.JONY,
      scope: 'USER',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.PHIL,
      handle: 'phil.schiler@apple.dev',
      provider: 'google',
      userWorkspaceId: ids.userWorkspaceIds.PHIL,
      scope: 'USER',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.JANE,
      handle: 'jane.austen@apple.dev',
      provider: 'google',
      userWorkspaceId: ids.userWorkspaceIds.JANE,
      scope: 'USER',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.JANE_DELETABLE,
      handle: 'jane-deletable@apple.dev',
      provider: 'google',
      userWorkspaceId: ids.userWorkspaceIds.JANE,
      scope: 'USER',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.JONY_SHARED,
      handle: 'jony-shared@apple.dev',
      provider: 'app',
      userWorkspaceId: ids.userWorkspaceIds.JONY,
      scope: 'WORKSPACE',
      archivedAt: null,
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.TIM_SHARED_ARCHIVED,
      handle: 'tim-shared-archived@apple.dev',
      provider: 'app',
      userWorkspaceId: ids.userWorkspaceIds.TIM,
      scope: 'WORKSPACE',
      archivedAt: new Date().toISOString(),
      workspaceId,
    },
    {
      id: ids.connectedAccountIds.SUPPORT_GROUP,
      handle: supportHandle,
      provider: 'email_group',
      userWorkspaceId: ids.userWorkspaceIds.TIM,
      scope: 'WORKSPACE',
      archivedAt: null,
      workspaceId,
      connectionParameters: {
        name: 'Apple Support',
        SMTP: {
          host: `smtp.${emailGroupDomains.verified}`,
          port: 587,
          username: supportHandle,
          password: seedPassword,
          connectionSecurity: EmailConnectionSecurity.STARTTLS,
        },
        IMAP: {
          host: `imap.${emailGroupDomains.verified}`,
          port: 993,
          username: supportHandle,
          password: seedPassword,
          connectionSecurity: EmailConnectionSecurity.SSL_TLS,
        },
      },
    },
    {
      id: ids.connectedAccountIds.CONTACT_GROUP,
      handle: contactHandle,
      provider: 'email_group',
      userWorkspaceId: ids.userWorkspaceIds.TIM,
      scope: 'WORKSPACE',
      archivedAt: null,
      workspaceId,
      connectionParameters: {
        name: 'Apple',
        SMTP: {
          host: `smtp.${emailGroupDomains.pending}`,
          port: 465,
          username: contactHandle,
          password: seedPassword,
          connectionSecurity: EmailConnectionSecurity.SSL_TLS,
        },
      },
    },
    // Placeholder tokens: the sync cron skips these accounts (paused or
    // auth-failed), so nothing ever calls LinkedIn with them
    {
      id: communicationIds.linkedInConnectedAccounts.TIM,
      handle: 'https://www.linkedin.com/in/seed-tim-apple',
      provider: 'linkedin',
      userWorkspaceId: ids.userWorkspaceIds.TIM,
      scope: 'WORKSPACE',
      archivedAt: null,
      workspaceId,
      accessToken: encryptSecret('seed-li-at'),
      refreshToken: encryptSecret('seed-jsessionid'),
      externalAccountId: 'urn:li:fsd_profile:seed-tim',
      oidcTokenClaims: buildLinkedInChannelConfig({
        dailySendLimit: 25,
        timezone: 'America/Los_Angeles',
      }),
    },
    {
      id: communicationIds.linkedInConnectedAccounts.JONY,
      handle: 'https://www.linkedin.com/in/seed-jony-ive',
      provider: 'linkedin',
      userWorkspaceId: ids.userWorkspaceIds.JONY,
      scope: 'WORKSPACE',
      archivedAt: null,
      workspaceId,
      accessToken: encryptSecret('seed-li-at'),
      refreshToken: encryptSecret('seed-jsessionid'),
      externalAccountId: 'urn:li:fsd_profile:seed-jony',
      oidcTokenClaims: buildLinkedInChannelConfig({
        dailySendLimit: 20,
        timezone: 'Europe/London',
      }),
      authFailedAt: new Date(Date.now() - DAY_IN_MS).toISOString(),
      authFailedReason: 'LinkedIn asked for a security check',
    },
  ];

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.connectedAccount`, [
      'id',
      'handle',
      'provider',
      'userWorkspaceId',
      'scope',
      'archivedAt',
      'workspaceId',
      'connectionParameters',
      'accessToken',
      'refreshToken',
      'externalAccountId',
      'oidcTokenClaims',
      'authFailedAt',
      'authFailedReason',
    ])
    .orIgnore()
    .values(connectedAccounts)
    .execute();
};

const seedMessageChannels = async ({
  queryRunner,
  schemaName,
  workspaceId,
}: SeedMetadataEntitiesArgs) => {
  const ids = getSeedIds(workspaceId);
  const communicationIds = getCommunicationSeedIds(workspaceId);
  const linkedInChannelDefaults = {
    visibility: MessageChannelVisibility.SHARE_EVERYTHING,
    type: MessageChannelType.APP,
    syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
    syncStatus: MessageChannelSyncStatus.ACTIVE,
    isContactAutoCreationEnabled: false,
    contactAutoCreationPolicy: 'NONE',
    messageFolderImportPolicy: 'ALL_FOLDERS',
    excludeNonProfessionalEmails: false,
    excludeGroupEmails: false,
    pendingGroupEmailsAction: 'NONE',
    participantHandleFieldUniversalIdentifier:
      STANDARD_OBJECTS.person.fields.linkedinLink.universalIdentifier,
    workspaceId,
  };

  const messageChannels = [
    {
      id: ids.messageChannelIds.TIM,
      handle: 'tim@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.JONY,
      handle: 'jony.ive@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.JONY,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.PHIL,
      handle: 'phil.schiler@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.PHIL,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.JANE,
      handle: 'jane.austen@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.JANE,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.SUPPORT,
      handle: 'support@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.SALES,
      handle: 'sales@apple.dev',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL,
      syncStage: MessageChannelSyncStage.MESSAGE_LIST_FETCH_PENDING,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.SUPPORT_GROUP,
      handle: 'emailgroup-support@demo.invalid',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL_GROUP,
      syncStage: MessageChannelSyncStage.PENDING_CONFIGURATION,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.SUPPORT_GROUP,
      workspaceId,
    },
    {
      id: ids.messageChannelIds.CONTACT_GROUP,
      handle: 'emailgroup-contact@demo.invalid',
      visibility: MessageChannelVisibility.SHARE_EVERYTHING,
      type: MessageChannelType.EMAIL_GROUP,
      syncStage: MessageChannelSyncStage.PENDING_CONFIGURATION,
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'SENT_AND_RECEIVED',
      messageFolderImportPolicy: 'ALL_FOLDERS',
      excludeNonProfessionalEmails: false,
      excludeGroupEmails: false,
      pendingGroupEmailsAction: 'NONE',
      isSyncEnabled: false,
      connectedAccountId: ids.connectedAccountIds.CONTACT_GROUP,
      workspaceId,
    },
    {
      ...linkedInChannelDefaults,
      id: communicationIds.linkedInMessageChannels.TIM,
      handle: 'https://www.linkedin.com/in/seed-tim-apple',
      displayName: 'Tim Apple',
      isSyncEnabled: false,
      connectedAccountId: communicationIds.linkedInConnectedAccounts.TIM,
    },
    {
      ...linkedInChannelDefaults,
      id: communicationIds.linkedInMessageChannels.JONY,
      handle: 'https://www.linkedin.com/in/seed-jony-ive',
      displayName: 'Jony Ive',
      isSyncEnabled: true,
      connectedAccountId: communicationIds.linkedInConnectedAccounts.JONY,
    },
  ];

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.messageChannel`, [
      'id',
      'handle',
      'visibility',
      'type',
      'syncStage',
      'isContactAutoCreationEnabled',
      'contactAutoCreationPolicy',
      'messageFolderImportPolicy',
      'excludeNonProfessionalEmails',
      'excludeGroupEmails',
      'pendingGroupEmailsAction',
      'isSyncEnabled',
      'connectedAccountId',
      'workspaceId',
      'displayName',
      'syncStatus',
      'participantHandleFieldUniversalIdentifier',
    ])
    .orIgnore()
    .values(messageChannels)
    .execute();
};

const seedCalendarChannels = async ({
  queryRunner,
  schemaName,
  workspaceId,
}: SeedMetadataEntitiesArgs) => {
  const ids = getSeedIds(workspaceId);

  const calendarChannels = [
    {
      id: ids.calendarChannelIds.TIM,
      handle: 'tim@apple.dev',
      visibility: CalendarChannelVisibility.METADATA,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
    {
      id: ids.calendarChannelIds.JONY,
      handle: 'jony@apple.dev',
      visibility: CalendarChannelVisibility.SHARE_EVERYTHING,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.JONY,
      workspaceId,
    },
    {
      id: ids.calendarChannelIds.PHIL,
      handle: 'phil@apple.dev',
      visibility: CalendarChannelVisibility.METADATA,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.PHIL,
      workspaceId,
    },
    {
      id: ids.calendarChannelIds.JANE,
      handle: 'jane.austen@apple.dev',
      visibility: CalendarChannelVisibility.SHARE_EVERYTHING,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.JANE,
      workspaceId,
    },
    {
      id: ids.calendarChannelIds.COMPANY_MAIN,
      handle: 'company-main@apple.dev',
      visibility: CalendarChannelVisibility.SHARE_EVERYTHING,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
    {
      id: ids.calendarChannelIds.TEAM_CALENDAR,
      handle: 'team-calendar@apple.dev',
      visibility: CalendarChannelVisibility.SHARE_EVERYTHING,
      syncStage: 'CALENDAR_EVENT_LIST_FETCH_PENDING',
      isContactAutoCreationEnabled: true,
      contactAutoCreationPolicy: 'NONE',
      isSyncEnabled: true,
      connectedAccountId: ids.connectedAccountIds.TIM,
      workspaceId,
    },
  ];

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.calendarChannel`, [
      'id',
      'handle',
      'visibility',
      'syncStage',
      'isContactAutoCreationEnabled',
      'contactAutoCreationPolicy',
      'isSyncEnabled',
      'connectedAccountId',
      'workspaceId',
    ])
    .orIgnore()
    .values(calendarChannels)
    .execute();
};

const seedMessageFolders = async ({
  queryRunner,
  schemaName,
  workspaceId,
}: SeedMetadataEntitiesArgs) => {
  const ids = getSeedIds(workspaceId);

  const messageFolders = [
    {
      id: ids.messageFolderIds.TIM_INBOX,
      name: 'INBOX',
      isSynced: true,
      isSentFolder: false,
      messageChannelId: ids.messageChannelIds.TIM,
      workspaceId,
      pendingSyncAction: MessageFolderPendingSyncAction.NONE,
    },
    {
      id: ids.messageFolderIds.JONY_INBOX,
      name: 'INBOX',
      isSynced: true,
      isSentFolder: false,
      messageChannelId: ids.messageChannelIds.JONY,
      workspaceId,
      pendingSyncAction: MessageFolderPendingSyncAction.NONE,
    },
    {
      id: ids.messageFolderIds.JANE_INBOX,
      name: 'INBOX',
      isSynced: true,
      isSentFolder: false,
      messageChannelId: ids.messageChannelIds.JANE,
      workspaceId,
      pendingSyncAction: MessageFolderPendingSyncAction.NONE,
    },
    {
      id: ids.messageFolderIds.JANE_SENT,
      name: 'Sent',
      isSynced: true,
      isSentFolder: true,
      messageChannelId: ids.messageChannelIds.JANE,
      workspaceId,
      pendingSyncAction: MessageFolderPendingSyncAction.NONE,
    },
  ];

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.messageFolder`, [
      'id',
      'name',
      'isSynced',
      'isSentFolder',
      'messageChannelId',
      'workspaceId',
      'pendingSyncAction',
    ])
    .orIgnore()
    .values(messageFolders)
    .execute();
};

const seedRotationGroups = async ({
  queryRunner,
  schemaName,
  workspaceId,
}: SeedMetadataEntitiesArgs) => {
  const ids = getSeedIds(workspaceId);
  const communicationIds = getCommunicationSeedIds(workspaceId);

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.communicationRotationGroup`, [
      'id',
      'workspaceId',
      'name',
      'description',
      'channelKind',
      'strategy',
      'stickyPerRecipient',
      'stickyScope',
      'espMatchingEnabled',
      'bounceRateQuarantineThreshold',
      'quarantineMinSampleSize',
      'failoverEnabled',
      'autoAddNewChannels',
      'isActive',
    ])
    .orIgnore()
    .values([
      {
        id: communicationIds.rotationGroups.EMAIL_OUTBOUND,
        workspaceId,
        name: 'Outbound inboxes',
        description: 'Shared and personal inboxes used for cold outreach',
        channelKind: CommunicationChannelKind.EMAIL,
        strategy: CommunicationRotationStrategy.ROUND_ROBIN,
        stickyPerRecipient: true,
        stickyScope: CommunicationRotationStickyScope.COMPANY_DOMAIN,
        espMatchingEnabled: true,
        bounceRateQuarantineThreshold: 5,
        quarantineMinSampleSize: 20,
        failoverEnabled: true,
        autoAddNewChannels: false,
        isActive: true,
      },
      {
        id: communicationIds.rotationGroups.LINKEDIN_SDR,
        workspaceId,
        name: 'SDR LinkedIn accounts',
        description: null,
        channelKind: CommunicationChannelKind.LINKEDIN,
        strategy: CommunicationRotationStrategy.LEAST_USED_TODAY,
        stickyPerRecipient: true,
        stickyScope: CommunicationRotationStickyScope.RECIPIENT,
        espMatchingEnabled: false,
        bounceRateQuarantineThreshold: null,
        quarantineMinSampleSize: 20,
        failoverEnabled: true,
        autoAddNewChannels: true,
        isActive: true,
      },
    ])
    .execute();

  const memberDefaults = {
    workspaceId,
    dailySendCapOverride: null,
    warmupEnabled: false,
    warmupStartCap: null,
    warmupIncrement: null,
    warmupIntervalDays: null,
    warmupStartedAt: null,
    isEnabled: true,
  };

  await queryRunner.manager
    .createQueryBuilder()
    .insert()
    .into(`${schemaName}.communicationRotationGroupMember`, [
      'id',
      'workspaceId',
      'rotationGroupId',
      'messageChannelId',
      'position',
      'dailySendCapOverride',
      'warmupEnabled',
      'warmupStartCap',
      'warmupIncrement',
      'warmupIntervalDays',
      'warmupStartedAt',
      'isEnabled',
    ])
    .orIgnore()
    .values([
      {
        ...memberDefaults,
        id: communicationIds.rotationGroupMembers.EMAIL_SUPPORT,
        rotationGroupId: communicationIds.rotationGroups.EMAIL_OUTBOUND,
        messageChannelId: ids.messageChannelIds.SUPPORT_GROUP,
        position: 0,
        dailySendCapOverride: 80,
      },
      {
        ...memberDefaults,
        id: communicationIds.rotationGroupMembers.EMAIL_CONTACT,
        rotationGroupId: communicationIds.rotationGroups.EMAIL_OUTBOUND,
        messageChannelId: ids.messageChannelIds.CONTACT_GROUP,
        position: 1,
        dailySendCapOverride: 40,
      },
      {
        ...memberDefaults,
        id: communicationIds.rotationGroupMembers.EMAIL_TIM,
        rotationGroupId: communicationIds.rotationGroups.EMAIL_OUTBOUND,
        messageChannelId: ids.messageChannelIds.TIM,
        position: 2,
        warmupEnabled: true,
        warmupStartCap: 10,
        warmupIncrement: 5,
        warmupIntervalDays: 2,
        warmupStartedAt: new Date(Date.now() - 3 * DAY_IN_MS).toISOString(),
      },
      {
        ...memberDefaults,
        id: communicationIds.rotationGroupMembers.LINKEDIN_TIM,
        rotationGroupId: communicationIds.rotationGroups.LINKEDIN_SDR,
        messageChannelId: communicationIds.linkedInMessageChannels.TIM,
        position: 0,
      },
      {
        ...memberDefaults,
        id: communicationIds.rotationGroupMembers.LINKEDIN_JONY,
        rotationGroupId: communicationIds.rotationGroups.LINKEDIN_SDR,
        messageChannelId: communicationIds.linkedInMessageChannels.JONY,
        position: 1,
      },
    ])
    .execute();
};
