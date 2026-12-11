import { Injectable } from '@nestjs/common';

import chunk from 'lodash.chunk';
import { isDefined } from 'twenty-shared/utils';

import { getWorkspaceSchemaName } from 'src/engine/workspace-datasource/utils/get-workspace-schema-name.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { computePostgresEnumName } from 'src/engine/workspace-manager/workspace-migration/utils/compute-postgres-enum-name.util';
import { escapeIdentifier } from 'src/engine/workspace-manager/workspace-migration/utils/remove-sql-injection.util';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { MessageListMemberWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-list-member.workspace-entity';
import { type ListMemberCampaignActivity } from 'src/modules/emailing/types/list-member-campaign-activity.type';
import { computeListMemberCampaignStatus } from 'src/modules/emailing/utils/compute-list-member-campaign-status.util';

const UPDATE_CHUNK_SIZE = 1000;

@Injectable()
export class MessageListMemberCampaignStatusService {
  constructor(private readonly workspaceOrmManager: WorkspaceOrmManager) {}

  async refreshForCampaign({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<void> {
    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const campaign = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity)
        .findOne({
          where: { id: campaignId },
          select: { id: true, listId: true, createdAt: true },
        });

      if (!isDefined(campaign) || !isDefined(campaign.listId)) {
        return;
      }

      // Status writes would otherwise flood each person's timeline.
      const memberRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          MessageListMemberWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );
      const schemaName = escapeIdentifier(getWorkspaceSchemaName(workspaceId));
      const activities =
        await memberRepository.executeRaw<ListMemberCampaignActivity>(
          `WITH "delivery" AS (
            SELECT
              "personId",
              MAX("sentAt") AS "lastSentAt",
              MIN("repliedAt") AS "firstRepliedAt",
              BOOL_OR("bouncedAt" IS NOT NULL) AS "hasBounced",
              BOOL_OR("complainedAt" IS NOT NULL) AS "hasComplained",
              BOOL_OR("openedAt" IS NOT NULL OR "clickedAt" IS NOT NULL OR "acceptedAt" IS NOT NULL) AS "hasEngaged",
              BOOL_OR("state" IN ('QUEUED', 'SENDING')) AS "hasPendingDelivery",
              BOOL_OR("state" = 'FAILED') AS "hasFailedDelivery",
              BOOL_OR("state" = 'SKIPPED') AS "hasSkippedDelivery"
            FROM ${schemaName}."campaignDelivery"
            WHERE "campaignId" = :campaignId AND "deletedAt" IS NULL
            GROUP BY "personId"
          ),
          "enrollment" AS (
            SELECT "personId", "status" AS "enrollmentStatus", "repliedAt" AS "enrollmentRepliedAt"
            FROM ${schemaName}."campaignEnrollment"
            WHERE "campaignId" = :campaignId AND "deletedAt" IS NULL
          )
          SELECT
            COALESCE("delivery"."personId", "enrollment"."personId") AS "personId",
            "delivery"."lastSentAt",
            "delivery"."firstRepliedAt",
            COALESCE("delivery"."hasBounced", false) AS "hasBounced",
            COALESCE("delivery"."hasComplained", false) AS "hasComplained",
            COALESCE("delivery"."hasEngaged", false) AS "hasEngaged",
            COALESCE("delivery"."hasPendingDelivery", false) AS "hasPendingDelivery",
            COALESCE("delivery"."hasFailedDelivery", false) AS "hasFailedDelivery",
            COALESCE("delivery"."hasSkippedDelivery", false) AS "hasSkippedDelivery",
            "enrollment"."enrollmentStatus",
            "enrollment"."enrollmentRepliedAt"
          FROM "delivery"
          FULL OUTER JOIN "enrollment" ON "enrollment"."personId" = "delivery"."personId"`,
          { campaignId },
        );

      const statusEnumName = `${schemaName}.${escapeIdentifier(
        computePostgresEnumName({
          tableName: 'messageListMember',
          columnName: 'campaignStatus',
        }),
      )}`;

      for (const activityChunk of chunk(activities, UPDATE_CHUNK_SIZE)) {
        const results = activityChunk.map((activity) => ({
          personId: activity.personId,
          ...computeListMemberCampaignStatus({
            ...activity,
            lastSentAt: this.toDateOrNull(activity.lastSentAt),
            firstRepliedAt: this.toDateOrNull(activity.firstRepliedAt),
            enrollmentRepliedAt: this.toDateOrNull(
              activity.enrollmentRepliedAt,
            ),
          }),
        }));

        // A member only follows the newest campaign sent to its list.
        await memberRepository.executeRaw(
          `UPDATE ${schemaName}."messageListMember" AS "member"
          SET
            "campaignStatus" = "next"."campaignStatus"::${statusEnumName},
            "lastCampaignId" = :campaignId,
            "lastContactedAt" = "next"."lastContactedAt",
            "repliedAt" = "next"."repliedAt",
            "campaignStatusUpdatedAt" = NOW()
          FROM unnest(
            :personIds::uuid[],
            :campaignStatuses::text[],
            :lastContactedAts::timestamptz[],
            :repliedAts::timestamptz[]
          ) AS "next"("personId", "campaignStatus", "lastContactedAt", "repliedAt")
          WHERE "member"."listId" = :listId
            AND "member"."personId" = "next"."personId"
            AND "member"."deletedAt" IS NULL
            AND (
              "member"."lastCampaignId" IS NULL
              OR "member"."lastCampaignId" = :campaignId
              OR (
                SELECT "otherCampaign"."createdAt"
                FROM ${schemaName}."messageCampaign" AS "otherCampaign"
                WHERE "otherCampaign"."id" = "member"."lastCampaignId"
              ) <= :campaignCreatedAt
            )
            AND (
              "member"."lastCampaignId" IS DISTINCT FROM :campaignId
              OR "member"."campaignStatus"::text IS DISTINCT FROM "next"."campaignStatus"
              OR "member"."lastContactedAt" IS DISTINCT FROM "next"."lastContactedAt"
              OR "member"."repliedAt" IS DISTINCT FROM "next"."repliedAt"
            )`,
          {
            campaignId,
            listId: campaign.listId,
            campaignCreatedAt: new Date(campaign.createdAt).toISOString(),
            personIds: results.map((result) => result.personId),
            campaignStatuses: results.map((result) => result.campaignStatus),
            lastContactedAts: results.map(
              (result) => result.lastContactedAt?.toISOString() ?? null,
            ),
            repliedAts: results.map(
              (result) => result.repliedAt?.toISOString() ?? null,
            ),
          },
        );
      }
    }, buildSystemAuthContext(workspaceId));
  }

  private toDateOrNull(value: Date | string | null): Date | null {
    return isDefined(value) ? new Date(value) : null;
  }
}
