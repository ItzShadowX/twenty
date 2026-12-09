import { Field, ObjectType } from '@nestjs/graphql';

import { LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { LinkedInLoginCaptchaDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-captcha.dto';
import {
  LinkedInLoginSessionStatus,
  LinkedInLoginVerificationMethod,
} from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

@ObjectType('LinkedInLoginSession')
export class LinkedInLoginSessionDTO {
  @Field(() => String)
  sessionId: string;

  @Field(() => LinkedInLoginSessionStatus)
  status: LinkedInLoginSessionStatus;

  @Field(() => LinkedInLoginVerificationMethod, { nullable: true })
  verificationMethod: LinkedInLoginVerificationMethod | null;

  @Field(() => String, { nullable: true })
  challengeMessage: string | null;

  @Field(() => LinkedInLoginCaptchaDTO, { nullable: true })
  captcha: LinkedInLoginCaptchaDTO | null;

  @Field(() => String)
  expiresAt: string;

  @Field(() => String, { nullable: true })
  errorMessage: string | null;

  @Field(() => LinkedInChannelDTO, { nullable: true })
  channel: LinkedInChannelDTO | null;
}
