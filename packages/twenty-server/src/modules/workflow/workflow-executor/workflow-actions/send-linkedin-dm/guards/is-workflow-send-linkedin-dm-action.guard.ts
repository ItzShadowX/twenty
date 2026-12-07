import { WorkflowActionType } from 'twenty-shared/workflow';

import {
  type WorkflowAction,
  type WorkflowSendLinkedInDmAction,
} from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action.type';

export const isWorkflowSendLinkedInDmAction = (
  action: WorkflowAction,
): action is WorkflowSendLinkedInDmAction =>
  action.type === WorkflowActionType.SEND_LINKEDIN_DM;
