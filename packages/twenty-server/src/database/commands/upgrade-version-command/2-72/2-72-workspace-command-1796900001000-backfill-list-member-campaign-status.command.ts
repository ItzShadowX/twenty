import { Inject } from '@nestjs/common';

import { Command } from 'nest-commander';
import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import { isDefined } from 'twenty-shared/utils';
import { Not, IsNull } from 'typeorm';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { REFRESH_CAMPAIGN_STATS_JOB } from 'src/engine/core-modules/emailing-domain/constants/campaign.constant';
import { type RefreshCampaignStatsJobData } from 'src/engine/core-modules/emailing-domain/types/refresh-campaign-stats-job-data.type';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

// Queued rather than run inline to keep the upgrade path cheap.
@RegisteredWorkspaceCommand('2.72.0', 1796900001000)
@Command({
  name: 'upgrade:2-72:backfill-list-member-campaign-status',
  description:
    'Queue a list member status refresh for every campaign sent to a list',
})
export class BackfillListMemberCampaignStatusCommand extends ProvisionedWorkspaceCommandRunner {
  @Inject(WorkspaceOrmManager)
  private readonly workspaceOrmManager: WorkspaceOrmManager;

  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly workspaceCacheService: WorkspaceCacheService,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly campaignQueueService: MessageQueueService,
  ) {
    super(workspaceIteratorService);
  }

  override async runOnWorkspace({
    workspaceId,
    options,
  }: RunOnWorkspaceArgs): Promise<void> {
    const { flatFieldMetadataMaps } =
      await this.workspaceCacheService.getOrRecompute(workspaceId, [
        'flatFieldMetadataMaps',
      ]);

    if (
      !isDefined(
        flatFieldMetadataMaps.byUniversalIdentifier[
          STANDARD_OBJECTS.messageListMember.fields.campaignStatus
            .universalIdentifier
        ],
      )
    ) {
      return;
    }

    const campaignIds =
      await this.workspaceOrmManager.executeInWorkspaceContext(
        async () =>
          (
            await this.workspaceOrmManager
              .getRepositoryWithoutPermissionChecks(
                MessageCampaignWorkspaceEntity,
              )
              .find({ where: { listId: Not(IsNull()) }, select: ['id'] })
          ).map(({ id }) => id),
        buildSystemAuthContext(workspaceId),
      );

    if (campaignIds.length === 0) {
      return;
    }

    if (options.dryRun) {
      this.logger.log(
        `[DRY RUN] Would queue ${campaignIds.length} list member status refresh(es) for workspace ${workspaceId}`,
      );

      return;
    }

    for (const campaignId of campaignIds) {
      await this.campaignQueueService.add<RefreshCampaignStatsJobData>(
        REFRESH_CAMPAIGN_STATS_JOB,
        { workspaceId, campaignId, listMemberStatusOnly: true },
        {
          workspaceId,
          isWorkspaceJob: true,
          deduplication: {
            id: `list-member-status-backfill:${workspaceId}:${campaignId}`,
            keepLastIfActive: true,
          },
        },
      );
    }
  }
}
