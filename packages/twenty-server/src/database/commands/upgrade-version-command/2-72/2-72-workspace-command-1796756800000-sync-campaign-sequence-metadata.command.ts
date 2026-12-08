import { Command } from 'nest-commander';
import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import { FieldMetadataType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { getStandardFlatEntitiesToCreateOrThrow } from 'src/database/commands/upgrade-version-command/2-10/utils/get-standard-flat-entities-to-create-or-throw.util';
import { ApplicationService } from 'src/engine/core-modules/application/application.service';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { type AllFlatEntityOperationByMetadataName } from 'src/engine/metadata-modules/flat-entity/types/flat-entity-to-create-delete-update.type';
import { computeFieldMetadataOptionOperationsForFieldMetadatas } from 'src/engine/metadata-modules/flat-field-metadata-option/utils/compute-field-metadata-option-operations-for-field-metadatas.util';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { type FlatIndexMetadata } from 'src/engine/metadata-modules/flat-index-metadata/types/flat-index-metadata.type';
import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { computeTwentyStandardApplicationAllFlatEntityMaps } from 'src/engine/workspace-manager/twenty-standard-application/utils/twenty-standard-application-all-flat-entity-maps.constant';
import { WorkspaceMigrationBuilderException } from 'src/engine/workspace-manager/workspace-migration/exceptions/workspace-migration-builder-exception';
import { WorkspaceMigrationValidateBuildAndRunService } from 'src/engine/workspace-manager/workspace-migration/services/workspace-migration-validate-build-and-run-service';

const { messageCampaign, campaignDelivery, campaignEnrollment } =
  STANDARD_OBJECTS;

const EXTENDED_OBJECT_FIELD_UNIVERSAL_IDENTIFIERS = [
  messageCampaign.fields.mode,
  messageCampaign.fields.coreWorkflowId,
  messageCampaign.fields.sequenceDefinition,
  messageCampaign.fields.publishedSequenceDefinition,
  messageCampaign.fields.sequenceVersionNumber,
  messageCampaign.fields.sendingSchedule,
  messageCampaign.fields.enrolledCount,
  messageCampaign.fields.activeEnrollmentCount,
  messageCampaign.fields.completedEnrollmentCount,
  messageCampaign.fields.repliedCount,
  messageCampaign.fields.replyRate,
  messageCampaign.fields.unsubscribedCount,
  campaignDelivery.fields.enrollmentId,
  campaignDelivery.fields.stepId,
  campaignDelivery.fields.channel,
  campaignDelivery.fields.senderKey,
  campaignDelivery.fields.messageId,
  campaignDelivery.fields.messageThreadId,
  campaignDelivery.fields.headerMessageId,
  campaignDelivery.fields.openedAt,
  campaignDelivery.fields.privacyProxyOpenedAt,
  campaignDelivery.fields.clickedAt,
  campaignDelivery.fields.repliedAt,
  campaignDelivery.fields.acceptedAt,
].map((field) => field.universalIdentifier);

const INDEX_UNIVERSAL_IDENTIFIERS = [
  campaignDelivery.indexes.enrollmentStepIndex,
  campaignDelivery.indexes.headerMessageIdIndex,
  campaignDelivery.indexes.messageThreadIdIndex,
  campaignDelivery.indexes.linkedInPendingAcceptanceIndex,
  ...Object.values(campaignEnrollment.indexes),
].map((index) => index.universalIdentifier);

@RegisteredWorkspaceCommand('2.72.0', 1796756800000)
@Command({
  name: 'upgrade:2-72:sync-campaign-sequence-metadata',
  description:
    'Create the campaignEnrollment object and the campaign sequence fields, indexes and statuses in existing workspaces',
})
export class SyncCampaignSequenceMetadataCommand extends ProvisionedWorkspaceCommandRunner {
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
    } = await this.workspaceCacheService.getOrRecompute(workspaceId, [
      'flatObjectMetadataMaps',
      'flatFieldMetadataMaps',
      'flatFieldMetadataOptionMaps',
      'flatIndexMaps',
    ]);

    const hasCampaignObjects = [messageCampaign, campaignDelivery].every(
      ({ universalIdentifier }) =>
        isDefined(
          flatObjectMetadataMaps.byUniversalIdentifier[universalIdentifier],
        ),
    );

    if (!hasCampaignObjects) {
      this.logger.warn(
        `Workspace ${workspaceId} has no campaign objects, skipping`,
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

    const objectsToCreate =
      getStandardFlatEntitiesToCreateOrThrow<FlatObjectMetadata>({
        standardFlatEntityMaps:
          standardAllFlatEntityMaps.flatObjectMetadataMaps,
        existingFlatEntityMaps: flatObjectMetadataMaps,
        universalIdentifiers: [campaignEnrollment.universalIdentifier],
      });
    const enrollmentFieldUniversalIdentifiers = Object.values(
      standardAllFlatEntityMaps.flatFieldMetadataMaps.byUniversalIdentifier,
    )
      .filter(isDefined)
      .filter(
        (field) =>
          field.objectMetadataUniversalIdentifier ===
          campaignEnrollment.universalIdentifier,
      )
      .map((field) => field.universalIdentifier);
    const fieldsToCreate =
      getStandardFlatEntitiesToCreateOrThrow<FlatFieldMetadata>({
        standardFlatEntityMaps: standardAllFlatEntityMaps.flatFieldMetadataMaps,
        existingFlatEntityMaps: flatFieldMetadataMaps,
        universalIdentifiers: [
          ...enrollmentFieldUniversalIdentifiers,
          ...EXTENDED_OBJECT_FIELD_UNIVERSAL_IDENTIFIERS,
        ],
      });
    const indexesToCreate =
      getStandardFlatEntitiesToCreateOrThrow<FlatIndexMetadata>({
        standardFlatEntityMaps: standardAllFlatEntityMaps.flatIndexMaps,
        existingFlatEntityMaps: flatIndexMaps,
        universalIdentifiers: INDEX_UNIVERSAL_IDENTIFIERS,
      });

    // The delivery uniqueness now includes the step, under the same identifier.
    const deliveryUniqueIndexUniversalIdentifier =
      campaignDelivery.indexes.campaignPersonUniqueIndex.universalIdentifier;
    const existingDeliveryUniqueIndex =
      flatIndexMaps.byUniversalIdentifier[
        deliveryUniqueIndexUniversalIdentifier
      ];
    const standardDeliveryUniqueIndex =
      standardAllFlatEntityMaps.flatIndexMaps.byUniversalIdentifier[
        deliveryUniqueIndexUniversalIdentifier
      ];

    if (!isDefined(standardDeliveryUniqueIndex)) {
      throw new Error('Could not find the campaignDelivery unique index');
    }

    const isDeliveryUniqueIndexOutdated =
      isDefined(existingDeliveryUniqueIndex) &&
      existingDeliveryUniqueIndex.name !== standardDeliveryUniqueIndex.name;

    if (
      !isDefined(existingDeliveryUniqueIndex) ||
      isDeliveryUniqueIndexOutdated
    ) {
      indexesToCreate.push(standardDeliveryUniqueIndex);
    }

    const fieldsToUpdate = this.buildStatusFieldsToUpdate({
      existingStatusField:
        flatFieldMetadataMaps.byUniversalIdentifier[
          messageCampaign.fields.status.universalIdentifier
        ],
      standardStatusField:
        standardAllFlatEntityMaps.flatFieldMetadataMaps.byUniversalIdentifier[
          messageCampaign.fields.status.universalIdentifier
        ],
    });

    if (
      objectsToCreate.length === 0 &&
      fieldsToCreate.length === 0 &&
      indexesToCreate.length === 0 &&
      fieldsToUpdate.length === 0
    ) {
      return;
    }

    if (options.dryRun) {
      this.logger.log(
        `[DRY RUN] Would create ${objectsToCreate.length} object(s), ${fieldsToCreate.length} field(s) and ${indexesToCreate.length} index(es), and update ${fieldsToUpdate.length} field(s) for workspace ${workspaceId}`,
      );

      return;
    }

    const applicationUniversalIdentifier =
      twentyStandardFlatApplication.universalIdentifier;

    if (isDeliveryUniqueIndexOutdated) {
      await this.runMigration({
        workspaceId,
        applicationUniversalIdentifier,
        allFlatEntityOperationByMetadataName: {
          index: {
            flatEntityToCreate: [],
            flatEntityToDelete: [existingDeliveryUniqueIndex],
            flatEntityToUpdate: [],
          },
        },
      });
    }

    await this.runMigration({
      workspaceId,
      applicationUniversalIdentifier,
      allFlatEntityOperationByMetadataName: {
        objectMetadata: {
          flatEntityToCreate: objectsToCreate,
          flatEntityToDelete: [],
          flatEntityToUpdate: [],
        },
        fieldMetadata: {
          flatEntityToCreate: fieldsToCreate,
          flatEntityToDelete: [],
          flatEntityToUpdate: fieldsToUpdate,
        },
        // Postgres enums only change through the option rows.
        fieldMetadataOption:
          computeFieldMetadataOptionOperationsForFieldMetadatas({
            flatFieldMetadatasToCreate: fieldsToCreate,
            flatFieldMetadatasToUpdate: fieldsToUpdate,
            existingFlatFieldMetadataOptionMaps: flatFieldMetadataOptionMaps,
            applicationUniversalIdentifier,
          }),
        index: {
          flatEntityToCreate: indexesToCreate,
          flatEntityToDelete: [],
          flatEntityToUpdate: [],
        },
      },
    });

    this.logger.log(
      `Synced campaign sequence metadata for workspace ${workspaceId}`,
    );
  }

  private buildStatusFieldsToUpdate({
    existingStatusField,
    standardStatusField,
  }: {
    existingStatusField: FlatFieldMetadata | undefined;
    standardStatusField: FlatFieldMetadata | undefined;
  }): FlatFieldMetadata[] {
    if (!isDefined(existingStatusField) || !isDefined(standardStatusField)) {
      throw new Error('Could not find the messageCampaign status field');
    }

    const existingOptions =
      (existingStatusField as FlatFieldMetadata<FieldMetadataType.SELECT>)
        .options ?? [];
    const missingOptions = (
      (standardStatusField as FlatFieldMetadata<FieldMetadataType.SELECT>)
        .options ?? []
    ).filter(
      ({ value }) => !existingOptions.some((option) => option.value === value),
    );

    if (missingOptions.length === 0) {
      return [];
    }

    return [
      {
        ...existingStatusField,
        options: [...existingOptions, ...missingOptions],
        updatedAt: new Date().toISOString(),
      },
    ];
  }

  private async runMigration({
    workspaceId,
    applicationUniversalIdentifier,
    allFlatEntityOperationByMetadataName,
  }: {
    workspaceId: string;
    applicationUniversalIdentifier: string;
    allFlatEntityOperationByMetadataName: AllFlatEntityOperationByMetadataName;
  }): Promise<void> {
    const result =
      await this.workspaceMigrationValidateBuildAndRunService.validateBuildAndRunLegacyWorkspaceMigration(
        {
          shouldDeferActions: false,
          isSystemBuild: true,
          applicationUniversalIdentifier,
          workspaceId,
          allFlatEntityOperationByMetadataName,
        },
      );

    if (result.status === 'fail') {
      throw new WorkspaceMigrationBuilderException(
        result,
        `Failed to sync campaign sequence metadata for workspace ${workspaceId}`,
      );
    }
  }
}
