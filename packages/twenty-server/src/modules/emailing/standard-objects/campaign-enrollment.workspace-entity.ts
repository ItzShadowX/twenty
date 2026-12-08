import {
  type CampaignEnrollmentContext,
  type CampaignEnrollmentStatus,
  type CampaignEnrollmentStepHistoryEntry,
  type CampaignEnrollmentStepPhase,
} from 'twenty-shared/types';

export class CampaignEnrollmentWorkspaceEntity {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  campaignId: string;
  personId: string;
  sequenceVersionNumber: number;
  status: CampaignEnrollmentStatus;
  currentStepId: string | null;
  currentStepPhase: CampaignEnrollmentStepPhase | null;
  nextExecutionAt: Date | null;
  enrolledAt: Date;
  completedAt: Date | null;
  exitReason: string | null;
  repliedAt: Date | null;
  pausedPriorStatus: CampaignEnrollmentStatus | null;
  context: CampaignEnrollmentContext | null;
  stepHistory: CampaignEnrollmentStepHistoryEntry[] | null;
}
