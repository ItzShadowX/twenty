import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

export type LinkedInLoginSessionStatus =
  | 'SIGNING_IN'
  | 'CAPTCHA_REQUIRED'
  | 'VERIFICATION_CODE_REQUIRED'
  | 'APP_APPROVAL_REQUIRED'
  | 'AUTHENTICATED'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLED';

export type LinkedInLoginVerificationMethod =
  | 'EMAIL'
  | 'SMS'
  | 'AUTHENTICATOR_APP'
  | 'UNKNOWN';

export type TestLinkedInProxyResult = {
  ok: boolean;
  ip: string | null;
  country: string | null;
  proxyHostDisplay: string | null;
  errorMessage: string | null;
};

export type LinkedInLoginCaptcha = {
  image: string;
  left: number;
  top: number;
  width: number;
  height: number;
};

export type LinkedInLoginSession = {
  sessionId: string;
  status: LinkedInLoginSessionStatus;
  verificationMethod: LinkedInLoginVerificationMethod | null;
  challengeMessage: string | null;
  captcha: LinkedInLoginCaptcha | null;
  expiresAt: string;
  errorMessage: string | null;
  channel: LinkedInChannel | null;
};
