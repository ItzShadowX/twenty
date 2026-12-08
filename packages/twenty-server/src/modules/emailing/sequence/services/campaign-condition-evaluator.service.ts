import { Injectable } from '@nestjs/common';

import {
  type CampaignConditionBranch,
  type CampaignConditionStep,
  type CampaignSendingSchedule,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { type CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { extractLinkedInVanitySlug } from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';
import { type PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';

@Injectable()
export class CampaignConditionEvaluatorService {
  constructor(private readonly workspaceOrmManager: WorkspaceOrmManager) {}

  async evaluateConditionStep({
    step,
    enrollment,
    person,
    schedule,
  }: {
    step: CampaignConditionStep;
    enrollment: CampaignEnrollmentWorkspaceEntity;
    person: PersonWorkspaceEntity | null;
    schedule: CampaignSendingSchedule;
  }): Promise<CampaignConditionBranch> {
    const deliveryRepository =
      this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
        CampaignDeliveryWorkspaceEntity,
        { shouldSkipEventEmission: true },
      );

    const deliveries = await deliveryRepository.find({
      where: {
        campaignId: enrollment.campaignId,
        personId: enrollment.personId,
      },
    });

    const deliveryByStepId = new Map(
      deliveries.map((delivery) => [delivery.stepId, delivery]),
    );

    for (const branch of step.settings.branches) {
      const matched = this.evaluateBranchPredicate({
        branch,
        enrollment,
        person,
        schedule,
        deliveryByStepId,
      });

      if (matched) {
        return branch;
      }
    }

    return step.settings.branches[step.settings.branches.length - 1];
  }

  private evaluateBranchPredicate({
    branch,
    enrollment,
    person,
    schedule,
    deliveryByStepId,
  }: {
    branch: CampaignConditionBranch;
    enrollment: CampaignEnrollmentWorkspaceEntity;
    person: PersonWorkspaceEntity | null;
    schedule: CampaignSendingSchedule;
    deliveryByStepId: Map<string, CampaignDeliveryWorkspaceEntity>;
  }): boolean {
    const predicate = branch.predicate;

    switch (predicate.kind) {
      case 'ELSE':
        return true;

      case 'EMAIL_OPENED': {
        const delivery = deliveryByStepId.get(predicate.targetStepId);

        if (!isDefined(delivery)) {
          return false;
        }

        if (isDefined(delivery.openedAt)) {
          return true;
        }

        return (
          !schedule.openTrackingPolicy.excludePrivacyProxyOpens &&
          isDefined(delivery.privacyProxyOpenedAt)
        );
      }

      case 'LINK_CLICKED': {
        const delivery = deliveryByStepId.get(predicate.targetStepId);

        return isDefined(delivery?.clickedAt);
      }

      case 'REPLIED': {
        if (
          isDefined(predicate.targetStepId) &&
          predicate.targetStepId !== ''
        ) {
          const delivery = deliveryByStepId.get(predicate.targetStepId);

          return isDefined(delivery?.repliedAt);
        }

        if (predicate.channel === 'EMAIL') {
          return [...deliveryByStepId.values()].some(
            (delivery) =>
              delivery.channel === 'EMAIL' && isDefined(delivery.repliedAt),
          );
        }

        if (predicate.channel === 'LINKEDIN') {
          return [...deliveryByStepId.values()].some(
            (delivery) =>
              (delivery.channel === 'LINKEDIN_DM' ||
                delivery.channel === 'LINKEDIN_CONNECTION') &&
              isDefined(delivery.repliedAt),
          );
        }

        return isDefined(enrollment.repliedAt);
      }

      case 'LINKEDIN_CONNECTION_ACCEPTED': {
        const delivery = deliveryByStepId.get(predicate.targetStepId);

        return isDefined(delivery?.acceptedAt);
      }

      case 'HAS_LINKEDIN_PROFILE': {
        const url = person?.linkedinLink?.primaryLinkUrl ?? '';

        return isDefined(extractLinkedInVanitySlug(url));
      }

      case 'PERSON_FIELD_FILTER': {
        if (!isDefined(person) || predicate.stepFilters.length === 0) {
          return false;
        }

        return predicate.stepFilters.every((filter) => {
          const fieldName = filter.stepOutputKey;
          const rawValue = (person as unknown as Record<string, unknown>)[
            fieldName
          ];
          const actual = isDefined(rawValue) ? String(rawValue) : '';
          const expected = isDefined(filter.value) ? String(filter.value) : '';

          switch (filter.operand) {
            case 'IS':
              return actual.toLowerCase() === expected.toLowerCase();
            case 'IS_NOT':
              return actual.toLowerCase() !== expected.toLowerCase();
            case 'CONTAINS':
              return actual.toLowerCase().includes(expected.toLowerCase());
            case 'DOES_NOT_CONTAIN':
              return !actual.toLowerCase().includes(expected.toLowerCase());
            case 'IS_EMPTY':
              return actual.trim() === '';
            case 'IS_NOT_EMPTY':
              return actual.trim() !== '';
            default:
              return actual.toLowerCase() === expected.toLowerCase();
          }
        });
      }
    }
  }
}
