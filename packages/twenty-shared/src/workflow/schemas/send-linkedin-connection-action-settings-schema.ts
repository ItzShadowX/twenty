import { z } from 'zod';

import { baseWorkflowActionSettingsSchema } from './base-workflow-action-settings-schema';

export const workflowSendLinkedInConnectionActionSettingsSchema =
  baseWorkflowActionSettingsSchema.extend({
    input: z.object({
      messageChannelId: z.string(),
      recipientPersonId: z.string().optional(),
      recipientLinkedInUrl: z.string().optional(),
      note: z.string().optional(),
    }),
  });
