import { Field, InputType, Int } from '@nestjs/graphql';

import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  LINKEDIN_MAX_DAILY_SEND_LIMIT,
  LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
  LINKEDIN_MIN_DAILY_SEND_LIMIT,
  LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';

@InputType('CreateLinkedInChannelInput')
export class CreateLinkedInChannelInput {
  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  liAt: string;

  @Field(() => String)
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  jsessionId: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  displayName?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  proxyUrl?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  userAgent?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_DAILY_SEND_LIMIT)
  @Max(LINKEDIN_MAX_DAILY_SEND_LIMIT)
  dailySendLimit?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(LINKEDIN_MIN_POLL_INTERVAL_MINUTES)
  @Max(LINKEDIN_MAX_POLL_INTERVAL_MINUTES)
  pollIntervalMinutes?: number;
}
