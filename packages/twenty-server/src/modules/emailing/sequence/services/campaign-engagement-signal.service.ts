import { Injectable, Logger } from '@nestjs/common';

import { type CampaignEnrollmentStatus } from 'twenty-shared/types';
import {
  buildDefaultCampaignSendingSchedule,
  escapeForIlike,
  isDefined,
} from 'twenty-shared/utils';
import { ILike, In } from 'typeorm';

import { PendingWakeUpService } from 'src/engine/core-modules/pending-wake-up/services/pending-wake-up.service';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CAMPAIGN_ENROLLMENT_WAKE_UP_OWNER_TYPE } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignSequenceExecutionService } from 'src/modules/emailing/sequence/services/campaign-sequence-execution.service';
import { CampaignWorkflowActionService } from 'src/modules/emailing/sequence/services/campaign-workflow-action.service';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';

const EXITABLE_ENROLLMENT_STATUSES: CampaignEnrollmentStatus[] = [
  'ENROLLED',
  'ACTIVE',
  'WAITING_DELAY',
  'WAITING_SEND_SLOT',
  'PAUSED',
];

@Injectable()
export class CampaignEngagementSignalService {
  private readonly logger = new Logger(CampaignEngagementSignalService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly pendingWakeUpService: PendingWakeUpService,
    private readonly executionService: CampaignSequenceExecutionService,
    private readonly workflowActionService: CampaignWorkflowActionService,
  ) {}

  async onEmailOpened({
    workspaceId,
    deliveryId,
    occurredAt,
    isPrivacyProxy,
  }: {
    workspaceId: string;
    deliveryId: string;
    occurredAt: Date;
    isPrivacyProxy: boolean;
  }): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repo =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignDeliveryWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      const delivery = await repo.findOneBy({ id: deliveryId });

      if (!isDefined(delivery)) {
        return;
      }

      if (isPrivacyProxy) {
        if (!isDefined(delivery.privacyProxyOpenedAt)) {
          await repo.update(delivery.id, { privacyProxyOpenedAt: occurredAt });
        }

        return;
      }

      if (!isDefined(delivery.openedAt)) {
        await repo.update(delivery.id, { openedAt: occurredAt });
      }
    }, authContext);
  }

  async onLinkClicked({
    workspaceId,
    deliveryId,
    occurredAt,
  }: {
    workspaceId: string;
    deliveryId: string;
    occurredAt: Date;
  }): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repo =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignDeliveryWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      const delivery = await repo.findOneBy({ id: deliveryId });

      if (!isDefined(delivery) || isDefined(delivery.clickedAt)) {
        return;
      }

      await repo.update(delivery.id, { clickedAt: occurredAt });
    }, authContext);
  }

  async onLinkedInConnectionAccepted({
    workspaceId,
    deliveryId,
    occurredAt = new Date(),
  }: {
    workspaceId: string;
    deliveryId: string;
    occurredAt?: Date;
  }): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const repo =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignDeliveryWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      const delivery = await repo.findOneBy({ id: deliveryId });

      if (!isDefined(delivery) || isDefined(delivery.acceptedAt)) {
        return;
      }

      await repo.update(delivery.id, { acceptedAt: occurredAt });
    }, authContext);
  }

  async onReplyDetected({
    workspaceId,
    deliveryId,
    enrollmentId,
    channel,
    occurredAt,
  }: {
    workspaceId: string;
    deliveryId?: string | null;
    enrollmentId?: string | null;
    channel: 'EMAIL' | 'LINKEDIN';
    occurredAt: Date;
  }): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const deliveryRepo =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignDeliveryWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );
      const enrollmentRepo =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignEnrollmentWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );

      let resolvedEnrollmentId = enrollmentId ?? null;

      if (isDefined(deliveryId)) {
        const delivery = await deliveryRepo.findOneBy({ id: deliveryId });

        if (isDefined(delivery)) {
          if (!isDefined(delivery.repliedAt)) {
            await deliveryRepo.update(delivery.id, { repliedAt: occurredAt });
          }

          resolvedEnrollmentId = resolvedEnrollmentId ?? delivery.enrollmentId;
        }
      }

      if (!isDefined(resolvedEnrollmentId)) {
        return;
      }

      const enrollment = await enrollmentRepo.findOneBy({
        id: resolvedEnrollmentId,
      });

      if (!isDefined(enrollment)) {
        return;
      }

      if (!isDefined(enrollment.repliedAt)) {
        await enrollmentRepo.update(enrollment.id, { repliedAt: occurredAt });
      }

      if (!EXITABLE_ENROLLMENT_STATUSES.includes(enrollment.status)) {
        await this.executionService.refreshCampaignProgress({
          workspaceId,
          campaignId: enrollment.campaignId,
        });

        return;
      }

      const campaign = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity, {
          shouldSkipEventEmission: true,
        })
        .findOneBy({ id: enrollment.campaignId });

      const schedule =
        campaign?.sendingSchedule ?? buildDefaultCampaignSendingSchedule('UTC');
      const shouldStop =
        channel === 'EMAIL'
          ? schedule.exitConditions.stopOnEmailReply
          : schedule.exitConditions.stopOnLinkedInReply;

      if (shouldStop) {
        await this.exitEnrollment({
          workspaceId,
          enrollmentId: enrollment.id,
          campaignId: enrollment.campaignId,
          status: 'EXITED_REPLIED',
          exitReason:
            channel === 'EMAIL' ? 'EMAIL_REPLIED' : 'LINKEDIN_REPLIED',
        });
      } else {
        await this.executionService.refreshCampaignProgress({
          workspaceId,
          campaignId: enrollment.campaignId,
        });
      }
    }, authContext);
  }

  async onHardBounce({
    workspaceId,
    deliveryId,
  }: {
    workspaceId: string;
    deliveryId: string;
  }): Promise<void> {
    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const delivery = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(CampaignDeliveryWorkspaceEntity, {
          shouldSkipEventEmission: true,
        })
        .findOneBy({ id: deliveryId });

      if (!isDefined(delivery?.enrollmentId)) {
        return;
      }

      const campaign = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity, {
          shouldSkipEventEmission: true,
        })
        .findOneBy({ id: delivery.campaignId });

      const schedule =
        campaign?.sendingSchedule ?? buildDefaultCampaignSendingSchedule('UTC');

      if (!schedule.exitConditions.stopOnHardBounce) {
        return;
      }

      await this.exitEnrollment({
        workspaceId,
        enrollmentId: delivery.enrollmentId,
        campaignId: delivery.campaignId,
        status: 'EXITED_BOUNCED',
        exitReason: 'HARD_BOUNCED',
      });
    }, authContext);
  }

  async onUnsubscribed({
    workspaceId,
    emailAddress,
  }: {
    workspaceId: string;
    emailAddress: string;
  }): Promise<void> {
    const normalizedEmail = emailAddress.trim().toLowerCase();

    if (!normalizedEmail) {
      return;
    }

    const authContext = buildSystemAuthContext(workspaceId);

    await this.workspaceOrmManager
      .executeInWorkspaceContext(async () => {
        const people = await this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(PersonWorkspaceEntity, {
            shouldSkipEventEmission: true,
          })
          .find({
            where: {
              emails: { primaryEmail: ILike(escapeForIlike(normalizedEmail)) },
            },
            select: ['id'],
          });

        if (people.length === 0) {
          return;
        }

        const enrollments = await this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(
            CampaignEnrollmentWorkspaceEntity,
            { shouldSkipEventEmission: true },
          )
          .find({
            where: {
              personId: In(people.map((person) => person.id)),
              status: In(EXITABLE_ENROLLMENT_STATUSES),
            },
            select: ['id', 'campaignId'],
          });

        for (const enrollment of enrollments) {
          await this.exitEnrollment({
            workspaceId,
            enrollmentId: enrollment.id,
            campaignId: enrollment.campaignId,
            status: 'EXITED_UNSUBSCRIBED',
            exitReason: 'UNSUBSCRIBED',
          });
        }
      }, authContext)
      .catch((error) => {
        this.logger.warn(
          `Failed exiting enrollments on unsubscribe for ${normalizedEmail}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }

  private async exitEnrollment({
    workspaceId,
    enrollmentId,
    campaignId,
    status,
    exitReason,
  }: {
    workspaceId: string;
    enrollmentId: string;
    campaignId: string;
    status: 'EXITED_REPLIED' | 'EXITED_UNSUBSCRIBED' | 'EXITED_BOUNCED';
    exitReason: string;
  }): Promise<void> {
    const enrollmentRepo =
      this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
        CampaignEnrollmentWorkspaceEntity,
        { shouldSkipEventEmission: true },
      );

    const updated = await enrollmentRepo.update(
      {
        id: enrollmentId,
        status: In(EXITABLE_ENROLLMENT_STATUSES),
      },
      {
        status,
        exitReason,
        completedAt: new Date(),
        nextExecutionAt: null,
        currentStepPhase: null,
      },
    );

    if ((updated.affected ?? 0) === 0) {
      return;
    }

    const enrollment = await enrollmentRepo.findOneBy({ id: enrollmentId });

    await this.workflowActionService.stopRun({
      workspaceId,
      context: enrollment?.context,
    });

    await this.pendingWakeUpService.cancel({
      workspaceId,
      owner: {
        type: CAMPAIGN_ENROLLMENT_WAKE_UP_OWNER_TYPE,
        id: enrollmentId,
      },
    });

    await this.executionService.refreshCampaignProgress({
      workspaceId,
      campaignId,
    });
  }
}
