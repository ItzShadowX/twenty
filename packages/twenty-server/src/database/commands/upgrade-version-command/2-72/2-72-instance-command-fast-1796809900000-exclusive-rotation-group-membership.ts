import { type QueryRunner } from 'typeorm';

import { RegisteredInstanceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-instance-command.decorator';
import { type FastInstanceCommand } from 'src/engine/core-modules/upgrade/interfaces/fast-instance-command.interface';

@RegisteredInstanceCommand('2.72.0', 1796809900000)
export class ExclusiveRotationGroupMembershipFastInstanceCommand
  implements FastInstanceCommand
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroup"
        ADD COLUMN IF NOT EXISTS "autoAddNewChannels" boolean NOT NULL DEFAULT false
    `);

    // Deduplicate any pre-existing multi-group memberships before enforcing 1 group per channel.
    await queryRunner.query(`
      DELETE FROM "core"."communicationRotationGroupMember" m
      USING (
        SELECT "id",
               ROW_NUMBER() OVER (
                 PARTITION BY "workspaceId", "messageChannelId"
                 ORDER BY "updatedAt" DESC, "createdAt" DESC
               ) AS rn
        FROM "core"."communicationRotationGroupMember"
      ) ranked
      WHERE m."id" = ranked."id" AND ranked.rn > 1
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_CHANNEL_UNIQUE"
      ON "core"."communicationRotationGroupMember" ("workspaceId", "messageChannelId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_CHANNEL_UNIQUE"`,
    );

    await queryRunner.query(`
      ALTER TABLE "core"."communicationRotationGroup"
        DROP COLUMN IF EXISTS "autoAddNewChannels"
    `);
  }
}
