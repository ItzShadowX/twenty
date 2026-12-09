import { type QueryRunner } from 'typeorm';

import { RegisteredInstanceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-instance-command.decorator';
import { type FastInstanceCommand } from 'src/engine/core-modules/upgrade/interfaces/fast-instance-command.interface';

@RegisteredInstanceCommand('2.72.0', 1796809700000)
export class AddCommunicationRotationGroupsFastInstanceCommand
  implements FastInstanceCommand
{
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "core"."communicationRotationGroup" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "workspaceId" uuid NOT NULL,
        "name" character varying NOT NULL,
        "description" character varying,
        "channelKind" character varying NOT NULL,
        "strategy" character varying NOT NULL DEFAULT 'ROUND_ROBIN',
        "stickyPerRecipient" boolean NOT NULL DEFAULT true,
        "stickyScope" character varying NOT NULL DEFAULT 'RECIPIENT',
        "espMatchingEnabled" boolean NOT NULL DEFAULT false,
        "bounceRateQuarantineThreshold" integer DEFAULT 5,
        "quarantineMinSampleSize" integer NOT NULL DEFAULT 20,
        "failoverEnabled" boolean NOT NULL DEFAULT true,
        "autoAddNewChannels" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_communicationRotationGroup" PRIMARY KEY ("id"),
        CONSTRAINT "FK_communicationRotationGroup_workspaceId" FOREIGN KEY ("workspaceId") REFERENCES "core"."workspace"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL_NAME_UNIQUE"
      ON "core"."communicationRotationGroup" ("workspaceId", "channelKind", "name")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL"
      ON "core"."communicationRotationGroup" ("workspaceId", "channelKind")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "core"."communicationRotationGroupMember" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "workspaceId" uuid NOT NULL,
        "rotationGroupId" uuid NOT NULL,
        "messageChannelId" uuid NOT NULL,
        "position" integer NOT NULL DEFAULT 0,
        "dailySendCapOverride" integer,
        "warmupEnabled" boolean NOT NULL DEFAULT false,
        "warmupStartCap" integer,
        "warmupIncrement" integer,
        "warmupIntervalDays" integer,
        "warmupStartedAt" TIMESTAMP WITH TIME ZONE,
        "quarantinedUntil" TIMESTAMP WITH TIME ZONE,
        "quarantineReason" character varying,
        "isEnabled" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_communicationRotationGroupMember" PRIMARY KEY ("id"),
        CONSTRAINT "FK_communicationRotationGroupMember_workspaceId" FOREIGN KEY ("workspaceId") REFERENCES "core"."workspace"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_communicationRotationGroupMember_rotationGroupId" FOREIGN KEY ("rotationGroupId") REFERENCES "core"."communicationRotationGroup"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_communicationRotationGroupMember_messageChannelId" FOREIGN KEY ("messageChannelId") REFERENCES "core"."messageChannel"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_CHANNEL_UNIQUE"
      ON "core"."communicationRotationGroupMember" ("workspaceId", "messageChannelId")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_GROUP"
      ON "core"."communicationRotationGroupMember" ("workspaceId", "rotationGroupId")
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
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_GROUP"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_COMM_ROTATION_GROUP_MEMBER_WORKSPACE_CHANNEL_UNIQUE"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "core"."communicationRotationGroupMember"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL_NAME_UNIQUE"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "core"."communicationRotationGroup"`,
    );
  }
}
