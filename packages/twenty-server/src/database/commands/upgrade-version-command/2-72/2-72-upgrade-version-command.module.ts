import { Module } from '@nestjs/common';

import { WorkspaceIteratorModule } from 'src/database/commands/command-runners/workspace-iterator.module';
import { SyncCampaignSequenceMetadataCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796756800000-sync-campaign-sequence-metadata.command';
import { ConvertDraftCampaignsToSequencesCommand } from 'src/database/commands/upgrade-version-command/2-72/2-72-workspace-command-1796756801000-convert-draft-campaigns-to-sequences.command';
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
    SyncCampaignSequenceMetadataCommand,
    ConvertDraftCampaignsToSequencesCommand,
  ],
})
export class V2_72_UpgradeVersionCommandModule {}
