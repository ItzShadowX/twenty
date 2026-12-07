import { Field, InputType, Int } from '@nestjs/graphql';

import {
  IsBoolean,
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
  LINKEDIN_MAX_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_MAX_DAILY_SEND_LIMIT,
  LINKEDIN_MAX_HOURLY_SEND_LIMIT,
  LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
  LINKEDIN_MIN_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_MIN_DAILY_SEND_LIMIT,
  LINKEDIN_MIN_HOURLY_SEND_LIMIT,
  LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';

@InputType('UpdateLinkedInChannelInput')
export class UpdateLinkedInChannelInput {
  @Field(() => UUIDScalarType)
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  liAt?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  jsessionId?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  displayName?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  proxyUrl?: string;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  clearProxy?: boolean;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  userAgent?: string | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_DAILY_SEND_LIMIT)
  @Max(LINKEDIN_MAX_DAILY_SEND_LIMIT)
  dailySendLimit?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_HOURLY_SEND_LIMIT)
  @Max(LINKEDIN_MAX_HOURLY_SEND_LIMIT)
  hourlySendLimit?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_DAILY_NEW_CONVERSATION_LIMIT)
  @Max(LINKEDIN_MAX_DAILY_NEW_CONVERSATION_LIMIT)
  dailyNewConversationLimit?: number;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  isWarmupEnabled?: boolean;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_POLL_INTERVAL_MINUTES)
  @Max(LINKEDIN_MAX_POLL_INTERVAL_MINUTES)
  pollIntervalMinutes?: number;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  activeHoursEnabled?: boolean;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  activeHoursStart?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  activeHoursEnd?: number;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  isSyncEnabled?: boolean;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  isContactAutoCreationEnabled?: boolean;
}
