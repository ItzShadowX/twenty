import { type DeliveryStatusReport } from 'src/modules/messaging/message-import-manager/types/delivery-status-report.type';

export type ProcessCampaignDeliveryStatusReportsJobData = {
  workspaceId: string;
  mailboxHandle: string;
  connectedAccountId: string;
  reports: (DeliveryStatusReport & { reportedAt: string | null })[];
};
