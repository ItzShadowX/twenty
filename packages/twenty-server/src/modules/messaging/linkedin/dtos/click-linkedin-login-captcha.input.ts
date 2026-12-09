import { Field, Float, InputType } from '@nestjs/graphql';

import { IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';

import {
  LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
  LINKEDIN_LOGIN_VIEWPORT_WIDTH,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';

@InputType()
export class ClickLinkedInLoginCaptchaInput {
  @Field(() => String)
  @IsString()
  @MaxLength(64)
  sessionId: string;

  @Field(() => Float)
  @IsNumber()
  @Min(0)
  @Max(LINKEDIN_LOGIN_VIEWPORT_WIDTH)
  x: number;

  @Field(() => Float)
  @IsNumber()
  @Min(0)
  @Max(LINKEDIN_LOGIN_VIEWPORT_HEIGHT)
  y: number;
}
