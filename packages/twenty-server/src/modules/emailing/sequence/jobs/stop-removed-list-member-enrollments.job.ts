import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { STOP_REMOVED_LIST_MEMBER_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignSequenceLifecycleService } from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { type StopRemovedListMemberEnrollmentsJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Processor({
  queueName: MessageQueue.campaignQueue,
  scope: Scope.REQUEST,
})
export class StopRemovedListMemberEnrollmentsJob {
  constructor(
    private readonly campaignSequenceLifecycleService: CampaignSequenceLifecycleService,
  ) {}

  @Process(STOP_REMOVED_LIST_MEMBER_ENROLLMENTS_JOB)
  async handle(data: StopRemovedListMemberEnrollmentsJobData): Promise<void> {
    await this.campaignSequenceLifecycleService.stopEnrollmentsRemovedFromList(
      data,
    );
  }
}
