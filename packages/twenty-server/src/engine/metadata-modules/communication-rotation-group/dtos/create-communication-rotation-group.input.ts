import { Field, InputType } from '@nestjs/graphql';

import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  CommunicationChannelKind,
  CommunicationRotationStrategy,
} from 'twenty-shared/types';

import { RotationGroupMemberInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/rotation-group-member.input';

@InputType()
export class CreateCommunicationRotationGroupInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @Field(() => CommunicationChannelKind)
  @IsEnum(CommunicationChannelKind)
  channelKind: CommunicationChannelKind;

  @Field(() => CommunicationRotationStrategy, { nullable: true })
  @IsOptional()
  @IsEnum(CommunicationRotationStrategy)
  strategy?: CommunicationRotationStrategy;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  stickyPerRecipient?: boolean;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  failoverEnabled?: boolean;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @Field(() => [RotationGroupMemberInput], { nullable: true })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RotationGroupMemberInput)
  members?: RotationGroupMemberInput[];
}
