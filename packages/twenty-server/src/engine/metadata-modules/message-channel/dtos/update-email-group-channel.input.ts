import { Field, InputType } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { EmailAccountConnectionParametersInput } from 'src/engine/core-modules/imap-smtp-caldav-connection/dtos/imap-smtp-caldav-connection.input';

@InputType('UpdateEmailGroupChannelInput')
export class UpdateEmailGroupChannelInput {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  displayName?: string | null;

  @Field(() => EmailAccountConnectionParametersInput, { nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => EmailAccountConnectionParametersInput)
  connectionParameters?: EmailAccountConnectionParametersInput;
}
