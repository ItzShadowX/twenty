import { Command } from 'nest-commander';
import {
  STANDARD_OBJECTS,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-shared/metadata';
import { isDefined } from 'twenty-shared/utils';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { getStandardFlatEntitiesToCreateOrThrow } from 'src/database/commands/upgrade-version-command/2-10/utils/get-standard-flat-entities-to-create-or-throw.util';
import { ApplicationService } from 'src/engine/core-modules/application/application.service';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { computeFieldMetadataOptionOperationsForFieldMetadatas } from 'src/engine/metadata-modules/flat-field-metadata-option/utils/compute-field-metadata-option-operations-for-field-metadatas.util';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { type FlatIndexMetadata } from 'src/engine/metadata-modules/flat-index-metadata/types/flat-index-metadata.type';
import { type FlatPageLayoutWidget } from 'src/engine/metadata-modules/flat-page-layout-widget/types/flat-page-layout-widget.type';
import { type FlatViewField } from 'src/engine/metadata-modules/flat-view-field/types/flat-view-field.type';
import { type FlatViewFilter } from 'src/engine/metadata-modules/flat-view-filter/types/flat-view-filter.type';
import { type FlatView } from 'src/engine/metadata-modules/flat-view/types/flat-view.type';
import { WidgetConfigurationType } from 'src/engine/metadata-modules/page-layout-widget/enums/widget-configuration-type.type';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { computeTwentyStandardApplicationAllFlatEntityMaps } from 'src/engine/workspace-manager/twenty-standard-application/utils/twenty-standard-application-all-flat-entity-maps.constant';
import { WorkspaceMigrationBuilderException } from 'src/engine/workspace-manager/workspace-migration/exceptions/workspace-migration-builder-exception';
import { WorkspaceMigrationValidateBuildAndRunService } from 'src/engine/workspace-manager/workspace-migration/services/workspace-migration-validate-build-and-run-service';

const { messageCampaign, messageListMember, person } = STANDARD_OBJECTS;
const LIST_RECORD_PAGE =
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.messageListRecordPage;

const FIELD_UNIVERSAL_IDENTIFIERS = [
  messageListMember.fields.campaignStatus,
  messageListMember.fields.lastCampaign,
  messageListMember.fields.lastContactedAt,
  messageListMember.fields.repliedAt,
  messageListMember.fields.campaignStatusUpdatedAt,
  messageCampaign.fields.enrollmentMode,
  messageCampaign.fields.listMembers,
].map((field) => field.universalIdentifier);

const MEMBERS_VIEW = messageListMember.views.listRecordPageMembers;
const PREVIOUS_MEMBERS_VIEW_UNIVERSAL_IDENTIFIER =
  person.views.messageListRecordPageMembers.universalIdentifier;

const MEMBERS_WIDGET_UNIVERSAL_IDENTIFIERS = [
  LIST_RECORD_PAGE.tabs.home.widgets.members.universalIdentifier,
  LIST_RECORD_PAGE.tabs.members.widgets.members.universalIdentifier,
];

@RegisteredWorkspaceCommand('2.72.0', 1796900000000)
@Command({
  name: 'upgrade:2-72:sync-list-member-campaign-status-metadata',
  description:
    'Add the list member campaign status fields and continuous campaign enrollment, and show member statuses in the list record page members table',
})
export class SyncListMemberCampaignStatusMetadataCommand extends ProvisionedWorkspaceCommandRunner {
  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly applicationService: ApplicationService,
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
      flatObjectMetadataMaps,
      flatFieldMetadataMaps,
      flatFieldMetadataOptionMaps,
      flatIndexMaps,
      flatViewMaps,
      flatViewFieldMaps,
      flatViewFilterMaps,
      flatPageLayoutWidgetMaps,
    } = await this.workspaceCacheService.getOrRecompute(workspaceId, [
      'flatObjectMetadataMaps',
      'flatFieldMetadataMaps',
      'flatFieldMetadataOptionMaps',
      'flatIndexMaps',
      'flatViewMaps',
      'flatViewFieldMaps',
      'flatViewFilterMaps',
      'flatPageLayoutWidgetMaps',
    ]);

    const hasObjects = [messageCampaign, messageListMember].every(
      ({ universalIdentifier }) =>
        isDefined(
          flatObjectMetadataMaps.byUniversalIdentifier[universalIdentifier],
        ),
    );

    if (!hasObjects) {
      this.logger.warn(
        `Workspace ${workspaceId} has no campaign or list member objects, skipping`,
      );

      return;
    }

    const { twentyStandardFlatApplication } =
      await this.applicationService.findWorkspaceTwentyStandardAndCustomApplicationOrThrow(
        { workspaceId },
      );
    const { allFlatEntityMaps: standardAllFlatEntityMaps } =
      computeTwentyStandardApplicationAllFlatEntityMaps({
        now: new Date().toISOString(),
        workspaceId,
        twentyStandardApplicationId: twentyStandardFlatApplication.id,
      });

    const fieldsToCreate =
      getStandardFlatEntitiesToCreateOrThrow<FlatFieldMetadata>({
        standardFlatEntityMaps: standardAllFlatEntityMaps.flatFieldMetadataMaps,
        existingFlatEntityMaps: flatFieldMetadataMaps,
        universalIdentifiers: FIELD_UNIVERSAL_IDENTIFIERS,
      });
    const indexesToCreate =
      getStandardFlatEntitiesToCreateOrThrow<FlatIndexMetadata>({
        standardFlatEntityMaps: standardAllFlatEntityMaps.flatIndexMaps,
        existingFlatEntityMaps: flatIndexMaps,
        universalIdentifiers: [
          messageListMember.indexes.lastCampaignIdIndex.universalIdentifier,
        ],
      });

    const existingMembersView =
      flatViewMaps.byUniversalIdentifier[MEMBERS_VIEW.universalIdentifier];
    // A soft-deleted view cannot be recreated under its identifier.
    const isMembersViewDeleted = isDefined(existingMembersView?.deletedAt);

    const viewsToCreate = isMembersViewDeleted
      ? []
      : getStandardFlatEntitiesToCreateOrThrow<FlatView>({
          standardFlatEntityMaps: standardAllFlatEntityMaps.flatViewMaps,
          existingFlatEntityMaps: flatViewMaps,
          universalIdentifiers: [MEMBERS_VIEW.universalIdentifier],
        });
    const viewFieldsToCreate = isMembersViewDeleted
      ? []
      : getStandardFlatEntitiesToCreateOrThrow<FlatViewField>({
          standardFlatEntityMaps: standardAllFlatEntityMaps.flatViewFieldMaps,
          existingFlatEntityMaps: flatViewFieldMaps,
          universalIdentifiers: Object.values(MEMBERS_VIEW.viewFields).map(
            (viewField) => viewField.universalIdentifier,
          ),
        });
    const viewFiltersToCreate = isMembersViewDeleted
      ? []
      : getStandardFlatEntitiesToCreateOrThrow<FlatViewFilter>({
          standardFlatEntityMaps: standardAllFlatEntityMaps.flatViewFilterMaps,
          existingFlatEntityMaps: flatViewFilterMaps,
          universalIdentifiers: Object.values(MEMBERS_VIEW.viewFilters).map(
            (viewFilter) => viewFilter.universalIdentifier,
          ),
        });

    const membersView = isMembersViewDeleted
      ? undefined
      : (existingMembersView ?? viewsToCreate[0]);
    const previousMembersView =
      flatViewMaps.byUniversalIdentifier[
        PREVIOUS_MEMBERS_VIEW_UNIVERSAL_IDENTIFIER
      ];

    // Only widgets still showing the provisioned people table are switched.
    const widgetsToUpdate: FlatPageLayoutWidget[] =
      isDefined(membersView) && isDefined(previousMembersView)
        ? MEMBERS_WIDGET_UNIVERSAL_IDENTIFIERS.map(
            (widgetUniversalIdentifier) =>
              flatPageLayoutWidgetMaps.byUniversalIdentifier[
                widgetUniversalIdentifier
              ],
          )
            .filter(isDefined)
            .filter(
              (widget) =>
                !isDefined(widget.deletedAt) &&
                widget.configuration.configurationType ===
                  WidgetConfigurationType.FIELD &&
                widget.universalConfiguration.configurationType ===
                  WidgetConfigurationType.FIELD &&
                widget.configuration.viewId === previousMembersView.id,
            )
            .map((widget) => ({
              ...widget,
              configuration: {
                ...widget.configuration,
                viewId: membersView.id,
              },
              universalConfiguration: {
                ...widget.universalConfiguration,
                viewId: MEMBERS_VIEW.universalIdentifier,
              },
            }))
        : [];

    const operationCount =
      fieldsToCreate.length +
      indexesToCreate.length +
      viewsToCreate.length +
      viewFieldsToCreate.length +
      viewFiltersToCreate.length +
      widgetsToUpdate.length;

    if (operationCount === 0) {
      return;
    }

    if (options.dryRun) {
      this.logger.log(
        `[DRY RUN] Would apply ${operationCount} list member campaign status change(s) for workspace ${workspaceId}`,
      );

      return;
    }

    const applicationUniversalIdentifier =
      twentyStandardFlatApplication.universalIdentifier;

    const result =
      await this.workspaceMigrationValidateBuildAndRunService.validateBuildAndRunLegacyWorkspaceMigration(
        {
          shouldDeferActions: false,
          isSystemBuild: true,
          applicationUniversalIdentifier,
          workspaceId,
          allFlatEntityOperationByMetadataName: {
            fieldMetadata: {
              flatEntityToCreate: fieldsToCreate,
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
            // Postgres enums only change through the option rows.
            fieldMetadataOption:
              computeFieldMetadataOptionOperationsForFieldMetadatas({
                flatFieldMetadatasToCreate: fieldsToCreate,
                flatFieldMetadatasToUpdate: [],
                existingFlatFieldMetadataOptionMaps:
                  flatFieldMetadataOptionMaps,
                applicationUniversalIdentifier,
              }),
            index: {
              flatEntityToCreate: indexesToCreate,
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
            view: {
              flatEntityToCreate: viewsToCreate,
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
            viewField: {
              flatEntityToCreate: viewFieldsToCreate,
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
            viewFilter: {
              flatEntityToCreate: viewFiltersToCreate,
              flatEntityToDelete: [],
              flatEntityToUpdate: [],
            },
            pageLayoutWidget: {
              flatEntityToCreate: [],
              flatEntityToDelete: [],
              flatEntityToUpdate: widgetsToUpdate,
            },
          },
        },
      );

    if (result.status === 'fail') {
      throw new WorkspaceMigrationBuilderException(
        result,
        `Failed to sync list member campaign status metadata for workspace ${workspaceId}`,
      );
    }

    this.logger.log(
      `Synced list member campaign status metadata for workspace ${workspaceId}`,
    );
  }
}
