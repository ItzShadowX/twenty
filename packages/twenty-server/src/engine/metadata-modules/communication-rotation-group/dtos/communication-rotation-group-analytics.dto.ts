import { Field, Float, Int, ObjectType } from '@nestjs/graphql';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('CommunicationRotationGroupMemberStats')
export class CommunicationRotationGroupMemberStatsDTO {
  @Field(() => UUIDScalarType)
  messageChannelId: string;

  @Field(() => String)
  handle: string;

  @Field(() => String, { nullable: true })
  displayName: string | null;

  @Field(() => Int)
  sentCount: number;

  @Field(() => Int)
  openedCount: number;

  @Field(() => Int)
  clickedCount: number;

  @Field(() => Int)
  repliedCount: number;

  @Field(() => Int)
  bouncedCount: number;

  @Field(() => Int)
  acceptedCount: number;

  @Field(() => Float)
  openRate: number;

  @Field(() => Float)
  replyRate: number;

  @Field(() => Float)
  bounceRate: number;
}

@ObjectType('CommunicationRotationGroupUsage')
export class CommunicationRotationGroupUsageDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => String)
  kind: string;

  @Field(() => String)
  name: string;

  @Field(() => String)
  status: string;

  @Field(() => Int)
  stepCount: number;
}
