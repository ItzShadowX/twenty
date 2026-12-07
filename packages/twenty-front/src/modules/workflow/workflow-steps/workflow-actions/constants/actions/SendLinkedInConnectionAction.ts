import { type WorkflowActionType } from '@/workflow/types/Workflow';
import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

export const SEND_LINKEDIN_CONNECTION_ACTION: {
  defaultLabel: MessageDescriptor;
  type: Extract<WorkflowActionType, 'SEND_LINKEDIN_CONNECTION'>;
  icon: string;
} = {
  defaultLabel: msg`Send LinkedIn Connection`,
  type: 'SEND_LINKEDIN_CONNECTION',
  icon: 'IconUserPlus',
};
