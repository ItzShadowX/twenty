import { registerEnumType } from '@nestjs/graphql';

export enum LinkedInLoginSessionStatus {
  LAUNCHING = 'LAUNCHING',
  ACTIVE = 'ACTIVE',
  VERIFYING = 'VERIFYING',
  AUTHENTICATED = 'AUTHENTICATED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum LinkedInLoginInputType {
  CLICK = 'CLICK',
  WHEEL = 'WHEEL',
  TYPE = 'TYPE',
  KEY_PRESS = 'KEY_PRESS',
  RELOAD = 'RELOAD',
  GO_BACK = 'GO_BACK',
}

registerEnumType(LinkedInLoginSessionStatus, {
  name: 'LinkedInLoginSessionStatus',
});

registerEnumType(LinkedInLoginInputType, {
  name: 'LinkedInLoginInputType',
});
