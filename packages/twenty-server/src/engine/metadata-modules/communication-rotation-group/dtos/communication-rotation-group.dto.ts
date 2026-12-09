import { Field, Int, ObjectType } from '@nestjs/graphql';

import {
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
} from 'twenty-shared/types';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { CommunicationRotationGroupMemberDTO } from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group-member.dto';

@ObjectType('CommunicationRotationGroup')
export class CommunicationRotationGroupDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => String)
  name: string;

  @Field(() => String, { nullable: true })
  description: string | null;

  @Field(() => CommunicationChannelKind)
  channelKind: CommunicationChannelKind;

  @Field(() => CommunicationRotationStrategy)
  strategy: CommunicationRotationStrategy;

  @Field(() => Boolean)
  stickyPerRecipient: boolean;

  @Field(() => CommunicationRotationStickyScope)
  stickyScope: CommunicationRotationStickyScope;

  @Field(() => Boolean)
  espMatchingEnabled: boolean;

  @Field(() => Int, { nullable: true })
  bounceRateQuarantineThreshold: number | null;

  @Field(() => Int)
  quarantineMinSampleSize: number;

  @Field(() => Boolean)
  failoverEnabled: boolean;

  @Field(() => Boolean)
  autoAddNewChannels: boolean;

  @Field(() => Boolean)
  isActive: boolean;

  @Field(() => [CommunicationRotationGroupMemberDTO])
  members: CommunicationRotationGroupMemberDTO[];

  @Field(() => Int)
  activeMemberCount: number;

  @Field(() => Int)
  totalMemberCount: number;

  @Field(() => Date)
  createdAt: Date;

  @Field(() => Date)
  updatedAt: Date;
}
