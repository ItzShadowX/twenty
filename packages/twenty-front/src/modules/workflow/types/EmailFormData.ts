import {
  type EmailRecipients,
  type WorkflowEmailFiles,
} from 'twenty-shared/workflow';

export type EmailFormData = {
  connectedAccountId: string;
  rotationGroupId?: string | null;
  fromHandle: string;
  recipients: Required<EmailRecipients>;
  subject: string;
  body: string;
  files: WorkflowEmailFiles;
  inReplyTo: string;
  senderType?: 'EMAIL_GROUP' | 'CONNECTED_ACCOUNT' | 'ROTATION_GROUP';
  fromAddress?: string | null;
  unsubscribeTopicId?: string | null;
  replyToPreviousStepId?: string | null;
  trackOpens?: boolean;
  trackClicks?: boolean;
};
