import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';

import { DataSource } from 'typeorm';

import { UpgradeSequenceReaderService } from 'src/engine/core-modules/upgrade/services/upgrade-sequence-reader.service';
import {
  findSkippedUpgradeSteps,
  type LatestUpgradeMigrationRecord,
  type SkippedUpgradeStep,
} from 'src/engine/core-modules/upgrade/utils/find-skipped-upgrade-steps.util';
import { UpgradeAwareEntityMetadataAdapter } from 'src/engine/twenty-orm/upgrade-aware/upgrade-aware-entity-metadata.adapter';
import { WorkspaceVersionService } from 'src/engine/workspace-manager/workspace-version/services/workspace-version.service';

export type MissingDatabaseColumn = {
  entityName: string;
  tablePath: string;
  columnName: string;
};

export type UpgradeVerificationResult = {
  skippedSteps: SkippedUpgradeStep[];
  missingColumns: MissingDatabaseColumn[];
};

@Injectable()
export class UpgradeVerificationService {
  constructor(
    @InjectDataSource()
    private readonly coreDataSource: DataSource,
    private readonly upgradeSequenceReaderService: UpgradeSequenceReaderService,
    private readonly upgradeAwareEntityMetadataAdapter: UpgradeAwareEntityMetadataAdapter,
    private readonly workspaceVersionService: WorkspaceVersionService,
  ) {}

  async verify(): Promise<UpgradeVerificationResult> {
    return {
      skippedSteps: await this.findSkippedSteps(),
      missingColumns: await this.findMissingColumns(),
    };
  }

  private async findSkippedSteps(): Promise<SkippedUpgradeStep[]> {
    const workspaceIds =
      await this.workspaceVersionService.getProvisionedWorkspaceIds();

    const latestRecords = await this.coreDataSource.query<
      LatestUpgradeMigrationRecord[]
    >(
      `
        SELECT DISTINCT ON (name, "workspaceId")
          name, "workspaceId", status, "isInitial"
        FROM core."upgradeMigration"
        WHERE "workspaceId" IS NULL OR "workspaceId" = ANY($1::uuid[])
        ORDER BY name, "workspaceId", attempt DESC
      `,
      [workspaceIds],
    );

    return findSkippedUpgradeSteps({
      sequence: this.upgradeSequenceReaderService.getUpgradeSequence(),
      latestRecords,
    });
  }

  // Compares the entity shape the server will query at the current upgrade
  // cursor with the real schema, catching "column does not exist" at deploy.
  private async findMissingColumns(): Promise<MissingDatabaseColumn[]> {
    await this.upgradeAwareEntityMetadataAdapter.refresh();

    const entityMetadatas = this.coreDataSource.entityMetadatas.filter(
      (metadata) =>
        metadata.tableType !== 'view' &&
        typeof metadata.target === 'function' &&
        this.upgradeAwareEntityMetadataAdapter.isEntityAvailable(
          metadata.target,
        ),
    );

    const tablePaths = entityMetadatas.map((metadata) => ({
      schema: metadata.schema ?? 'public',
      tableName: metadata.tableName,
    }));

    const existingColumns = await this.coreDataSource.query<
      Array<{ table_schema: string; table_name: string; column_name: string }>
    >(
      `
        SELECT table_schema, table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = ANY($1::text[])
          AND table_name = ANY($2::text[])
      `,
      [
        [...new Set(tablePaths.map((tablePath) => tablePath.schema))],
        [...new Set(tablePaths.map((tablePath) => tablePath.tableName))],
      ],
    );

    const existingColumnKeys = new Set(
      existingColumns.map(
        (column) =>
          `${column.table_schema}.${column.table_name}.${column.column_name}`,
      ),
    );

    const missingColumns: MissingDatabaseColumn[] = [];

    for (const metadata of entityMetadatas) {
      const tablePath = `${metadata.schema ?? 'public'}.${metadata.tableName}`;

      for (const column of metadata.columns) {
        const isPersisted =
          !column.isVirtual &&
          !column.isVirtualProperty &&
          (column.isSelect || column.isInsert || column.isUpdate);

        if (
          isPersisted &&
          !existingColumnKeys.has(`${tablePath}.${column.databaseName}`)
        ) {
          missingColumns.push({
            entityName: metadata.name,
            tablePath,
            columnName: column.databaseName,
          });
        }
      }
    }

    return missingColumns;
  }
}
