import { type BaseWorkflowActionSettings } from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action-settings.type';
import { type WorkflowSendLinkedInDmActionInput } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/types/workflow-send-linkedin-dm-action-input.type';

export type WorkflowSendLinkedInDmActionSettings =
  BaseWorkflowActionSettings & {
    input: WorkflowSendLinkedInDmActionInput;
  };
