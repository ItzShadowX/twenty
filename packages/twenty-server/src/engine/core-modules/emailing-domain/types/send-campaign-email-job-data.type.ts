export type SendCampaignEmailJobData = {
  workspaceId: string;
  campaignId: string;
  messageId: string;
  personId: string;
  recipientEmail: string;
  messageChannelId: string;
  userWorkspaceId: string;
  rateLimitedAttemptCount?: number;
};
