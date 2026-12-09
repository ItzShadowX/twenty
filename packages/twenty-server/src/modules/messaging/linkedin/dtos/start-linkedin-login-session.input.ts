import { Field, InputType, Int } from '@nestjs/graphql';

import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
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

@InputType()
export class StartLinkedInLoginSessionInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  emailOrPhone: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  password: string;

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

  @Field(() => Boolean, { nullable: true })
  @IsBoolean()
  @IsOptional()
  clearProxy?: boolean;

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
  @Min(LINKEDIN_MIN_HOURLY_SEND_LIMIT)
  @Max(LINKEDIN_MAX_HOURLY_SEND_LIMIT)
  @IsOptional()
  hourlySendLimit?: number;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(LINKEDIN_MIN_DAILY_NEW_CONVERSATION_LIMIT)
  @Max(LINKEDIN_MAX_DAILY_NEW_CONVERSATION_LIMIT)
  @IsOptional()
  dailyNewConversationLimit?: number;

  @Field(() => Boolean, { nullable: true })
  @IsBoolean()
  @IsOptional()
  isWarmupEnabled?: boolean;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(LINKEDIN_MIN_POLL_INTERVAL_MINUTES)
  @Max(LINKEDIN_MAX_POLL_INTERVAL_MINUTES)
  @IsOptional()
  pollIntervalMinutes?: number;

  @Field(() => Boolean, { nullable: true })
  @IsBoolean()
  @IsOptional()
  activeHoursEnabled?: boolean;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  activeHoursStart?: number;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(0)
  @Max(23)
  @IsOptional()
  activeHoursEnd?: number;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  timezone?: string;
}
