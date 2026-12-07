import { Command, CommandRunner } from 'nest-commander';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import {
  LINKEDIN_MESSAGES_FETCH_CRON_PATTERN,
  LinkedInMessagesFetchCronJob,
} from 'src/modules/messaging/linkedin/crons/jobs/linkedin-messages-fetch.cron.job';

@Command({
  name: 'cron:messaging:linkedin-messages-fetch',
  description: 'Starts a cron job to sync LinkedIn direct message channels',
})
export class LinkedInMessagesFetchCronCommand extends CommandRunner {
  constructor(
    @InjectMessageQueue(MessageQueue.cronQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {
    super();
  }

  async run(): Promise<void> {
    await this.messageQueueService.addCron<undefined>({
      jobName: LinkedInMessagesFetchCronJob.name,
      data: undefined,
      options: {
        repeat: { pattern: LINKEDIN_MESSAGES_FETCH_CRON_PATTERN },
      },
    });
  }
}
