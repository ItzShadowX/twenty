import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';

export type LinkedInConnectionRequestJobData = {
  workspaceId: string;
  messageChannelId: string;
  connectedAccountId?: string;
  recipientProfileUrn: string;
  recipientLinkedInUrl: string;
  note?: string;
  rescheduleCount?: number;
};

@Processor({
  queueName: MessageQueue.messagingQueue,
  scope: Scope.REQUEST,
})
export class LinkedInConnectionRequestJob {
  constructor(
    private readonly linkedInConnectionService: LinkedInConnectionService,
  ) {}

  @Process(LinkedInConnectionRequestJob.name)
  async handle(data: LinkedInConnectionRequestJobData): Promise<void> {
    await this.linkedInConnectionService.executeQueuedConnectionRequest(data);
  }
}
