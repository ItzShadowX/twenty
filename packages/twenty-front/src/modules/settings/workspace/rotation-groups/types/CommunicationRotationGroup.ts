import {
  type CommunicationChannelKind,
  type CommunicationRotationStickyScope,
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
  warmupEnabled: boolean;
  warmupStartCap: number | null;
  warmupIncrement: number | null;
  warmupIntervalDays: number | null;
  isWarmingUp: boolean;
  quarantinedUntil: string | null;
  quarantineReason: string | null;
  allowWorkspaceRotation: boolean;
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
  stickyScope: CommunicationRotationStickyScope;
  espMatchingEnabled: boolean;
  bounceRateQuarantineThreshold: number | null;
  quarantineMinSampleSize: number;
  failoverEnabled: boolean;
  autoAddNewChannels: boolean;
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
  warmupEnabled?: boolean;
  warmupStartCap?: number | null;
  warmupIncrement?: number | null;
  warmupIntervalDays?: number | null;
  isEnabled?: boolean;
};

export type CreateCommunicationRotationGroupInput = {
  name: string;
  description?: string | null;
  channelKind: CommunicationChannelKind;
  strategy?: CommunicationRotationStrategy;
  stickyPerRecipient?: boolean;
  stickyScope?: CommunicationRotationStickyScope;
  espMatchingEnabled?: boolean;
  bounceRateQuarantineThreshold?: number | null;
  quarantineMinSampleSize?: number;
  failoverEnabled?: boolean;
  autoAddNewChannels?: boolean;
  isActive?: boolean;
  members?: RotationGroupMemberInput[];
};

export type UpdateCommunicationRotationGroupInput = {
  id: string;
  name?: string;
  description?: string | null;
  strategy?: CommunicationRotationStrategy;
  stickyPerRecipient?: boolean;
  stickyScope?: CommunicationRotationStickyScope;
  espMatchingEnabled?: boolean;
  bounceRateQuarantineThreshold?: number | null;
  quarantineMinSampleSize?: number;
  failoverEnabled?: boolean;
  autoAddNewChannels?: boolean;
  isActive?: boolean;
  members?: RotationGroupMemberInput[];
};

export type CommunicationRotationSimulatedPick = {
  pickNumber: number;
  messageChannelId: string;
  handle: string;
  displayName: string | null;
  provider: ConnectedAccountProvider;
  sentToday: number;
  effectiveDailyCap: number | null;
};

export type CommunicationRotationSkippedMember = {
  messageChannelId: string;
  handle: string;
  reason: string;
  retryAt: string | null;
};

export type CommunicationRotationSimulation = {
  matchedEspProvider: string | null;
  nextPicks: CommunicationRotationSimulatedPick[];
  skippedMembers: CommunicationRotationSkippedMember[];
};

export type CommunicationRotationGroupMemberStats = {
  messageChannelId: string;
  handle: string;
  displayName: string | null;
  sentCount: number;
  openedCount: number;
  clickedCount: number;
  repliedCount: number;
  bouncedCount: number;
  acceptedCount: number;
  openRate: number;
  replyRate: number;
  bounceRate: number;
};

export type CommunicationRotationGroupUsage = {
  id: string;
  kind: string;
  name: string;
  status: string;
  stepCount: number;
};
