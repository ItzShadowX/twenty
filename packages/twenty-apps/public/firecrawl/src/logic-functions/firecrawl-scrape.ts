import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleScrape } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlScrapeInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.scrape,
  name: 'firecrawl_scrape',
  description:
    'Scrape a web page into clean Markdown and extract its links using the self-hosted Firecrawl engine. Optionally saves the result as a Web Scrape record linked to a Company or Person.',
  timeoutSeconds: 60,
  toolTriggerSettings: {
    inputSchema: firecrawlScrapeInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Scrape URL',
    icon: 'IconFlame',
    inputSchema: jsonSchemaToInputSchema(firecrawlScrapeInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          url: { type: 'string' },
          title: { type: 'string' },
          summary: { type: 'string' },
          markdown: { type: 'string' },
          links: { type: 'array', items: { type: 'string' } },
          httpStatusCode: { type: 'number' },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleScrape,
});
