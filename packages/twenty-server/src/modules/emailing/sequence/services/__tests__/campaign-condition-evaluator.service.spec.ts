import {
  type CampaignConditionStep,
  type CampaignSendingSchedule,
} from 'twenty-shared/types';
import { buildDefaultCampaignSendingSchedule } from 'twenty-shared/utils';

import { CampaignConditionEvaluatorService } from 'src/modules/emailing/sequence/services/campaign-condition-evaluator.service';
import { type CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { type CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';

describe('CampaignConditionEvaluatorService', () => {
  const buildService = (
    deliveries: Partial<CampaignDeliveryWorkspaceEntity>[],
  ) => {
    const workspaceOrmManager = {
      getRepositoryWithoutPermissionChecks: jest.fn().mockReturnValue({
        find: jest.fn().mockResolvedValue(deliveries),
      }),
    };

    return new CampaignConditionEvaluatorService(workspaceOrmManager as never);
  };

  const conditionStep: CampaignConditionStep = {
    id: 'step-cond',
    type: 'CONDITION',
    name: 'Email opened?',
    position: null,
    delayBefore: {
      mode: 'DURATION',
      days: 2,
      hours: 0,
      minutes: 0,
      countBusinessDaysOnly: false,
    },
    nextStepIds: [],
    settings: {
      branches: [
        {
          id: 'branch-opened',
          label: 'Opened',
          predicate: { kind: 'EMAIL_OPENED', targetStepId: 'step-email' },
          nextStepIds: ['step-li-connect'],
        },
        {
          id: 'branch-else',
          label: 'Else',
          predicate: { kind: 'ELSE' },
          nextStepIds: [],
        },
      ],
    },
  };

  const enrollment = {
    id: 'enroll-1',
    campaignId: 'camp-1',
    personId: 'person-1',
    repliedAt: null,
  } as CampaignEnrollmentWorkspaceEntity;

  const schedule: CampaignSendingSchedule =
    buildDefaultCampaignSendingSchedule('UTC');

  it('selects the Opened branch when delivery.openedAt is set', async () => {
    const service = buildService([
      {
        stepId: 'step-email',
        openedAt: new Date(),
        privacyProxyOpenedAt: null,
      },
    ]);

    const branch = await service.evaluateConditionStep({
      step: conditionStep,
      enrollment,
      person: null,
      schedule,
    });

    expect(branch.id).toBe('branch-opened');
  });

  it('excludes Apple MPP privacy proxy opens by default', async () => {
    const service = buildService([
      {
        stepId: 'step-email',
        openedAt: null,
        privacyProxyOpenedAt: new Date(),
      },
    ]);

    const branch = await service.evaluateConditionStep({
      step: conditionStep,
      enrollment,
      person: null,
      schedule,
    });

    expect(branch.id).toBe('branch-else');

    const inclusiveBranch = await service.evaluateConditionStep({
      step: conditionStep,
      enrollment,
      person: null,
      schedule: {
        ...schedule,
        openTrackingPolicy: {
          excludePrivacyProxyOpens: false,
          excludeSuspectedBots: true,
        },
      },
    });

    expect(inclusiveBranch.id).toBe('branch-opened');
  });
});
