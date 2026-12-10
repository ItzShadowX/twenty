import { Logger } from '@nestjs/common';

import { Command, CommandRunner } from 'nest-commander';

import { UpgradeVerificationService } from 'src/engine/core-modules/upgrade/services/upgrade-verification.service';

@Command({
  name: 'upgrade:verify',
  description:
    'Fail when upgrade steps were skipped or the database is missing columns the server queries',
})
export class UpgradeVerifyCommand extends CommandRunner {
  private readonly logger = new Logger(UpgradeVerifyCommand.name);

  constructor(
    private readonly upgradeVerificationService: UpgradeVerificationService,
  ) {
    super();
  }

  override async run(): Promise<void> {
    const { skippedSteps, missingColumns } =
      await this.upgradeVerificationService.verify();

    for (const step of skippedSteps) {
      this.logger.error(
        `Skipped ${step.kind} step ${step.name} (${step.reason}) for ${step.workspaceId ?? 'instance'}`,
      );
    }

    for (const column of missingColumns) {
      this.logger.error(
        `Missing column ${column.tablePath}.${column.columnName} (${column.entityName})`,
      );
    }

    if (skippedSteps.length > 0 || missingColumns.length > 0) {
      this.logger.error(
        `Upgrade verification failed: ${skippedSteps.length} skipped step(s), ${missingColumns.length} missing column(s)`,
      );
      process.exitCode = 1;

      return;
    }

    this.logger.log('Upgrade verification passed');
  }
}
