import { Command } from 'nest-commander';
import { TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER } from 'twenty-shared/application';
import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import { FieldMetadataType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { type FlatCommandMenuItem } from 'src/engine/metadata-modules/flat-command-menu-item/types/flat-command-menu-item.type';
import { computeFieldMetadataOptionOperationsForFieldMetadatas } from 'src/engine/metadata-modules/flat-field-metadata-option/utils/compute-field-metadata-option-operations-for-field-metadatas.util';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { isFlatFieldMetadataOfType } from 'src/engine/metadata-modules/flat-field-metadata/utils/is-flat-field-metadata-of-type.util';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { STANDARD_COMMAND_MENU_ITEMS } from 'src/engine/workspace-manager/twenty-standard-application/constants/standard-command-menu-item.constant';
import { WorkspaceMigrationBuilderException } from 'src/engine/workspace-manager/workspace-migration/exceptions/workspace-migration-builder-exception';
import { WorkspaceMigrationValidateBuildAndRunService } from 'src/engine/workspace-manager/workspace-migration/services/workspace-migration-validate-build-and-run-service';

// Literals because these entries leave the standard metadata in this release.
const CAMPAIGN_MODE_FIELD_UNIVERSAL_IDENTIFIER =
  'ee7793c1-95cd-4796-b6a5-ebe3d3526d43';

const REMOVED_CAMPAIGN_STATUSES = ['SENDING', 'SENT', 'SENT_WITH_ERRORS'];

const REMOVED_COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIERS = [
  'b08f4ccd-070b-460f-a4b6-6d0c14f1c44d',
  'a6e6fd08-2c75-4d43-8795-1baafbac165e',
  'b266ca2d-f6bb-4c45-aace-a44d5099f6af',
  '5c8a2f41-97be-4f3d-9a46-2f18d17f30a2',
  'c1c2d63f-7ec3-46aa-8a79-414cefb42705',
];

@RegisteredWorkspaceCommand('2.72.0', 1796900003000)
@Command({
  name: 'upgrade:2-72:drop-single-message-campaign-metadata',
  description:
    'Remove the campaign mode field, the single-message campaign statuses and their command menu items',
})
export class DropSingleMessageCampaignMetadataCommand extends ProvisionedWorkspaceCommandRunner {
  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly workspaceCacheService: WorkspaceCacheService,
    private readonly workspaceMigrationValidateBuildAndRunService: WorkspaceMigrationValidateBuildAndRunService,
  ) {
    super(workspaceIteratorService);
  }

  override async runOnWorkspace({
    workspaceId,
    options,
  }: RunOnWorkspaceArgs): Promise<void> {
    const {
      flatFieldMetadataMaps,
      flatFieldMetadataOptionMaps,
      flatCommandMenuItemMaps,
    } = await this.workspaceCacheService.getOrRecompute(workspaceId, [
      'flatFieldMetadataMaps',
      'flatFieldMetadataOptionMaps',
      'flatCommandMenuItemMaps',
    ]);

    const now = new Date().toISOString();

    const modeField = flatFieldMetadataMaps.byUniversalIdentifier[
      CAMPAIGN_MODE_FIELD_UNIVERSAL_IDENTIFIER
    ] as FlatFieldMetadata | undefined;

    const statusFieldToUpdate = this.buildStatusFieldUpdate({
      statusField:
        flatFieldMetadataMaps.byUniversalIdentifier[
          STANDARD_OBJECTS.messageCampaign.fields.status.universalIdentifier
        ],
      now,
    });

    const commandMenuItemsToDelete =
      REMOVED_COMMAND_MENU_ITEM_UNIVERSAL_IDENTIFIERS.map(
        (universalIdentifier) =>
          flatCommandMenuItemMaps.byUniversalIdentifier[universalIdentifier],
      ).filter(isDefined);

    const duplicateCommandMenuItemToUpdate =
      this.buildDuplicateCommandMenuItemUpdate({
        duplicateCommandMenuItem:
          flatCommandMenuItemMaps.byUniversalIdentifier[
            STANDARD_COMMAND_MENU_ITEMS.duplicateMessageCampaign
              .universalIdentifier
          ],
        now,
      });

    if (
      !isDefined(modeField) &&
      !isDefined(statusFieldToUpdate) &&
      commandMenuItemsToDelete.length === 0 &&
      !isDefined(duplicateCommandMenuItemToUpdate)
    ) {
      return;
    }

    if (options.dryRun ?? false) {
      this.logger.log(
        `[DRY RUN] Would drop the single-message campaign metadata for workspace ${workspaceId}`,
      );

      return;
    }

    const fieldMetadataOperations = {
      flatEntityToCreate: [],
      flatEntityToDelete: isDefined(modeField) ? [modeField] : [],
      flatEntityToUpdate: isDefined(statusFieldToUpdate)
        ? [statusFieldToUpdate]
        : [],
    };

    const result =
      await this.workspaceMigrationValidateBuildAndRunService.validateBuildAndRunLegacyWorkspaceMigration(
        {
          shouldDeferActions: false,
          workspaceId,
          isSystemBuild: true,
          applicationUniversalIdentifier:
            TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER,
          allFlatEntityOperationByMetadataName: {
            fieldMetadata: fieldMetadataOperations,
            fieldMetadataOption:
              computeFieldMetadataOptionOperationsForFieldMetadatas({
                flatFieldMetadatasToUpdate:
                  fieldMetadataOperations.flatEntityToUpdate,
                existingFlatFieldMetadataOptionMaps:
                  flatFieldMetadataOptionMaps,
                applicationUniversalIdentifier:
                  TWENTY_STANDARD_APPLICATION_UNIVERSAL_IDENTIFIER,
              }),
            commandMenuItem: {
              flatEntityToCreate: [],
              flatEntityToDelete: commandMenuItemsToDelete,
              flatEntityToUpdate: isDefined(duplicateCommandMenuItemToUpdate)
                ? [duplicateCommandMenuItemToUpdate]
                : [],
            },
          },
        },
      );

    if (result.status === 'fail') {
      this.logger.error(
        `Failed to drop the single-message campaign metadata for workspace ${workspaceId}:\n${JSON.stringify(result, null, 2)}`,
      );
      throw new WorkspaceMigrationBuilderException(result);
    }
  }

  private buildStatusFieldUpdate({
    statusField,
    now,
  }: {
    statusField: FlatFieldMetadata | undefined;
    now: string;
  }): FlatFieldMetadata<FieldMetadataType.SELECT> | undefined {
    if (
      !isDefined(statusField) ||
      !isFlatFieldMetadataOfType(statusField, FieldMetadataType.SELECT)
    ) {
      return undefined;
    }

    const statusOptions = statusField.options ?? [];
    const remainingOptions = statusOptions.filter(
      ({ value }) => !REMOVED_CAMPAIGN_STATUSES.includes(value),
    );

    if (remainingOptions.length === statusOptions.length) {
      return undefined;
    }

    return {
      ...statusField,
      options: remainingOptions.map((option, position) => ({
        ...option,
        position,
      })),
      updatedAt: now,
    };
  }

  private buildDuplicateCommandMenuItemUpdate({
    duplicateCommandMenuItem,
    now,
  }: {
    duplicateCommandMenuItem: FlatCommandMenuItem | undefined;
    now: string;
  }): FlatCommandMenuItem | undefined {
    const conditionalPinnedExpression =
      STANDARD_COMMAND_MENU_ITEMS.duplicateMessageCampaign
        .conditionalPinnedExpression;

    if (
      !isDefined(duplicateCommandMenuItem) ||
      duplicateCommandMenuItem.conditionalPinnedExpression ===
        conditionalPinnedExpression
    ) {
      return undefined;
    }

    return {
      ...duplicateCommandMenuItem,
      conditionalPinnedExpression,
      updatedAt: now,
    };
  }
}
