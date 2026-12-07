import { Field, Int, ObjectType } from '@nestjs/graphql';

import { MessageChannelSyncStatus } from 'twenty-shared/types';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('LinkedInChannel')
export class LinkedInChannelDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => UUIDScalarType)
  connectedAccountId: string;

  @Field(() => String)
  handle: string;

  @Field(() => String, { nullable: true })
  displayName: string | null;

  @Field(() => Boolean)
  isSyncEnabled: boolean;

  @Field(() => Boolean)
  isContactAutoCreationEnabled: boolean;

  @Field(() => MessageChannelSyncStatus)
  syncStatus: MessageChannelSyncStatus;

  @Field(() => String, { nullable: true })
  syncedAt: string | null;

  @Field(() => String, { nullable: true })
  authFailedAt: string | null;

  @Field(() => String, { nullable: true })
  authFailedReason: string | null;

  @Field(() => Int)
  dailySendCount: number;

  @Field(() => Int)
  dailySendLimit: number;

  @Field(() => Int)
  effectiveDailySendLimit: number;

  @Field(() => Int)
  hourlySendCount: number;

  @Field(() => Int)
  hourlySendLimit: number;

  @Field(() => Int)
  dailyNewConversationCount: number;

  @Field(() => Int)
  dailyNewConversationLimit: number;

  @Field(() => Int)
  effectiveDailyNewConversationLimit: number;

  @Field(() => Boolean)
  isWarmupEnabled: boolean;

  @Field(() => String)
  warmupStage: string;

  @Field(() => Int)
  warmupDayNumber: number;

  @Field(() => Int)
  queuedSendCount: number;

  @Field(() => Int)
  dailyConnectionCount: number;

  @Field(() => Int)
  effectiveDailyConnectionLimit: number;

  @Field(() => Int)
  weeklyConnectionCount: number;

  @Field(() => Int)
  weeklyConnectionLimit: number;

  @Field(() => Int)
  queuedConnectionCount: number;

  @Field(() => Int)
  pollIntervalMinutes: number;

  @Field(() => String, { nullable: true })
  nextPollAfter: string | null;

  @Field(() => String, { nullable: true })
  throttleRetryAfter: string | null;

  @Field(() => Int)
  throttleFailureCount: number;

  @Field(() => Boolean)
  activeHoursEnabled: boolean;

  @Field(() => Int)
  activeHoursStart: number;

  @Field(() => Int)
  activeHoursEnd: number;

  @Field(() => String)
  timezone: string;

  @Field(() => String, { nullable: true })
  proxyHostDisplay: string | null;

  @Field(() => Boolean)
  hasProxy: boolean;

  @Field(() => String, { nullable: true })
  lastProxyIp: string | null;

  @Field(() => String, { nullable: true })
  lastProxyCountry: string | null;

  @Field(() => String, { nullable: true })
  proxyDriftWarning: string | null;

  @Field(() => Boolean)
  hasCompanionCookies: boolean;

  @Field(() => String, { nullable: true })
  userAgent: string | null;

  @Field(() => String)
  createdAt: string;
}
