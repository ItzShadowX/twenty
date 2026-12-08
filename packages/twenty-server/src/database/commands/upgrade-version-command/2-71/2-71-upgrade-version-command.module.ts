import { Module } from '@nestjs/common';

import { WorkspaceIteratorModule } from 'src/database/commands/command-runners/workspace-iterator.module';
import { ConvertDraftCampaignsToSequencesCommand } from 'src/database/commands/upgrade-version-command/2-71/2-71-workspace-command-1796731312535-convert-draft-campaigns-to-sequences.command';

@Module({
  imports: [WorkspaceIteratorModule],
  providers: [ConvertDraftCampaignsToSequencesCommand],
})
export class V2_71_UpgradeVersionCommandModule {}
