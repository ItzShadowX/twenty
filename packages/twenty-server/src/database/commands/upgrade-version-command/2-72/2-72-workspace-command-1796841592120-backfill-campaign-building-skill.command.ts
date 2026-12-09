import { Command } from 'nest-commander';
import { TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER } from 'twenty-shared/application';
import { isDefined } from 'twenty-shared/utils';
import { v4 as uuidv4 } from 'uuid';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { ApplicationService } from 'src/engine/core-modules/application/application.service';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { type FlatSkill } from 'src/engine/metadata-modules/flat-skill/types/flat-skill.type';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { STANDARD_SKILL } from 'src/engine/workspace-manager/twenty-standard-application/constants/standard-skill.constant';
import { computeTwentyStandardApplicationAllFlatEntityMaps } from 'src/engine/workspace-manager/twenty-standard-application/utils/twenty-standard-application-all-flat-entity-maps.constant';
import { WorkspaceMigrationBuilderException } from 'src/engine/workspace-manager/workspace-migration/exceptions/workspace-migration-builder-exception';
import { WorkspaceMigrationValidateBuildAndRunService } from 'src/engine/workspace-manager/workspace-migration/services/workspace-migration-validate-build-and-run-service';

const CAMPAIGN_BUILDING_SKILL_UNIVERSAL_IDENTIFIER =
  STANDARD_SKILL['campaign-building'].universalIdentifier;

@RegisteredWorkspaceCommand('2.72.0', 1796841592120)
@Command({
  name: 'upgrade:2-72:backfill-campaign-building-skill',
  description:
    'Backfill or refresh the standard campaign-building skill in existing workspaces',
})
export class BackfillCampaignBuildingSkillCommand extends ProvisionedWorkspaceCommandRunner {
  private cachedSkillTemplate: FlatSkill | undefined;

  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly applicationService: ApplicationService,
    private readonly workspaceCacheService: WorkspaceCacheService,
    private readonly workspaceMigrationValidateBuildAndRunService: WorkspaceMigrationValidateBuildAndRunService,
  ) {
    super(workspaceIteratorService);
  }

  private resolveStandardSkill({
    workspaceId,
    twentyStandardApplicationId,
  }: {
    workspaceId: string;
    twentyStandardApplicationId: string;
  }): FlatSkill | undefined {
    const now = new Date().toISOString();

    if (!isDefined(this.cachedSkillTemplate)) {
      this.cachedSkillTemplate =
        computeTwentyStandardApplicationAllFlatEntityMaps({
          now,
          workspaceId,
          twentyStandardApplicationId,
        }).allFlatEntityMaps.flatSkillMaps.byUniversalIdentifier[
          CAMPAIGN_BUILDING_SKILL_UNIVERSAL_IDENTIFIER
        ];
    }

    if (!isDefined(this.cachedSkillTemplate)) {
      return undefined;
    }

    return {
      ...this.cachedSkillTemplate,
      id: uuidv4(),
      workspaceId,
      applicationId: twentyStandardApplicationId,
      createdAt: now,
      updatedAt: now,
    };
  }

  override async runOnWorkspace({
    workspaceId,
    options,
  }: RunOnWorkspaceArgs): Promise<void> {
    const isDryRun = options.dryRun ?? false;

    const { twentyStandardFlatApplication } =
      await this.applicationService.findWorkspaceTwentyStandardAndCustomApplicationOrThrow(
        { workspaceId },
      );

    const { flatSkillMaps } = await this.workspaceCacheService.getOrRecompute(
      workspaceId,
      ['flatSkillMaps'],
    );

    const standardSkill = this.resolveStandardSkill({
      workspaceId,
      twentyStandardApplicationId: twentyStandardFlatApplication.id,
    });

    if (!isDefined(standardSkill)) {
      return;
    }

    const existingSkill =
      flatSkillMaps.byUniversalIdentifier[
        CAMPAIGN_BUILDING_SKILL_UNIVERSAL_IDENTIFIER
      ];

    if (isDefined(existingSkill)) {
      const hasChange =
        existingSkill.isSystem !== standardSkill.isSystem ||
        existingSkill.label !== standardSkill.label ||
        existingSkill.description !== standardSkill.description ||
        existingSkill.icon !== standardSkill.icon ||
        existingSkill.content !== standardSkill.content;

      if (!hasChange) {
        return;
      }

      if (isDryRun) {
        this.logger.log(
          `[DRY RUN] Workspace ${workspaceId}: would update campaign-building skill`,
        );

        return;
      }

      const updateResult =
        await this.workspaceMigrationValidateBuildAndRunService.validateBuildAndRunLegacyWorkspaceMigration(
          {
            shouldDeferActions: false,
            workspaceId,
            isSystemBuild: true,
            applicationUniversalIdentifier:
              TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER,
            allFlatEntityOperationByMetadataName: {
              skill: {
                flatEntityToCreate: [],
                flatEntityToDelete: [],
                flatEntityToUpdate: [
                  {
                    ...existingSkill,
                    isSystem: standardSkill.isSystem,
                    label: standardSkill.label,
                    description: standardSkill.description,
                    icon: standardSkill.icon,
                    content: standardSkill.content,
                  },
                ],
              },
            },
          },
        );

      if (updateResult.status === 'fail') {
        throw new WorkspaceMigrationBuilderException(
          updateResult,
          `Failed to update campaign-building skill for workspace ${workspaceId}`,
        );
      }

      return;
    }

    const nameCollision = Object.values(
      flatSkillMaps.byUniversalIdentifier,
    ).some((skill) => isDefined(skill) && skill.name === standardSkill.name);

    if (nameCollision) {
      this.logger.warn(
        `Workspace ${workspaceId} already has a skill named "${standardSkill.name}"; skipping backfill`,
      );

      return;
    }

    if (isDryRun) {
      this.logger.log(
        `[DRY RUN] Workspace ${workspaceId}: would create campaign-building skill`,
      );

      return;
    }

    const createResult =
      await this.workspaceMigrationValidateBuildAndRunService.validateBuildAndRunLegacyWorkspaceMigration(
        {
          shouldDeferActions: false,
          workspaceId,
          isSystemBuild: true,
          applicationUniversalIdentifier:
            TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER,
          allFlatEntityOperationByMetadataName: {
            skill: {
              flatEntityToCreate: [standardSkill],
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
          },
        },
      );

    if (createResult.status === 'fail') {
      throw new WorkspaceMigrationBuilderException(
        createResult,
        `Failed to backfill campaign-building skill for workspace ${workspaceId}`,
      );
    }
  }
}
