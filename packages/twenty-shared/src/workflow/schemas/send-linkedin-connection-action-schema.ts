import { z } from 'zod';

import { baseWorkflowActionSchema } from './base-workflow-action-schema';
import { workflowSendLinkedInConnectionActionSettingsSchema } from './send-linkedin-connection-action-settings-schema';

export const workflowSendLinkedInConnectionActionSchema =
  baseWorkflowActionSchema.extend({
    type: z.literal('SEND_LINKEDIN_CONNECTION'),
    settings: workflowSendLinkedInConnectionActionSettingsSchema,
  });
