import { type CampaignEnrollmentStatus } from 'twenty-shared/types';

export type ListMemberCampaignActivity = {
  personId: string;
  lastSentAt: Date | null;
  firstRepliedAt: Date | null;
  hasBounced: boolean;
  hasComplained: boolean;
  hasEngaged: boolean;
  hasPendingDelivery: boolean;
  hasFailedDelivery: boolean;
  hasSkippedDelivery: boolean;
  enrollmentStatus: CampaignEnrollmentStatus | null;
  enrollmentRepliedAt: Date | null;
};
