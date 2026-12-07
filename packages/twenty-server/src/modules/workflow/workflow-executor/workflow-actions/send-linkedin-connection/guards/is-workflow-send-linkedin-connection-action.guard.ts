import { WorkflowActionType } from 'twenty-shared/workflow';

import {
  type WorkflowAction,
  type WorkflowSendLinkedInConnectionAction,
} from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action.type';

export const isWorkflowSendLinkedInConnectionAction = (
  action: WorkflowAction,
): action is WorkflowSendLinkedInConnectionAction =>
  action.type === WorkflowActionType.SEND_LINKEDIN_CONNECTION;
