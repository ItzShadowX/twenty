import { Field, Int, ObjectType } from '@nestjs/graphql';

import { LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { LinkedInLoginSessionStatus } from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

@ObjectType('LinkedInLoginSession')
export class LinkedInLoginSessionDTO {
  @Field(() => String)
  sessionId: string;

  @Field(() => LinkedInLoginSessionStatus)
  status: LinkedInLoginSessionStatus;

  @Field(() => String)
  currentUrl: string;

  @Field(() => String, { nullable: true })
  screenshotBase64: string | null;

  @Field(() => Int)
  frameSeq: number;

  @Field(() => Int)
  viewportWidth: number;

  @Field(() => Int)
  viewportHeight: number;

  @Field(() => String)
  expiresAt: string;

  @Field(() => String, { nullable: true })
  errorMessage: string | null;

  @Field(() => LinkedInChannelDTO, { nullable: true })
  channel: LinkedInChannelDTO | null;
}
