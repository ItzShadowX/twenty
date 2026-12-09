import {
  type ConnectedAccountProvider,
  type MessageChannelContactAutoCreationPolicy,
  type MessageChannelSyncStage,
  type MessageChannelSyncStatus,
  type MessageChannelType,
  type MessageFolderImportPolicy,
} from 'twenty-shared/types';
import {
  type EmailConnectionSecurity,
  type MessageChannelVisibility,
} from '~/generated-metadata/graphql';

export type PublicProtocolConnectionParameters = {
  host: string;
  port: number;
  username?: string;
  connectionSecurity?: EmailConnectionSecurity;
};

export type PublicEmailConnectionParameters = {
  name?: string | null;
  IMAP?: PublicProtocolConnectionParameters;
  SMTP?: PublicProtocolConnectionParameters;
  CALDAV?: PublicProtocolConnectionParameters;
};

export type MessageChannel = {
  id: string;
  handle: string;
  displayName: string | null;
  visibility: MessageChannelVisibility;
  type: MessageChannelType;
  isContactAutoCreationEnabled: boolean;
  contactAutoCreationPolicy: MessageChannelContactAutoCreationPolicy;
  messageFolderImportPolicy: MessageFolderImportPolicy;
  excludeNonProfessionalEmails: boolean;
  excludeGroupEmails: boolean;
  isSyncEnabled: boolean;
  canStartConversation: boolean;
  syncStatus: MessageChannelSyncStatus;
  syncStage: MessageChannelSyncStage;
  syncStageStartedAt: string | null;
  importProgress: number | null;
  connectedAccountId: string;
  connectedAccount: {
    id: string;
    handle: string;
    provider?: ConnectedAccountProvider;
    authFailedAt?: string | null;
    allowWorkspaceRotation?: boolean;
    connectionParameters?: PublicEmailConnectionParameters | null;
  } | null;
  createdAt: string;
  updatedAt: string;
  __typename: 'MessageChannel';
};
