import { Injectable } from '@nestjs/common';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ADVANCE_CAMPAIGN_ENROLLMENT_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { type AdvanceCampaignEnrollmentJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Injectable()
export class CampaignEnrollmentQueueService {
  constructor(
    @InjectMessageQueue(MessageQueue.campaignStepQueue)
    private readonly campaignStepQueueService: MessageQueueService,
  ) {}

  async queueAdvance({
    workspaceId,
    enrollmentId,
    expectedStepId,
    resumedFromPurpose,
  }: AdvanceCampaignEnrollmentJobData): Promise<void> {
    await this.campaignStepQueueService.add<AdvanceCampaignEnrollmentJobData>(
      ADVANCE_CAMPAIGN_ENROLLMENT_JOB,
      { workspaceId, enrollmentId, expectedStepId, resumedFromPurpose },
      {
        isWorkspaceJob: true,
        workspaceId,
        retryLimit: 3,
        deduplication: {
          id: `campaign-enrollment:${workspaceId}:${enrollmentId}:${expectedStepId ?? 'start'}`,
          keepLastIfActive: true,
        },
      },
    );
  }
}
