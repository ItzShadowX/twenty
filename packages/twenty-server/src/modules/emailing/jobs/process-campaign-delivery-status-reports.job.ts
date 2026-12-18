import { Scope } from '@nestjs/common';

import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { PROCESS_CAMPAIGN_DELIVERY_STATUS_REPORTS_JOB } from 'src/modules/emailing/constants/process-campaign-delivery-status-reports-job.constant';
import { CampaignDeliveryStatusReportService } from 'src/modules/emailing/services/campaign-delivery-status-report.service';
import { type ProcessCampaignDeliveryStatusReportsJobData } from 'src/modules/emailing/types/process-campaign-delivery-status-reports-job-data.type';

@Processor({
  queueName: MessageQueue.campaignEngagementQueue,
  scope: Scope.REQUEST,
})
export class ProcessCampaignDeliveryStatusReportsJob {
  constructor(
    private readonly campaignDeliveryStatusReportService: CampaignDeliveryStatusReportService,
  ) {}

  @Process(PROCESS_CAMPAIGN_DELIVERY_STATUS_REPORTS_JOB)
  async handle(
    data: ProcessCampaignDeliveryStatusReportsJobData,
  ): Promise<void> {
    await this.campaignDeliveryStatusReportService.processReports(data);
  }
}
