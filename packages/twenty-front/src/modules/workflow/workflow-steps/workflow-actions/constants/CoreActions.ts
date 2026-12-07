import { type WorkflowActionType } from '@/workflow/types/Workflow';
import { type MessageDescriptor } from '@lingui/core';
import { CODE_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/CodeAction';
import { CREATE_CALENDAR_EVENT_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/CreateCalendarEventAction';
import { DRAFT_EMAIL_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/DraftEmailAction';
import { HTTP_REQUEST_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/HttpRequestAction';
import { SEND_EMAIL_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/SendEmailAction';
import { SEND_LINKEDIN_CONNECTION_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/SendLinkedInConnectionAction';
import { SEND_LINKEDIN_DM_ACTION } from '@/workflow/workflow-steps/workflow-actions/constants/actions/SendLinkedInDmAction';

export const CORE_ACTIONS: Array<{
  defaultLabel: MessageDescriptor;
  type: Extract<
    WorkflowActionType,
    | 'CODE'
    | 'SEND_EMAIL'
    | 'SEND_LINKEDIN_DM'
    | 'SEND_LINKEDIN_CONNECTION'
    | 'DRAFT_EMAIL'
    | 'HTTP_REQUEST'
    | 'CREATE_CALENDAR_EVENT'
  >;
  icon: string;
}> = [
  SEND_EMAIL_ACTION,
  SEND_LINKEDIN_DM_ACTION,
  SEND_LINKEDIN_CONNECTION_ACTION,
  DRAFT_EMAIL_ACTION,
  CREATE_CALENDAR_EVENT_ACTION,
  HTTP_REQUEST_ACTION,
  CODE_ACTION,
];
