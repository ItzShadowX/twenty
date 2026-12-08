export type AdvanceCampaignEnrollmentJobData = {
  workspaceId: string;
  enrollmentId: string;
  expectedStepId?: string;
  resumedFromPurpose?: 'DELAY' | 'SEND_SLOT';
};

export type MaterializeCampaignEnrollmentsJobData = {
  workspaceId: string;
  campaignId: string;
  userWorkspaceId: string;
};

export type DetectCampaignRepliesJobData = {
  workspaceId: string;
  incomingMessages: Array<{
    messageId: string;
    messageThreadId: string | null;
    messageChannelId: string;
    channelType: 'EMAIL' | 'LINKEDIN';
    senderPersonIds: string[];
    inReplyToHeader?: string | null;
    referencesHeaders?: string[];
    subject?: string | null;
    autoSubmittedHeader?: string | null;
    precedenceHeader?: string | null;
    receivedAt: string | null;
  }>;
};
