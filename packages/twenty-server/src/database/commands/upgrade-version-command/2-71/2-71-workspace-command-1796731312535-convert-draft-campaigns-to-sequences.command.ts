import { Inject } from '@nestjs/common';

import { Command } from 'nest-commander';
import { MessageCampaignStatus } from 'twenty-shared/types';
import {
  buildDefaultCampaignSendingSchedule,
  convertLegacyDraftToOneStepSequence,
  isDefined,
} from 'twenty-shared/utils';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

@RegisteredWorkspaceCommand('2.71.0', 1796731312535)
@Command({
  name: 'upgrade:2-71:convert-draft-campaigns-to-sequences',
  description:
    'Auto-convert existing draft campaigns to 1-step sequences and mark legacy sent campaigns as SINGLE_MESSAGE',
})
export class ConvertDraftCampaignsToSequencesCommand extends ProvisionedWorkspaceCommandRunner {
  @Inject(WorkspaceOrmManager)
  private readonly workspaceOrmManager: WorkspaceOrmManager;

  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
  ) {
    super(workspaceIteratorService);
  }

  override async runOnWorkspace({
    workspaceId,
    options,
  }: RunOnWorkspaceArgs): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          MessageCampaignWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      const campaigns = await repository.find({
        select: [
          'id',
          'status',
          'mode',
          'fromAddress',
          'subject',
          'bodyTemplate',
          'unsubscribeTopicId',
          'sequenceDefinition',
          'sendingSchedule',
        ],
      });

      const draftsToConvert = campaigns.filter(
        (campaign) =>
          campaign.status === MessageCampaignStatus.DRAFT &&
          !isDefined(campaign.sequenceDefinition),
      );

      const legacyCampaignsToMark = campaigns.filter(
        (campaign) =>
          campaign.status !== MessageCampaignStatus.DRAFT &&
          !isDefined(campaign.sequenceDefinition) &&
          campaign.mode !== 'SINGLE_MESSAGE',
      );

      if (draftsToConvert.length === 0 && legacyCampaignsToMark.length === 0) {
        return;
      }

      this.logger.log(
        `${options.dryRun ? '[DRY RUN] ' : ''}Workspace ${workspaceId}: converting ${draftsToConvert.length} draft campaign(s) to 1-step sequences and marking ${legacyCampaignsToMark.length} legacy campaign(s) as SINGLE_MESSAGE`,
      );

      if (options.dryRun) {
        return;
      }

      for (const draft of draftsToConvert) {
        const sequenceDefinition = convertLegacyDraftToOneStepSequence({
          fromAddress: draft.fromAddress?.primaryEmail ?? null,
          subject: draft.subject,
          bodyTemplate: draft.bodyTemplate,
          unsubscribeTopicId: draft.unsubscribeTopicId,
        });

        await repository.update(draft.id, {
          mode: 'SEQUENCE',
          sequenceDefinition,
          sendingSchedule:
            draft.sendingSchedule ?? buildDefaultCampaignSendingSchedule('UTC'),
        });
      }

      for (const legacy of legacyCampaignsToMark) {
        await repository.update(legacy.id, {
          mode: 'SINGLE_MESSAGE',
        });
      }
    }, authContext);
  }
}
