import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignSequenceLifecycleService } from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { type MaterializeCampaignEnrollmentsJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Processor({
  queueName: MessageQueue.campaignQueue,
  scope: Scope.REQUEST,
})
export class MaterializeCampaignEnrollmentsJob {
  constructor(
    private readonly campaignSequenceLifecycleService: CampaignSequenceLifecycleService,
  ) {}

  @Process(MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB)
  async handle(data: MaterializeCampaignEnrollmentsJobData): Promise<void> {
    await this.campaignSequenceLifecycleService.materializeEnrollments(data);
  }
}
