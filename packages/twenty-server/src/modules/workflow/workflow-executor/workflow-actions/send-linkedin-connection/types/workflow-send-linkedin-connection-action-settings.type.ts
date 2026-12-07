import { type BaseWorkflowActionSettings } from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action-settings.type';
import { type WorkflowSendLinkedInConnectionActionInput } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/types/workflow-send-linkedin-connection-action-input.type';

export type WorkflowSendLinkedInConnectionActionSettings =
  BaseWorkflowActionSettings & {
    input: WorkflowSendLinkedInConnectionActionInput;
  };
