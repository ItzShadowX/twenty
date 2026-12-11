import { Injectable, Logger } from '@nestjs/common';

import { MessageCampaignStatus } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { In, IsNull, LessThan } from 'typeorm';

import { PendingWakeUpService } from 'src/engine/core-modules/pending-wake-up/services/pending-wake-up.service';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import {
  CAMPAIGN_ENROLLMENT_RECOVERY_BATCH_SIZE,
  CAMPAIGN_ENROLLMENT_STRANDED_AFTER_MS,
  CAMPAIGN_ENROLLMENT_WAKE_UP_OWNER_TYPE,
  NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES,
  RUNNABLE_CAMPAIGN_ENROLLMENT_STATUSES,
} from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignEnrollmentQueueService } from 'src/modules/emailing/sequence/services/campaign-enrollment-queue.service';
import { CampaignSequenceExecutionService } from 'src/modules/emailing/sequence/services/campaign-sequence-execution.service';
import { CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

// Picks up what a job that ran out of retries left behind: enrollments nothing
// will wake again, and campaigns whose last enrollment ended without closing it.
@Injectable()
export class CampaignEnrollmentRecoveryService {
  private readonly logger = new Logger(CampaignEnrollmentRecoveryService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly pendingWakeUpService: PendingWakeUpService,
    private readonly enrollmentQueueService: CampaignEnrollmentQueueService,
    private readonly executionService: CampaignSequenceExecutionService,
  ) {}

  async recoverWorkspace(workspaceId: string): Promise<void> {
    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const activeCampaigns = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity, {
          shouldSkipEventEmission: true,
        })
        .find({
          where: { status: MessageCampaignStatus.ACTIVE },
          select: ['id', 'enrollmentMode'],
        });

      if (activeCampaigns.length === 0) {
        return;
      }

      const campaignIds = activeCampaigns.map(({ id }) => id);

      await this.requeueStrandedEnrollments({ workspaceId, campaignIds });
      await this.closeFinishedCampaigns({ workspaceId, campaignIds });

      // Catches list members whose add event was missed.
      for (const { id, enrollmentMode } of activeCampaigns) {
        if (enrollmentMode === 'CONTINUOUS') {
          await this.enrollmentQueueService.queueListEnrollmentSync({
            workspaceId,
            campaignId: id,
          });
        }
      }
    }, buildSystemAuthContext(workspaceId));
  }

  private async requeueStrandedEnrollments({
    workspaceId,
    campaignIds,
  }: {
    workspaceId: string;
    campaignIds: string[];
  }): Promise<void> {
    const longAgo = LessThan(
      new Date(Date.now() - CAMPAIGN_ENROLLMENT_STRANDED_AFTER_MS),
    );
    const idle = {
      campaignId: In(campaignIds),
      status: In(RUNNABLE_CAMPAIGN_ENROLLMENT_STATUSES),
      updatedAt: longAgo,
    };

    const idleEnrollments = await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(CampaignEnrollmentWorkspaceEntity, {
        shouldSkipEventEmission: true,
      })
      .find({
        where: [
          { ...idle, nextExecutionAt: IsNull() },
          { ...idle, nextExecutionAt: longAgo },
        ],
        select: ['id', 'status', 'currentStepId'],
        order: { updatedAt: 'ASC' },
        take: CAMPAIGN_ENROLLMENT_RECOVERY_BATCH_SIZE,
      });

    if (idleEnrollments.length === 0) {
      return;
    }

    // A pending wake-up has its own sweep, so only rows without one are lost.
    const waitingEnrollmentIds =
      await this.pendingWakeUpService.findWaitingOwnerIds({
        workspaceId,
        ownerType: CAMPAIGN_ENROLLMENT_WAKE_UP_OWNER_TYPE,
        ownerIds: idleEnrollments.map(({ id }) => id),
      });
    const strandedEnrollments = idleEnrollments.filter(
      ({ id }) => !waitingEnrollmentIds.has(id),
    );

    for (const { id, status, currentStepId } of strandedEnrollments) {
      await this.enrollmentQueueService.queueAdvance({
        workspaceId,
        enrollmentId: id,
        expectedStepId: isDefined(currentStepId) ? currentStepId : undefined,
        // Without this the step would serve its delay a second time.
        resumedFromPurpose: status === 'WAITING_DELAY' ? 'DELAY' : undefined,
      });
    }

    if (strandedEnrollments.length > 0) {
      this.logger.warn(
        `Requeued ${strandedEnrollments.length} stranded campaign enrollment(s) in workspace ${workspaceId}`,
      );
    }
  }

  private async closeFinishedCampaigns({
    workspaceId,
    campaignIds,
  }: {
    workspaceId: string;
    campaignIds: string[];
  }): Promise<void> {
    const enrollmentRepository =
      this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
        CampaignEnrollmentWorkspaceEntity,
        { shouldSkipEventEmission: true },
      );

    for (const campaignId of campaignIds) {
      const hasRemaining = await enrollmentRepository.existsBy({
        campaignId,
        status: In(NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES),
      });

      if (!hasRemaining) {
        await this.executionService.refreshCampaignProgress({
          workspaceId,
          campaignId,
        });
      }
    }
  }
}
