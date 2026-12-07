import { type EncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/encrypted-string.type';

export type LinkedInChannelConfig = {
  userAgent?: string | null;
  secChUa?: string | null;
  secChUaPlatform?: string | null;
  encryptedExtraCookies?: EncryptedString | null;
  encryptedProxyUrl?: EncryptedString | null;
  proxyHostDisplay?: string | null;
  initialProxyIp?: string | null;
  initialProxyCountry?: string | null;
  lastProxyIp?: string | null;
  lastProxyCountry?: string | null;
  lastProxyCheckedAt?: string | null;
  proxyDriftWarning?: string | null;
  conversationsQueryId?: string | null;
  messagesQueryId?: string | null;
  vanityUrlByMailboxUrn?: Record<string, string>;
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
  extraCookies?: Record<string, string>;
};

export type LinkedInClientOptions = {
  userAgent?: string | null;
  secChUa?: string | null;
  secChUaPlatform?: string | null;
  proxyUrl?: string | null;
  conversationsQueryId?: string | null;
  messagesQueryId?: string | null;
  originToken?: string | null;
};

export type LinkedInProxyIpInfo = {
  ip: string;
  country: string | null;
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

export type LinkedInMessageAttachment = {
  filename: string;
  path: string;
};

export type LinkedInVoyagerMessage = {
  externalId: string;
  conversationUrn: string;
  sender: LinkedInParticipantInfo;
  recipients: LinkedInParticipantInfo[];
  text: string;
  createdAtMs: number;
  hasSyntheticTimestamp?: boolean;
  attachments?: LinkedInMessageAttachment[];
};
