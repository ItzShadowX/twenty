import { Field, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('SendLinkedInConnectionRequestOutput')
export class SendLinkedInConnectionRequestOutput {
  @Field(() => String)
  status: 'SENT' | 'QUEUED';

  @Field(() => String)
  recipientName: string;

  @Field(() => String)
  recipientLinkedInUrl: string;

  @Field(() => Int)
  scheduledDelaySeconds: number;
}
