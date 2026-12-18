import { RECONCILE_WORKSPACE_CAMPAIGN_STATS_JOB } from 'src/engine/core-modules/emailing-domain/constants/campaign.constant';
import { type CampaignWorkspaceJobData } from 'src/engine/core-modules/emailing-domain/types/campaign-workspace-job-data.type';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { CampaignDeliveryReportAuditService } from 'src/modules/emailing/services/campaign-delivery-report-audit.service';
import { MessageCampaignStatisticsService } from 'src/modules/emailing/services/message-campaign-statistics.service';

@Processor(MessageQueue.campaignQueue)
export class ReconcileWorkspaceCampaignStatsJob {
  constructor(
    private readonly messageCampaignStatisticsService: MessageCampaignStatisticsService,
    private readonly campaignDeliveryReportAuditService: CampaignDeliveryReportAuditService,
  ) {}

  @Process(RECONCILE_WORKSPACE_CAMPAIGN_STATS_JOB)
  async handle(data: CampaignWorkspaceJobData): Promise<void> {
    await this.messageCampaignStatisticsService.reconcileWorkspaceCampaignCounts(
      { workspaceId: data.workspaceId },
    );

    // Campaign reconciliation runs hourly. Limit missing-report warnings to once a day.
    if (new Date().getUTCHours() === 0) {
      await this.campaignDeliveryReportAuditService.warnAboutUnconfirmedDeliveries(
        { workspaceId: data.workspaceId },
      );
    }
  }
}
