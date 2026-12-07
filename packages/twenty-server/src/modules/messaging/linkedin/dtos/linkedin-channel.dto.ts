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
  pollIntervalMinutes: number;

  @Field(() => String, { nullable: true })
  proxyHostDisplay: string | null;

  @Field(() => Boolean)
  hasProxy: boolean;

  @Field(() => String, { nullable: true })
  userAgent: string | null;

  @Field(() => String)
  createdAt: string;
}
