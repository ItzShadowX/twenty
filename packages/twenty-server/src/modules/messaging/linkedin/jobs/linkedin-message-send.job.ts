import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';

export type LinkedInMessageSendJobData = {
  workspaceId: string;
  messageChannelId: string;
  connectedAccountId?: string;
  originToken?: string;
  kind: 'reply' | 'start';
  text: string;
  persistedMessageId: string;
  persistedMessageThreadId: string;
  conversationUrn?: string;
  recipientProfileUrn?: string;
  recipientHandle?: string;
  personId?: string;
  rescheduleCount?: number;
};

@Processor({
  queueName: MessageQueue.messagingQueue,
  scope: Scope.REQUEST,
})
export class LinkedInMessageSendJob {
  constructor(
    private readonly linkedInMessageSendService: LinkedInMessageSendService,
  ) {}

  @Process(LinkedInMessageSendJob.name)
  async handle(data: LinkedInMessageSendJobData): Promise<void> {
    await this.linkedInMessageSendService.executeQueuedSend(data);
  }
}
