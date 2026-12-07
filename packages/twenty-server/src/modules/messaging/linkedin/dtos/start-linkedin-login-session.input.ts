import { Field, InputType, Int } from '@nestjs/graphql';

import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import {
  LINKEDIN_MAX_DAILY_SEND_LIMIT,
  LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
  LINKEDIN_MIN_DAILY_SEND_LIMIT,
  LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';

@InputType()
export class StartLinkedInLoginSessionInput {
  @Field(() => UUIDScalarType, { nullable: true })
  @IsUUID()
  @IsOptional()
  existingChannelId?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(255)
  @IsOptional()
  displayName?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(2048)
  @IsOptional()
  proxyUrl?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(512)
  @IsOptional()
  userAgent?: string;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(LINKEDIN_MIN_DAILY_SEND_LIMIT)
  @Max(LINKEDIN_MAX_DAILY_SEND_LIMIT)
  @IsOptional()
  dailySendLimit?: number;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(LINKEDIN_MIN_POLL_INTERVAL_MINUTES)
  @Max(LINKEDIN_MAX_POLL_INTERVAL_MINUTES)
  @IsOptional()
  pollIntervalMinutes?: number;
}
