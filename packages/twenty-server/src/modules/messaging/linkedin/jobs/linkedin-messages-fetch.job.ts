import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { LinkedInMessageImportService } from 'src/modules/messaging/linkedin/services/linkedin-message-import.service';

export type LinkedInMessagesFetchJobData = {
  workspaceId: string;
  messageChannelId: string;
  force?: boolean;
};

@Processor({
  queueName: MessageQueue.messagingQueue,
  scope: Scope.REQUEST,
})
export class LinkedInMessagesFetchJob {
  constructor(
    private readonly linkedInMessageImportService: LinkedInMessageImportService,
  ) {}

  @Process(LinkedInMessagesFetchJob.name)
  async handle(data: LinkedInMessagesFetchJobData): Promise<void> {
    await this.linkedInMessageImportService.syncChannel({
      workspaceId: data.workspaceId,
      messageChannelId: data.messageChannelId,
      force: data.force,
    });
  }
}
