import { Field, InputType } from '@nestjs/graphql';

import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { LINKEDIN_CONNECTION_NOTE_MAX_LENGTH } from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';

@InputType()
export class SendLinkedInConnectionRequestInput {
  @Field(() => UUIDScalarType)
  @IsUUID()
  messageChannelId: string;

  @Field(() => UUIDScalarType, { nullable: true })
  @IsOptional()
  @IsUUID()
  personId?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  linkedInUrl?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LINKEDIN_CONNECTION_NOTE_MAX_LENGTH)
  note?: string;
}
