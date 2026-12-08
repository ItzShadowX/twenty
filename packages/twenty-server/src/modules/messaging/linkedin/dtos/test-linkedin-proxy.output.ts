import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType('TestLinkedInProxyResult')
export class TestLinkedInProxyOutput {
  @Field(() => Boolean)
  ok: boolean;

  @Field(() => String, { nullable: true })
  ip: string | null;

  @Field(() => String, { nullable: true })
  country: string | null;

  @Field(() => String, { nullable: true })
  proxyHostDisplay: string | null;

  @Field(() => String, { nullable: true })
  errorMessage: string | null;
}
