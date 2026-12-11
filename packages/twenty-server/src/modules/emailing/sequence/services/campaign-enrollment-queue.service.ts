import { Injectable } from '@nestjs/common';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import {
  ADVANCE_CAMPAIGN_ENROLLMENT_JOB,
  CAMPAIGN_LIST_SYNC_DELAY_MS,
  MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB,
} from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import {
  type AdvanceCampaignEnrollmentJobData,
  type MaterializeCampaignEnrollmentsJobData,
} from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Injectable()
export class CampaignEnrollmentQueueService {
  constructor(
    @InjectMessageQueue(MessageQueue.campaignStepQueue)
    private readonly campaignStepQueueService: MessageQueueService,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly campaignQueueService: MessageQueueService,
  ) {}

  // Debounced so a bulk add to the list enrolls everyone in one pass.
  async queueListEnrollmentSync({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<void> {
    await this.campaignQueueService.add<MaterializeCampaignEnrollmentsJobData>(
      MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB,
      { workspaceId, campaignId, reason: 'LIST_SYNC' },
      {
        isWorkspaceJob: true,
        workspaceId,
        delay: CAMPAIGN_LIST_SYNC_DELAY_MS,
        retryLimit: 3,
        deduplication: {
          id: `campaign-list-sync:${workspaceId}:${campaignId}`,
          keepLastIfActive: true,
        },
      },
    );
  }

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
