import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { ADVANCE_CAMPAIGN_ENROLLMENT_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignSequenceExecutionService } from 'src/modules/emailing/sequence/services/campaign-sequence-execution.service';
import { type AdvanceCampaignEnrollmentJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Processor({
  queueName: MessageQueue.campaignStepQueue,
  scope: Scope.REQUEST,
})
export class AdvanceCampaignEnrollmentJob {
  constructor(
    private readonly campaignSequenceExecutionService: CampaignSequenceExecutionService,
  ) {}

  @Process(ADVANCE_CAMPAIGN_ENROLLMENT_JOB)
  async handle(data: AdvanceCampaignEnrollmentJobData): Promise<void> {
    await this.campaignSequenceExecutionService.advanceEnrollment(data);
  }
}
