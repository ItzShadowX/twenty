import { Field, Int, ObjectType } from '@nestjs/graphql';

import {
  ConnectedAccountProvider,
  MessageChannelType,
} from 'twenty-shared/types';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('CommunicationRotationGroupMember')
export class CommunicationRotationGroupMemberDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => UUIDScalarType)
  messageChannelId: string;

  @Field(() => UUIDScalarType)
  connectedAccountId: string;

  @Field(() => String)
  handle: string;

  @Field(() => String, { nullable: true })
  displayName: string | null;

  @Field(() => String)
  provider: ConnectedAccountProvider;

  @Field(() => MessageChannelType)
  channelType: MessageChannelType;

  @Field(() => Int)
  position: number;

  @Field(() => Int, { nullable: true })
  dailySendCapOverride: number | null;

  @Field(() => Boolean)
  warmupEnabled: boolean;

  @Field(() => Int, { nullable: true })
  warmupStartCap: number | null;

  @Field(() => Int, { nullable: true })
  warmupIncrement: number | null;

  @Field(() => Int, { nullable: true })
  warmupIntervalDays: number | null;

  @Field(() => Boolean)
  isWarmingUp: boolean;

  @Field(() => Date, { nullable: true })
  quarantinedUntil: Date | null;

  @Field(() => String, { nullable: true })
  quarantineReason: string | null;

  @Field(() => Boolean)
  allowWorkspaceRotation: boolean;

  @Field(() => Boolean)
  isEnabled: boolean;

  @Field(() => Boolean)
  isHealthy: boolean;

  @Field(() => String, { nullable: true })
  healthReason: string | null;

  @Field(() => Int)
  sentToday: number;

  @Field(() => Int, { nullable: true })
  effectiveDailyCap: number | null;
}
