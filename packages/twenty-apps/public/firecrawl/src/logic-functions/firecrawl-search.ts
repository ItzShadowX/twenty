import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleSearch } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlSearchInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.search,
  name: 'firecrawl_search',
  description:
    'Search the web using self-hosted Firecrawl and optionally scrape clean Markdown content for each result.',
  timeoutSeconds: 60,
  toolTriggerSettings: {
    inputSchema: firecrawlSearchInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Web Search',
    icon: 'IconSearch',
    inputSchema: jsonSchemaToInputSchema(firecrawlSearchInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          query: { type: 'string' },
          count: { type: 'number' },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleSearch,
});
