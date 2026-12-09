import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isDefined, isPlainObject } from 'twenty-shared/utils';
import { In, MoreThanOrEqual, Repository } from 'typeorm';

import {
  WorkflowVersionEntity,
  WorkflowVersionStatus,
} from 'src/engine/core-modules/workflow/entities/workflow-version.entity';
import {
  type CommunicationRotationGroupMemberStatsDTO,
  type CommunicationRotationGroupUsageDTO,
} from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group-analytics.dto';
import { CommunicationRotationGroupEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group.entity';
import { buildResolvedSenderFromChannel } from 'src/engine/metadata-modules/communication-rotation-group/utils/rotation-channel-compatibility.util';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const roundPercent = (numerator: number, denominator: number): number => {
  if (denominator <= 0) {
    return 0;
  }

  return Math.round((numerator / denominator) * 1000) / 10;
};

@Injectable()
export class CommunicationRotationGroupInsightsService {
  constructor(
    // eslint-disable-next-line twenty/prefer-workspace-scoped-repository -- every query scopes explicitly by workspaceId
    @InjectRepository(CommunicationRotationGroupEntity)
    private readonly rotationGroupRepository: Repository<CommunicationRotationGroupEntity>,
    // eslint-disable-next-line twenty/prefer-workspace-scoped-repository -- every query scopes explicitly by workspaceId
    @InjectRepository(WorkflowVersionEntity)
    private readonly workflowVersionRepository: Repository<WorkflowVersionEntity>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
  ) {}

  async getMemberStats({
    workspaceId,
    rotationGroupId,
    days = 30,
  }: {
    workspaceId: string;
    rotationGroupId: string;
    days?: number;
  }): Promise<CommunicationRotationGroupMemberStatsDTO[]> {
    const group = await this.rotationGroupRepository.findOne({
      where: { id: rotationGroupId, workspaceId },
      relations: {
        members: {
          messageChannel: { connectedAccount: true },
        },
      },
    });

    if (!isDefined(group) || (group.members ?? []).length === 0) {
      return [];
    }

    const orderedMembers = [...group.members].sort(
      (left, right) => left.position - right.position,
    );
    const memberBySenderKey = new Map<
      string,
      { messageChannelId: string; handle: string; displayName: string | null }
    >();

    for (const member of orderedMembers) {
      if (!isDefined(member.messageChannel?.connectedAccount)) {
        continue;
      }

      const resolved = buildResolvedSenderFromChannel(member.messageChannel);

      memberBySenderKey.set(resolved.senderKey, {
        messageChannelId: member.messageChannelId,
        handle: member.messageChannel.connectedAccount.handle,
        displayName:
          member.messageChannel.displayName ??
          member.messageChannel.connectedAccount.name ??
          null,
      });
    }

    const senderKeys = [...memberBySenderKey.keys()];

    if (senderKeys.length === 0) {
      return [];
    }

    const cutoff = new Date(Date.now() - Math.max(1, days) * ONE_DAY_MS);

    const deliveries = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const deliveryRepo =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
            CampaignDeliveryWorkspaceEntity,
            { shouldSkipEventEmission: true },
          );

        return deliveryRepo.find({
          where: {
            senderKey: In(senderKeys),
            sentAt: MoreThanOrEqual(cutoff),
          },
          select: [
            'senderKey',
            'sentAt',
            'openedAt',
            'clickedAt',
            'repliedAt',
            'bouncedAt',
            'acceptedAt',
          ],
        });
      },
      buildSystemAuthContext(workspaceId),
    );

    const statsBySenderKey = new Map<
      string,
      {
        sentCount: number;
        openedCount: number;
        clickedCount: number;
        repliedCount: number;
        bouncedCount: number;
        acceptedCount: number;
      }
    >();

    for (const key of senderKeys) {
      statsBySenderKey.set(key, {
        sentCount: 0,
        openedCount: 0,
        clickedCount: 0,
        repliedCount: 0,
        bouncedCount: 0,
        acceptedCount: 0,
      });
    }

    for (const delivery of deliveries) {
      if (!isDefined(delivery.senderKey)) {
        continue;
      }

      const bucket = statsBySenderKey.get(delivery.senderKey);

      if (!isDefined(bucket)) {
        continue;
      }

      if (isDefined(delivery.sentAt)) {
        bucket.sentCount += 1;
      }
      if (isDefined(delivery.openedAt)) {
        bucket.openedCount += 1;
      }
      if (isDefined(delivery.clickedAt)) {
        bucket.clickedCount += 1;
      }
      if (isDefined(delivery.repliedAt)) {
        bucket.repliedCount += 1;
      }
      if (isDefined(delivery.bouncedAt)) {
        bucket.bouncedCount += 1;
      }
      if (isDefined(delivery.acceptedAt)) {
        bucket.acceptedCount += 1;
      }
    }

    return senderKeys.map((senderKey) => {
      const info = memberBySenderKey.get(senderKey)!;
      const counts = statsBySenderKey.get(senderKey)!;

      return {
        messageChannelId: info.messageChannelId,
        handle: info.handle,
        displayName: info.displayName,
        ...counts,
        openRate: roundPercent(counts.openedCount, counts.sentCount),
        replyRate: roundPercent(counts.repliedCount, counts.sentCount),
        bounceRate: roundPercent(counts.bouncedCount, counts.sentCount),
      };
    });
  }

  async findUsages({
    workspaceId,
    rotationGroupId,
  }: {
    workspaceId: string;
    rotationGroupId: string;
  }): Promise<CommunicationRotationGroupUsageDTO[]> {
    const usages: CommunicationRotationGroupUsageDTO[] = [];
    const campaignCoreWorkflowIds = new Set<string>();

    const campaigns = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const campaignRepo =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
            MessageCampaignWorkspaceEntity,
            { shouldSkipEventEmission: true },
          );

        return campaignRepo.find({
          select: [
            'id',
            'name',
            'status',
            'coreWorkflowId',
            'sequenceDefinition',
            'publishedSequenceDefinition',
          ],
        });
      },
      buildSystemAuthContext(workspaceId),
    );

    for (const campaign of campaigns) {
      if (isDefined(campaign.coreWorkflowId)) {
        campaignCoreWorkflowIds.add(campaign.coreWorkflowId);
      }

      const sequence =
        campaign.publishedSequenceDefinition ?? campaign.sequenceDefinition;
      const matchingSteps = (sequence?.steps ?? []).filter((step) => {
        if (
          step.type === 'SEND_EMAIL' ||
          step.type === 'SEND_LINKEDIN_CONNECTION' ||
          step.type === 'SEND_LINKEDIN_DM'
        ) {
          return step.settings.rotationGroupId === rotationGroupId;
        }

        return false;
      });

      if (matchingSteps.length > 0) {
        usages.push({
          id: campaign.id,
          kind: 'CAMPAIGN_SEQUENCE',
          name: campaign.name || 'Untitled campaign',
          status: campaign.status,
          stepCount: matchingSteps.length,
        });
      }
    }

    const workflowVersions = await this.workflowVersionRepository.find({
      where: {
        workspaceId,
        status: In([WorkflowVersionStatus.ACTIVE, WorkflowVersionStatus.DRAFT]),
      },
      relations: { coreWorkflow: true },
    });

    const seenWorkflowIds = new Set<string>();

    for (const version of workflowVersions) {
      if (
        !isDefined(version.coreWorkflowId) ||
        campaignCoreWorkflowIds.has(version.coreWorkflowId) ||
        seenWorkflowIds.has(version.coreWorkflowId)
      ) {
        continue;
      }

      const matchingSteps = (version.steps ?? []).filter((step) => {
        const input = isPlainObject(step.settings)
          ? (step.settings as { input?: Record<string, unknown> }).input
          : undefined;

        return (
          isPlainObject(input) && input.rotationGroupId === rotationGroupId
        );
      });

      if (matchingSteps.length > 0) {
        seenWorkflowIds.add(version.coreWorkflowId);
        usages.push({
          id: version.coreWorkflowId,
          kind: 'WORKFLOW',
          name: version.coreWorkflow?.name || 'Untitled workflow',
          status: version.status,
          stepCount: matchingSteps.length,
        });
      }
    }

    return usages;
  }
}
