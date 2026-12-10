import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleCrawlStatus } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlCrawlStatusInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.crawlStatus,
  name: 'firecrawl_crawl_status',
  description:
    'Check progress, fetch completed pages, or cancel an asynchronous Firecrawl crawl job by jobId.',
  timeoutSeconds: 30,
  toolTriggerSettings: {
    inputSchema: firecrawlCrawlStatusInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Check Crawl Status',
    icon: 'IconRefresh',
    inputSchema: jsonSchemaToInputSchema(firecrawlCrawlStatusInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          jobId: { type: 'string' },
          crawlStatus: { type: 'string' },
          total: { type: 'number' },
          completed: { type: 'number' },
          pageCount: { type: 'number' },
          markdown: { type: 'string' },
        },
      },
    ],
  },
  handler: handleCrawlStatus,
});
