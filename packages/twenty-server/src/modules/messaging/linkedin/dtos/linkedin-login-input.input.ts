import { Field, Float, InputType } from '@nestjs/graphql';

import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { LinkedInLoginInputType } from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

@InputType()
export class LinkedInLoginInput {
  @Field(() => String)
  @IsString()
  sessionId: string;

  @Field(() => LinkedInLoginInputType)
  @IsEnum(LinkedInLoginInputType)
  type: LinkedInLoginInputType;

  @Field(() => Float, { nullable: true })
  @IsNumber()
  @IsOptional()
  x?: number;

  @Field(() => Float, { nullable: true })
  @IsNumber()
  @IsOptional()
  y?: number;

  @Field(() => Float, { nullable: true })
  @IsNumber()
  @IsOptional()
  deltaX?: number;

  @Field(() => Float, { nullable: true })
  @IsNumber()
  @IsOptional()
  deltaY?: number;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(2000)
  @IsOptional()
  text?: string;

  @Field(() => String, { nullable: true })
  @IsString()
  @MaxLength(64)
  @IsOptional()
  key?: string;
}
