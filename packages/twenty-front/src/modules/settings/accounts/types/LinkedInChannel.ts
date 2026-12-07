export type LinkedInChannel = {
  id: string;
  connectedAccountId: string;
  handle: string;
  displayName: string | null;
  isSyncEnabled: boolean;
  isContactAutoCreationEnabled: boolean;
  syncStatus: string;
  syncedAt: string | null;
  authFailedAt: string | null;
  authFailedReason: string | null;
  dailySendCount: number;
  dailySendLimit: number;
  pollIntervalMinutes: number;
  proxyHostDisplay: string | null;
  hasProxy: boolean;
  userAgent: string | null;
  createdAt: string;
};
