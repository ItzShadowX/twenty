import { registerEnumType } from '@nestjs/graphql';

export enum LinkedInLoginSessionStatus {
  SIGNING_IN = 'SIGNING_IN',
  CAPTCHA_REQUIRED = 'CAPTCHA_REQUIRED',
  VERIFICATION_CODE_REQUIRED = 'VERIFICATION_CODE_REQUIRED',
  APP_APPROVAL_REQUIRED = 'APP_APPROVAL_REQUIRED',
  AUTHENTICATED = 'AUTHENTICATED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum LinkedInLoginVerificationMethod {
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  AUTHENTICATOR_APP = 'AUTHENTICATOR_APP',
  UNKNOWN = 'UNKNOWN',
}

registerEnumType(LinkedInLoginSessionStatus, {
  name: 'LinkedInLoginSessionStatus',
});

registerEnumType(LinkedInLoginVerificationMethod, {
  name: 'LinkedInLoginVerificationMethod',
});
