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
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

// Literals because the campaign mode field was later removed from the standard metadata.
const LEGACY_CAMPAIGN_MODE_FIELD_UNIVERSAL_IDENTIFIER =
  'ee7793c1-95cd-4796-b6a5-ebe3d3526d43';

type LegacyModeUpdate = Partial<MessageCampaignWorkspaceEntity> & {
  mode: string;
};

@RegisteredWorkspaceCommand('2.72.0', 1796756801000)
@Command({
  name: 'upgrade:2-72:convert-draft-campaigns-to-sequences',
  description:
    'Auto-convert existing draft campaigns to 1-step sequences and mark legacy sent campaigns as SINGLE_MESSAGE',
})
export class ConvertDraftCampaignsToSequencesCommand extends ProvisionedWorkspaceCommandRunner {
  @Inject(WorkspaceOrmManager)
  private readonly workspaceOrmManager: WorkspaceOrmManager;

  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly workspaceCacheService: WorkspaceCacheService,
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

    // A dry run, or a workspace without campaigns, has no sequence columns.
    if (
      !isDefined(
        flatFieldMetadataMaps.byUniversalIdentifier[
          LEGACY_CAMPAIGN_MODE_FIELD_UNIVERSAL_IDENTIFIER
        ],
      )
    ) {
      return;
    }

    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          MessageCampaignWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      // Trashed campaigns can be restored, so they are converted too.
      const campaigns = await repository.find({ withDeleted: true });

      const draftsToConvert = campaigns.filter(
        (campaign) =>
          campaign.status === MessageCampaignStatus.DRAFT &&
          !isDefined(campaign.sequenceDefinition),
      );

      const legacyCampaignsToMark = campaigns.filter(
        (campaign) =>
          campaign.status !== MessageCampaignStatus.DRAFT &&
          !isDefined(campaign.sequenceDefinition) &&
          (campaign as { mode?: string }).mode !== 'SINGLE_MESSAGE',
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
        } as LegacyModeUpdate);
      }

      for (const legacy of legacyCampaignsToMark) {
        await repository.update(legacy.id, {
          mode: 'SINGLE_MESSAGE',
        } as LegacyModeUpdate);
      }
    }, authContext);
  }
}
