import { Field, Float, ObjectType } from '@nestjs/graphql';

@ObjectType('LinkedInLoginCaptcha')
export class LinkedInLoginCaptchaDTO {
  @Field(() => String)
  image: string;

  @Field(() => Float)
  left: number;

  @Field(() => Float)
  top: number;

  @Field(() => Float)
  width: number;

  @Field(() => Float)
  height: number;
}
