import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

export type LinkedInLoginSessionStatus =
  | 'LAUNCHING'
  | 'ACTIVE'
  | 'VERIFYING'
  | 'AUTHENTICATED'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLED';

export type LinkedInLoginInputType =
  | 'CLICK'
  | 'MOUSE_DOWN'
  | 'MOUSE_MOVE'
  | 'MOUSE_UP'
  | 'WHEEL'
  | 'TYPE'
  | 'KEY_PRESS'
  | 'RELOAD'
  | 'GO_BACK';

export type TestLinkedInProxyResult = {
  ok: boolean;
  ip: string | null;
  country: string | null;
  proxyHostDisplay: string | null;
  errorMessage: string | null;
};

export type LinkedInLoginSession = {
  sessionId: string;
  status: LinkedInLoginSessionStatus;
  currentUrl: string;
  screenshotBase64: string | null;
  frameSeq: number;
  viewportWidth: number;
  viewportHeight: number;
  expiresAt: string;
  errorMessage: string | null;
  channel: LinkedInChannel | null;
};
