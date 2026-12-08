import { CampaignEnrollmentRecoveryService } from 'src/modules/emailing/sequence/services/campaign-enrollment-recovery.service';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';

const setUp = ({
  idleEnrollments = [],
  waitingEnrollmentIds = [],
  hasRemaining = true,
}: {
  idleEnrollments?: object[];
  waitingEnrollmentIds?: string[];
  hasRemaining?: boolean;
} = {}) => {
  const campaignRepository = {
    find: jest.fn().mockResolvedValue([{ id: 'campaign-id' }]),
  };
  const enrollmentRepository = {
    find: jest.fn().mockResolvedValue(idleEnrollments),
    existsBy: jest.fn().mockResolvedValue(hasRemaining),
  };
  const workspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepositoryWithoutPermissionChecks: jest.fn((entity: unknown) =>
      entity === MessageCampaignWorkspaceEntity
        ? campaignRepository
        : enrollmentRepository,
    ),
  };
  const enrollmentQueueService = { queueAdvance: jest.fn() };
  const executionService = { refreshCampaignProgress: jest.fn() };

  const service = new CampaignEnrollmentRecoveryService(
    workspaceOrmManager as never,
    {
      findWaitingOwnerIds: jest
        .fn()
        .mockResolvedValue(new Set(waitingEnrollmentIds)),
    } as never,
    enrollmentQueueService as never,
    executionService as never,
  );

  return {
    enrollmentQueueService,
    executionService,
    recover: () => service.recoverWorkspace('workspace-id'),
  };
};

describe('CampaignEnrollmentRecoveryService', () => {
  it('should requeue only the enrollments that nothing will wake', async () => {
    const { enrollmentQueueService, recover } = setUp({
      idleEnrollments: [
        { id: 'lost', status: 'ACTIVE', currentStepId: 'step-id' },
        { id: 'waiting', status: 'WAITING_DELAY', currentStepId: 'step-id' },
      ],
      waitingEnrollmentIds: ['waiting'],
    });

    await recover();

    expect(enrollmentQueueService.queueAdvance.mock.calls).toEqual([
      [
        {
          workspaceId: 'workspace-id',
          enrollmentId: 'lost',
          expectedStepId: 'step-id',
          resumedFromPurpose: undefined,
        },
      ],
    ]);
  });

  it('should not restart a delay that had already elapsed', async () => {
    const { enrollmentQueueService, recover } = setUp({
      idleEnrollments: [
        { id: 'lost', status: 'WAITING_DELAY', currentStepId: 'step-id' },
      ],
    });

    await recover();

    expect(enrollmentQueueService.queueAdvance).toHaveBeenCalledWith(
      expect.objectContaining({ resumedFromPurpose: 'DELAY' }),
    );
  });

  it('should close a campaign with no enrollment left to run', async () => {
    const { executionService, recover } = setUp({ hasRemaining: false });

    await recover();

    expect(executionService.refreshCampaignProgress).toHaveBeenCalledWith({
      workspaceId: 'workspace-id',
      campaignId: 'campaign-id',
    });
  });
});
