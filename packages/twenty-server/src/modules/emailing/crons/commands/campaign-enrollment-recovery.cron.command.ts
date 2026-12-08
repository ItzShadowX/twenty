import { Command, CommandRunner } from 'nest-commander';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { CAMPAIGN_ENROLLMENT_RECOVERY_CRON_PATTERN } from 'src/modules/emailing/constants/campaign-enrollment-recovery-cron-pattern.constant';
import { CampaignEnrollmentRecoveryCronJob } from 'src/modules/emailing/crons/jobs/campaign-enrollment-recovery.cron.job';

@Command({
  name: 'cron:emailing:campaign-enrollment-recovery',
  description:
    'Starts a cron job to requeue campaign enrollments that nothing will wake',
})
export class CampaignEnrollmentRecoveryCronCommand extends CommandRunner {
  constructor(
    @InjectMessageQueue(MessageQueue.cronQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {
    super();
  }

  async run(): Promise<void> {
    await this.messageQueueService.addCron<undefined>({
      jobName: CampaignEnrollmentRecoveryCronJob.name,
      data: undefined,
      options: {
        repeat: { pattern: CAMPAIGN_ENROLLMENT_RECOVERY_CRON_PATTERN },
      },
    });
  }
}
