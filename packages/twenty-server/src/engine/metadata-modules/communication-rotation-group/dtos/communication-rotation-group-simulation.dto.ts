import { Field, Int, ObjectType } from '@nestjs/graphql';

import { ConnectedAccountProvider } from 'twenty-shared/types';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('CommunicationRotationSimulatedPick')
export class CommunicationRotationSimulatedPickDTO {
  @Field(() => Int)
  pickNumber: number;

  @Field(() => UUIDScalarType)
  messageChannelId: string;

  @Field(() => String)
  handle: string;

  @Field(() => String, { nullable: true })
  displayName: string | null;

  @Field(() => String)
  provider: ConnectedAccountProvider;

  @Field(() => Int)
  sentToday: number;

  @Field(() => Int, { nullable: true })
  effectiveDailyCap: number | null;
}

@ObjectType('CommunicationRotationSkippedMember')
export class CommunicationRotationSkippedMemberDTO {
  @Field(() => UUIDScalarType)
  messageChannelId: string;

  @Field(() => String)
  handle: string;

  @Field(() => String)
  reason: string;

  @Field(() => Date, { nullable: true })
  retryAt: Date | null;
}

@ObjectType('CommunicationRotationSimulation')
export class CommunicationRotationSimulationDTO {
  @Field(() => String, { nullable: true })
  matchedEspProvider: string | null;

  @Field(() => [CommunicationRotationSimulatedPickDTO])
  nextPicks: CommunicationRotationSimulatedPickDTO[];

  @Field(() => [CommunicationRotationSkippedMemberDTO])
  skippedMembers: CommunicationRotationSkippedMemberDTO[];
}
