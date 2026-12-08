import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { DETECT_CAMPAIGN_REPLIES_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignReplyDetectionService } from 'src/modules/emailing/sequence/services/campaign-reply-detection.service';
import { type DetectCampaignRepliesJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';

@Processor({
  queueName: MessageQueue.campaignEngagementQueue,
  scope: Scope.REQUEST,
})
export class DetectCampaignRepliesJob {
  constructor(
    private readonly campaignReplyDetectionService: CampaignReplyDetectionService,
  ) {}

  @Process(DETECT_CAMPAIGN_REPLIES_JOB)
  async handle(data: DetectCampaignRepliesJobData): Promise<void> {
    await this.campaignReplyDetectionService.detectReplies(data);
  }
}
