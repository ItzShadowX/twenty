import { Field, InputType } from '@nestjs/graphql';

import { IsString, Matches, MaxLength } from 'class-validator';

@InputType()
export class SubmitLinkedInLoginVerificationCodeInput {
  @Field(() => String)
  @IsString()
  @MaxLength(64)
  sessionId: string;

  @Field(() => String)
  @IsString()
  @Matches(/^[0-9A-Za-z]{4,12}$/)
  code: string;
}
