import { Field, InputType, Int } from '@nestjs/graphql';

import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
} from 'twenty-shared/types';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { RotationGroupMemberInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/rotation-group-member.input';

@InputType()
export class UpdateCommunicationRotationGroupInput {
  @Field(() => UUIDScalarType)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @Field(() => CommunicationRotationStrategy, { nullable: true })
  @IsOptional()
  @IsEnum(CommunicationRotationStrategy)
  strategy?: CommunicationRotationStrategy;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  stickyPerRecipient?: boolean;

  @Field(() => CommunicationRotationStickyScope, { nullable: true })
  @IsOptional()
  @IsEnum(CommunicationRotationStickyScope)
  stickyScope?: CommunicationRotationStickyScope;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  espMatchingEnabled?: boolean;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  bounceRateQuarantineThreshold?: number | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  quarantineMinSampleSize?: number;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  failoverEnabled?: boolean;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  autoAddNewChannels?: boolean;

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
