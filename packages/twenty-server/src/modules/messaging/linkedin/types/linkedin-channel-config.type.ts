import { type EncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/encrypted-string.type';

export type LinkedInChannelConfig = {
  userAgent?: string | null;
  encryptedProxyUrl?: EncryptedString | null;
  proxyHostDisplay?: string | null;
  dailySendLimit: number;
  hourlySendLimit: number;
  dailyNewConversationLimit: number;
  isWarmupEnabled: boolean;
  pollIntervalMinutes: number;
  activeHoursEnabled: boolean;
  activeHoursStart: number;
  activeHoursEnd: number;
  timezone: string;
  nextPollAfter?: string | null;
  lastSyncCursorMs?: number | null;
};

export type LinkedInCredentials = {
  liAt: string;
  jsessionId: string;
};

export type LinkedInClientOptions = {
  userAgent?: string | null;
  proxyUrl?: string | null;
};

export type LinkedInProfile = {
  memberUrn: string;
  publicIdentifier: string;
  fullName: string;
  profileUrl: string;
};

export type LinkedInParticipantInfo = {
  urn: string;
  name: string;
  profileUrl: string;
};

export type LinkedInConversationSummary = {
  conversationUrn: string;
  lastActivityAtMs: number;
  participants: LinkedInParticipantInfo[];
  embeddedMessages?: LinkedInVoyagerMessage[];
};

export type LinkedInVoyagerMessage = {
  externalId: string;
  conversationUrn: string;
  sender: LinkedInParticipantInfo;
  recipients: LinkedInParticipantInfo[];
  text: string;
  createdAtMs: number;
};
