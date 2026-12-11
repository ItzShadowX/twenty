import { Inject } from '@nestjs/common';

import { Command } from 'nest-commander';
import {
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  MessageCampaignStatus,
} from 'twenty-shared/types';
import {
  LEGACY_SINGLE_STEP_ID,
  buildDefaultCampaignSendingSchedule,
  convertLegacyDraftToOneStepSequence,
  isDefined,
} from 'twenty-shared/utils';
import { v4 } from 'uuid';

import { ProvisionedWorkspaceCommandRunner } from 'src/database/commands/command-runners/provisioned-workspace.command-runner';
import { WorkspaceIteratorService } from 'src/database/commands/command-runners/workspace-iterator.service';
import { type RunOnWorkspaceArgs } from 'src/database/commands/command-runners/workspace.command-runner';
import { REFRESH_CAMPAIGN_STATS_JOB } from 'src/engine/core-modules/emailing-domain/constants/campaign.constant';
import { type RefreshCampaignStatsJobData } from 'src/engine/core-modules/emailing-domain/types/refresh-campaign-stats-job-data.type';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { RegisteredWorkspaceCommand } from 'src/engine/core-modules/upgrade/decorators/registered-workspace-command.decorator';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { getWorkspaceSchemaName } from 'src/engine/workspace-datasource/utils/get-workspace-schema-name.util';
import { escapeIdentifier } from 'src/engine/workspace-manager/workspace-migration/utils/remove-sql-injection.util';
import { MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { type MaterializeCampaignEnrollmentsJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

const LEGACY_SENT_STATUSES = ['SENDING', 'SENT', 'SENT_WITH_ERRORS'];

type LegacyCampaignRow = {
  id: string;
  status: string;
  subject: string | null;
  bodyTemplate: string | null;
  fromAddress: string | null;
  unsubscribeTopicId: string | null;
  scheduledAt: Date | null;
  sendingSchedule: CampaignSendingSchedule | null;
  sequenceDefinition: CampaignSequenceDefinition | null;
};

// Legacy scheduled sends went out all at once at scheduledAt.
const buildScheduledSendSchedule = (
  sendingSchedule: CampaignSendingSchedule | null,
): CampaignSendingSchedule => {
  const schedule = sendingSchedule ?? buildDefaultCampaignSendingSchedule();

  return {
    ...schedule,
    windows: [
      {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startTime: '00:00',
        endTime: '23:59',
      },
    ],
    pacing: { ...schedule.pacing, mode: 'IMMEDIATE_BATCH' },
  };
};

@RegisteredWorkspaceCommand('2.72.0', 1796900002000)
@Command({
  name: 'upgrade:2-72:convert-single-message-campaigns-to-sequences',
  description:
    'Convert every single-message campaign into a one-step sequence, keeping its deliveries and stats',
})
export class ConvertSingleMessageCampaignsToSequencesCommand extends ProvisionedWorkspaceCommandRunner {
  @Inject(WorkspaceOrmManager)
  private readonly workspaceOrmManager: WorkspaceOrmManager;

  constructor(
    protected readonly workspaceIteratorService: WorkspaceIteratorService,
    private readonly workspaceCacheService: WorkspaceCacheService,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly campaignQueueService: MessageQueueService,
  ) {
    super(workspaceIteratorService);
  }

  override async runOnWorkspace({
    workspaceId,
    options,
  }: RunOnWorkspaceArgs): Promise<void> {
    const schemaName = escapeIdentifier(getWorkspaceSchemaName(workspaceId));
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const campaignRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          MessageCampaignWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      // Workspaces upgrading straight from 2.71 never got the mode column.
      const [{ hasModeColumn }] = await campaignRepository.executeRaw<{
        hasModeColumn: boolean;
      }>(
        `SELECT EXISTS (
           SELECT 1 FROM pg_attribute
           WHERE "attrelid" = to_regclass(:tableName)
             AND "attname" = 'mode' AND NOT "attisdropped"
         ) AS "hasModeColumn"`,
        { tableName: `${schemaName}."messageCampaign"` },
      );

      const legacyCampaigns =
        await campaignRepository.executeRaw<LegacyCampaignRow>(
          `SELECT "id", "status"::text AS "status", "subject", "bodyTemplate",
             "fromAddressPrimaryEmail" AS "fromAddress", "unsubscribeTopicId",
             "scheduledAt", "sendingSchedule", "sequenceDefinition"
           FROM ${schemaName}."messageCampaign" AS "campaign"
           WHERE "sequenceDefinition" IS NULL
             OR "status"::text IN ('SENDING', 'SENT', 'SENT_WITH_ERRORS')
             ${hasModeColumn ? `OR "mode"::text = 'SINGLE_MESSAGE'` : ''}
             OR EXISTS (
               SELECT 1 FROM ${schemaName}."campaignDelivery" AS "delivery"
               WHERE "delivery"."campaignId" = "campaign"."id"
                 AND "delivery"."stepId" = :legacyStepId
             )`,
          { legacyStepId: LEGACY_SINGLE_STEP_ID },
        );

      if (legacyCampaigns.length === 0) {
        return;
      }

      if (options.dryRun) {
        this.logger.log(
          `[DRY RUN] Would convert ${legacyCampaigns.length} single-message campaign(s) to sequences for workspace ${workspaceId}`,
        );

        return;
      }

      for (const campaign of legacyCampaigns) {
        await this.convertCampaign({ campaign, schemaName, workspaceId });
      }

      if (hasModeColumn) {
        await campaignRepository.executeRaw(
          `UPDATE ${schemaName}."messageCampaign" SET "mode" = 'SEQUENCE'
           WHERE "id" IN (:...campaignIds)`,
          { campaignIds: legacyCampaigns.map(({ id }) => id) },
        );
      }

      this.logger.log(
        `Converted ${legacyCampaigns.length} single-message campaign(s) to sequences for workspace ${workspaceId}`,
      );
    }, authContext);
  }

  private async convertCampaign({
    campaign,
    schemaName,
    workspaceId,
  }: {
    campaign: LegacyCampaignRow;
    schemaName: string;
    workspaceId: string;
  }): Promise<void> {
    const campaignRepository =
      this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
        MessageCampaignWorkspaceEntity,
        { shouldSkipEventEmission: true },
      );

    const sequence =
      campaign.sequenceDefinition ??
      convertLegacyDraftToOneStepSequence({
        fromAddress: campaign.fromAddress,
        subject: campaign.subject,
        bodyTemplate: campaign.bodyTemplate,
        unsubscribeTopicId: campaign.unsubscribeTopicId,
        stepId: v4(),
      });
    const entryStep = sequence.steps.find(
      (step) => step.id === sequence.entryStepId,
    );
    const isSent = LEGACY_SENT_STATUSES.includes(campaign.status);
    const isScheduled = campaign.status === MessageCampaignStatus.SCHEDULED;
    const isDraft = campaign.status === MessageCampaignStatus.DRAFT;

    await campaignRepository.update(campaign.id, {
      ...(isSent ? { status: MessageCampaignStatus.COMPLETED } : {}),
      sequenceDefinition: sequence,
      publishedSequenceDefinition: isDraft ? null : sequence,
      sequenceVersionNumber: 1,
      sendingSchedule: isScheduled
        ? buildScheduledSendSchedule(campaign.sendingSchedule)
        : (campaign.sendingSchedule ?? buildDefaultCampaignSendingSchedule()),
    });

    if (isScheduled) {
      const delay = isDefined(campaign.scheduledAt)
        ? Math.max(new Date(campaign.scheduledAt).getTime() - Date.now(), 0)
        : 0;

      await this.campaignQueueService.add<MaterializeCampaignEnrollmentsJobData>(
        MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB,
        { workspaceId, campaignId: campaign.id, reason: 'LAUNCH' },
        { isWorkspaceJob: true, workspaceId, delay, retryLimit: 3 },
      );

      return;
    }

    if (isDraft || !isDefined(entryStep)) {
      return;
    }

    const parameters = {
      campaignId: campaign.id,
      stepId: entryStep.id,
      stepType: entryStep.type,
      legacyStepId: LEGACY_SINGLE_STEP_ID,
    };

    await campaignRepository.executeRaw(
      `UPDATE ${schemaName}."campaignDelivery"
       SET "stepId" = :stepId
       WHERE "campaignId" = :campaignId AND "stepId" = :legacyStepId`,
      parameters,
    );

    // The legacy send workers are gone, so nothing will finish these rows.
    // Claimed rows may or may not have reached the provider.
    await campaignRepository.executeRaw(
      `UPDATE ${schemaName}."campaignDelivery"
       SET "state" = 'SKIPPED', "skipReason" = 'CAMPAIGN_CANCELED',
         "claimToken" = NULL, "claimExpiresAt" = NULL
       WHERE "campaignId" = :campaignId AND "stepId" = :stepId
         AND "state"::text = 'QUEUED'`,
      parameters,
    );

    await campaignRepository.executeRaw(
      `UPDATE ${schemaName}."campaignDelivery"
       SET "state" = 'FAILED', "failureReason" = 'CLAIM_EXPIRED',
         "claimToken" = NULL, "claimExpiresAt" = NULL
       WHERE "campaignId" = :campaignId AND "stepId" = :stepId
         AND "state"::text = 'SENDING'`,
      parameters,
    );

    await campaignRepository.executeRaw(
      `INSERT INTO ${schemaName}."campaignEnrollment"
         ("campaignId", "personId", "sequenceVersionNumber", "status",
          "enrolledAt", "completedAt", "stepHistory")
       SELECT "campaignId", "personId", 1,
         CASE
           WHEN "state"::text = 'FAILED' THEN 'FAILED'
           WHEN "skipReason"::text = 'CAMPAIGN_CANCELED' THEN 'CANCELED'
           ELSE 'COMPLETED'
         END,
         "createdAt",
         COALESCE("sentAt", "updatedAt"),
         jsonb_build_array(jsonb_build_object(
           'stepId', "stepId",
           'stepType', :stepType::text,
           'status', CASE "state"
             WHEN 'FAILED' THEN 'FAILED'
             WHEN 'SKIPPED' THEN 'SKIPPED'
             ELSE 'COMPLETED'
           END,
           'enteredAt', "createdAt",
           'finishedAt', COALESCE("sentAt", "updatedAt"),
           'deliveryId', "id"
         ))
       FROM ${schemaName}."campaignDelivery"
       WHERE "campaignId" = :campaignId AND "stepId" = :stepId
         AND "deletedAt" IS NULL
       ON CONFLICT ("campaignId", "personId") DO NOTHING`,
      parameters,
    );

    await campaignRepository.executeRaw(
      `UPDATE ${schemaName}."campaignDelivery" AS "delivery"
       SET "enrollmentId" = "enrollment"."id"
       FROM ${schemaName}."campaignEnrollment" AS "enrollment"
       WHERE "delivery"."campaignId" = :campaignId
         AND "delivery"."stepId" = :stepId
         AND "delivery"."enrollmentId" IS NULL
         AND "enrollment"."campaignId" = "delivery"."campaignId"
         AND "enrollment"."personId" = "delivery"."personId"`,
      parameters,
    );

    await this.campaignQueueService.add<RefreshCampaignStatsJobData>(
      REFRESH_CAMPAIGN_STATS_JOB,
      { workspaceId, campaignId: campaign.id, listMemberStatusOnly: true },
      {
        workspaceId,
        isWorkspaceJob: true,
        deduplication: {
          id: `single-message-conversion:${workspaceId}:${campaign.id}`,
          keepLastIfActive: true,
        },
      },
    );
  }
}
