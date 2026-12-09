import {
  type CommunicationChannelKind,
  type CommunicationRotationStrategy,
  type ConnectedAccountProvider,
  type MessageChannelType,
} from 'twenty-shared/types';

export type CommunicationRotationGroupMember = {
  id: string;
  messageChannelId: string;
  connectedAccountId: string;
  handle: string;
  displayName: string | null;
  provider: ConnectedAccountProvider;
  channelType: MessageChannelType;
  position: number;
  dailySendCapOverride: number | null;
  isEnabled: boolean;
  isHealthy: boolean;
  healthReason: string | null;
  sentToday: number;
  effectiveDailyCap: number | null;
};

export type CommunicationRotationGroup = {
  id: string;
  name: string;
  description: string | null;
  channelKind: CommunicationChannelKind;
  strategy: CommunicationRotationStrategy;
  stickyPerRecipient: boolean;
  failoverEnabled: boolean;
  isActive: boolean;
  members: CommunicationRotationGroupMember[];
  activeMemberCount: number;
  totalMemberCount: number;
  createdAt: string;
  updatedAt: string;
};

export type RotationGroupMemberInput = {
  messageChannelId: string;
  position?: number;
  dailySendCapOverride?: number | null;
  isEnabled?: boolean;
};

export type CreateCommunicationRotationGroupInput = {
  name: string;
  description?: string | null;
  channelKind: CommunicationChannelKind;
  strategy?: CommunicationRotationStrategy;
  stickyPerRecipient?: boolean;
  failoverEnabled?: boolean;
  isActive?: boolean;
  members?: RotationGroupMemberInput[];
};

export type UpdateCommunicationRotationGroupInput = {
  id: string;
  name?: string;
  description?: string | null;
  strategy?: CommunicationRotationStrategy;
  stickyPerRecipient?: boolean;
  failoverEnabled?: boolean;
  isActive?: boolean;
  members?: RotationGroupMemberInput[];
};
