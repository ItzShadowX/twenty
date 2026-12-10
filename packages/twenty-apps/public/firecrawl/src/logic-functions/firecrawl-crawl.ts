import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleCrawl } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlCrawlInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.crawl,
  name: 'firecrawl_crawl',
  description:
    'Crawl multiple pages starting from a URL using Firecrawl. Returns clean Markdown across pages or a jobId for async polling, and stores the result in Web Scrapes.',
  timeoutSeconds: 60,
  toolTriggerSettings: {
    inputSchema: firecrawlCrawlInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Crawl Website',
    icon: 'IconWorldSearch',
    inputSchema: jsonSchemaToInputSchema(firecrawlCrawlInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          jobId: { type: 'string' },
          crawlStatus: { type: 'string' },
          pageCount: { type: 'number' },
          markdown: { type: 'string' },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleCrawl,
});
