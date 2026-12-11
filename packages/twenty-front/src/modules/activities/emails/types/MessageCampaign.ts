import {
  type CampaignEnrollmentMode,
  type CampaignMode,
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  type MessageCampaignStatus,
} from 'twenty-shared/types';

export type MessageCampaign = {
  __typename: 'MessageCampaign';
  id: string;
  name: string;
  subject: string | null;
  bodyTemplate: string | null;
  fromAddress: { primaryEmail: string | null } | null;
  unsubscribeTopicId: string | null;
  listId: string | null;
  status: MessageCampaignStatus;
  mode?: CampaignMode | null;
  enrollmentMode?: CampaignEnrollmentMode | null;
  coreWorkflowId?: string | null;
  sequenceDefinition?: CampaignSequenceDefinition | null;
  publishedSequenceDefinition?: CampaignSequenceDefinition | null;
  sequenceVersionNumber?: number | null;
  sendingSchedule?: CampaignSendingSchedule | null;
  scheduledAt: string | null;
  sentAt: string | null;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  skippedCount: number;
  bouncedCount: number;
  complainedCount: number;
  uniqueClickCount: number;
  clickRate: number;
  uniqueOpenCount: number;
  openRate: number;
  enrolledCount?: number;
  activeEnrollmentCount?: number;
  completedEnrollmentCount?: number;
  repliedCount?: number;
  replyRate?: number;
  unsubscribedCount?: number;
};
