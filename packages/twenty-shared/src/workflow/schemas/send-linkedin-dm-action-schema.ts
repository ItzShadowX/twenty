import { z } from 'zod';

import { baseWorkflowActionSchema } from './base-workflow-action-schema';
import { workflowSendLinkedInDmActionSettingsSchema } from './send-linkedin-dm-action-settings-schema';

export const workflowSendLinkedInDmActionSchema =
  baseWorkflowActionSchema.extend({
    type: z.literal('SEND_LINKEDIN_DM'),
    settings: workflowSendLinkedInDmActionSettingsSchema,
  });
