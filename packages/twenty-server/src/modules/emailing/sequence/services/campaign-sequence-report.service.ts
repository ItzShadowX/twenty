import { Injectable } from '@nestjs/common';

import {
  type CampaignActivityEvent,
  type CampaignOverview,
  type CampaignSequenceDefinition,
  type CampaignStep,
} from 'twenty-shared/types';
import { getCampaignStepOutgoingStepIds, isDefined } from 'twenty-shared/utils';

import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignSequenceLifecycleService } from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { buildCampaignActivity } from 'src/modules/emailing/sequence/utils/build-campaign-activity.util';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

const ACTIVITY_LIMIT = 100;

const IN_PROGRESS_STATUSES = new Set([
  'ENROLLED',
  'ACTIVE',
  'WAITING_DELAY',
  'WAITING_SEND_SLOT',
  'PAUSED',
]);

// Breadth first from the entry step, which is the order the canvas reads in.
const sortStepsByFlow = (
  sequence: CampaignSequenceDefinition,
): CampaignStep[] => {
  const stepById = new Map(sequence.steps.map((step) => [step.id, step]));
  const orderedSteps = new Set<CampaignStep>();
  const pendingStepIds = isDefined(sequence.entryStepId)
    ? [sequence.entryStepId]
    : [];

  for (let index = 0; index < pendingStepIds.length; index++) {
    const step = stepById.get(pendingStepIds[index]);

    if (isDefined(step) && !orderedSteps.has(step)) {
      orderedSteps.add(step);
      pendingStepIds.push(...getCampaignStepOutgoingStepIds(step));
    }
  }

  return [...orderedSteps];
};

@Injectable()
export class CampaignSequenceReportService {
  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly lifecycleService: CampaignSequenceLifecycleService,
  ) {}

  async getOverview({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<CampaignOverview> {
    const metrics = await this.lifecycleService.getStepMetrics({
      workspaceId,
      campaignId,
    });
    const metricsByStepId = new Map(
      metrics.map((metric) => [metric.stepId, metric]),
    );

    return this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const sequence = await this.findSequence(workspaceId, campaignId);
      const enrollments = await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(
          CampaignEnrollmentWorkspaceEntity,
          { shouldSkipEventEmission: true },
        )
        .find({
          where: { campaignId },
          select: ['status', 'repliedAt', 'context'],
        });

      return {
        enrolledCount: enrollments.length,
        inProgressCount: enrollments.filter(({ status }) =>
          IN_PROGRESS_STATUSES.has(status),
        ).length,
        completedCount: enrollments.filter(
          ({ status }) => status === 'COMPLETED',
        ).length,
        repliedCount: enrollments.filter(
          ({ status, repliedAt }) =>
            isDefined(repliedAt) || status === 'EXITED_REPLIED',
        ).length,
        heldForCreditsCount: enrollments.filter(
          ({ status, context }) =>
            status === 'WAITING_SEND_SLOT' &&
            context?.isHeldForCredits === true,
        ).length,
        steps: (isDefined(sequence) ? sortStepsByFlow(sequence) : []).map(
          ({ id, name, type }) => {
            const metric = metricsByStepId.get(id);

            return {
              stepId: id,
              name,
              type,
              reachedCount: metric?.enrolledCount ?? 0,
              waitingCount:
                (metric?.waitingDelayCount ?? 0) +
                (metric?.waitingSendSlotCount ?? 0),
              sentCount: metric?.sentCount ?? 0,
              openedCount: metric?.openedCount ?? 0,
              clickedCount: metric?.clickedCount ?? 0,
              repliedCount: metric?.repliedCount ?? 0,
              failedCount: metric?.failedCount ?? 0,
            };
          },
        ),
      };
    }, buildSystemAuthContext(workspaceId));
  }

  async getActivity({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<
    (Omit<CampaignActivityEvent, 'occurredAt'> & { occurredAt: Date })[]
  > {
    return this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const latestOfCampaign = {
        where: { campaignId },
        order: { updatedAt: 'DESC' as const },
        take: ACTIVITY_LIMIT,
      };

      const [sequence, enrollments, deliveries] = await Promise.all([
        this.findSequence(workspaceId, campaignId),
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(
            CampaignEnrollmentWorkspaceEntity,
            { shouldSkipEventEmission: true },
          )
          .find(latestOfCampaign),
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(
            CampaignDeliveryWorkspaceEntity,
            { shouldSkipEventEmission: true },
          )
          .find(latestOfCampaign),
      ]);

      return buildCampaignActivity({
        sequence,
        enrollments,
        deliveries,
        limit: ACTIVITY_LIMIT,
      });
    }, buildSystemAuthContext(workspaceId));
  }

  private async findSequence(
    workspaceId: string,
    campaignId: string,
  ): Promise<CampaignSequenceDefinition | null> {
    const campaign = await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity)
      .findOneBy({ id: campaignId });

    if (!isDefined(campaign)) {
      return null;
    }

    return this.lifecycleService.resolveLiveSequence({
      workspaceId,
      campaign,
    });
  }
}
