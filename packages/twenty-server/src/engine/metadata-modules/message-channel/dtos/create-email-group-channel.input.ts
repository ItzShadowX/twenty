import { Field, InputType } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { EmailAccountConnectionParametersInput } from 'src/engine/core-modules/imap-smtp-caldav-connection/dtos/imap-smtp-caldav-connection.input';

@InputType('CreateEmailGroupChannelInput')
export class CreateEmailGroupChannelInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  handle: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  displayName?: string;

  @Field(() => EmailAccountConnectionParametersInput)
  @ValidateNested()
  @Type(() => EmailAccountConnectionParametersInput)
  connectionParameters: EmailAccountConnectionParametersInput;
}
