import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleWatchCompany } from 'src/monitoring/watch-company';
import { firecrawlWatchCompanyInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.watchCompany,
  name: 'firecrawl_watch_company',
  description:
    'Start or stop watching a Company website. Watching tracks its pricing, careers, news, blog and changelog pages; meaningful changes and news become Web Signal records on the company timeline.',
  timeoutSeconds: 120,
  toolTriggerSettings: {
    inputSchema: firecrawlWatchCompanyInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Watch Company Website',
    icon: 'IconEye',
    inputSchema: jsonSchemaToInputSchema(firecrawlWatchCompanyInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          watching: { type: 'boolean' },
          activePages: { type: 'number' },
        },
      },
    ],
  },
  handler: handleWatchCompany,
});
