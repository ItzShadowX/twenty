import { type QueryRunner } from 'typeorm';

import { RegisteredInstanceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-instance-command.decorator';
import { type FastInstanceCommand } from 'src/engine/core-modules/upgrade/interfaces/fast-instance-command.interface';

@RegisteredInstanceCommand('2.72.0', 1796809800000)
export class EnhanceCommunicationRotationGroupsFastInstanceCommand
  implements FastInstanceCommand
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroup"
        ADD COLUMN IF NOT EXISTS "stickyScope" character varying NOT NULL DEFAULT 'RECIPIENT',
        ADD COLUMN IF NOT EXISTS "espMatchingEnabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "bounceRateQuarantineThreshold" integer DEFAULT 5,
        ADD COLUMN IF NOT EXISTS "quarantineMinSampleSize" integer NOT NULL DEFAULT 20
    `);

    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroupMember"
        ADD COLUMN IF NOT EXISTS "warmupEnabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "warmupStartCap" integer,
        ADD COLUMN IF NOT EXISTS "warmupIncrement" integer,
        ADD COLUMN IF NOT EXISTS "warmupIntervalDays" integer,
        ADD COLUMN IF NOT EXISTS "warmupStartedAt" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "quarantinedUntil" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "quarantineReason" character varying
    `);

    await queryRunner.query(`
      ALTER TABLE "core"."connectedAccount"
        ADD COLUMN IF NOT EXISTS "allowWorkspaceRotation" boolean NOT NULL DEFAULT true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "core"."connectedAccount"
        DROP COLUMN IF EXISTS "allowWorkspaceRotation"
    `);

    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroupMember"
        DROP COLUMN IF EXISTS "quarantineReason",
        DROP COLUMN IF EXISTS "quarantinedUntil",
        DROP COLUMN IF EXISTS "warmupStartedAt",
        DROP COLUMN IF EXISTS "warmupIntervalDays",
        DROP COLUMN IF EXISTS "warmupIncrement",
        DROP COLUMN IF EXISTS "warmupStartCap",
        DROP COLUMN IF EXISTS "warmupEnabled"
    `);

    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroup"
        DROP COLUMN IF EXISTS "quarantineMinSampleSize",
        DROP COLUMN IF EXISTS "bounceRateQuarantineThreshold",
        DROP COLUMN IF EXISTS "espMatchingEnabled",
        DROP COLUMN IF EXISTS "stickyScope"
    `);
  }
}
