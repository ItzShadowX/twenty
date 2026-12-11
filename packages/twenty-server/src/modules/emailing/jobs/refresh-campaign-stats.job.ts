import { REFRESH_CAMPAIGN_STATS_JOB } from 'src/engine/core-modules/emailing-domain/constants/campaign.constant';
import { type RefreshCampaignStatsJobData } from 'src/engine/core-modules/emailing-domain/types/refresh-campaign-stats-job-data.type';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageCampaignStatisticsService } from 'src/modules/emailing/services/message-campaign-statistics.service';
import { MessageListMemberCampaignStatusService } from 'src/modules/emailing/services/message-list-member-campaign-status.service';

@Processor(MessageQueue.campaignQueue)
export class RefreshCampaignStatsJob {
  constructor(
    private readonly messageCampaignStatisticsService: MessageCampaignStatisticsService,
    private readonly messageListMemberCampaignStatusService: MessageListMemberCampaignStatusService,
  ) {}

  @Process(REFRESH_CAMPAIGN_STATS_JOB)
  async handle(data: RefreshCampaignStatsJobData): Promise<void> {
    if (data.listMemberStatusOnly !== true) {
      await this.messageCampaignStatisticsService.refreshCampaignCounts({
        workspaceId: data.workspaceId,
        campaignId: data.campaignId,
      });
    }

    await this.messageListMemberCampaignStatusService.refreshForCampaign({
      workspaceId: data.workspaceId,
      campaignId: data.campaignId,
    });
  }
}
