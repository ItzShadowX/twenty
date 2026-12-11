import { Module } from '@nestjs/common';

import { WorkspaceIteratorModule } from 'src/database/commands/command-runners/workspace-iterator.module';
import { SyncCallStandardObjectsCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796727238881-sync-call-standard-objects.command';
import { RemoveGoToPrefixFromCommandMenuItemLabelsCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796733558000-remove-go-to-prefix-from-command-menu-item-labels.command';
import { SyncCampaignSequenceMetadataCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796756800000-sync-campaign-sequence-metadata.command';
import { ConvertDraftCampaignsToSequencesCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796756801000-convert-draft-campaigns-to-sequences.command';
import { ListEveryCallParticipantCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796797686864-list-every-call-participant.command';
import { SyncCallViewsAndRecordPagesCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796797695120-sync-call-views-and-record-pages.command';
import { SyncListMemberCampaignStatusMetadataCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796900000000-sync-list-member-campaign-status-metadata.command';
import { BackfillListMemberCampaignStatusCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796900001000-backfill-list-member-campaign-status.command';
import { ConvertSingleMessageCampaignsToSequencesCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796900002000-convert-single-message-campaigns-to-sequences.command';
import { DropSingleMessageCampaignMetadataCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796900003000-drop-single-message-campaign-metadata.command';
import { BackfillCampaignBuildingSkillCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796841592120-backfill-campaign-building-skill.command';
import { ApplicationModule } from 'src/engine/core-modules/application/application.module';
import { WorkspaceCacheModule } from 'src/engine/workspace-cache/workspace-cache.module';
import { WorkspaceMigrationModule } from 'src/engine/workspace-manager/workspace-migration/workspace-migration.module';

@Module({
  imports: [
    ApplicationModule,
    WorkspaceCacheModule,
    WorkspaceIteratorModule,
    WorkspaceMigrationModule,
  ],
  providers: [
    SyncCallStandardObjectsCommand,
    RemoveGoToPrefixFromCommandMenuItemLabelsCommand,
    SyncCampaignSequenceMetadataCommand,
    ConvertDraftCampaignsToSequencesCommand,
    ListEveryCallParticipantCommand,
    SyncCallViewsAndRecordPagesCommand,
    BackfillCampaignBuildingSkillCommand,
    SyncListMemberCampaignStatusMetadataCommand,
    BackfillListMemberCampaignStatusCommand,
    ConvertSingleMessageCampaignsToSequencesCommand,
    DropSingleMessageCampaignMetadataCommand,
  ],
})
export class V2_72_UpgradeVersionCommandModule {}
