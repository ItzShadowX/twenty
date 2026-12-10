import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleMap } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlMapInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.map,
  name: 'firecrawl_map',
  description:
    'Discover all URLs on a website using Firecrawl Map, with optional keyword filtering (e.g., pricing, about, docs).',
  timeoutSeconds: 60,
  toolTriggerSettings: {
    inputSchema: firecrawlMapInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Map Website URLs',
    icon: 'IconSitemap',
    inputSchema: jsonSchemaToInputSchema(firecrawlMapInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          url: { type: 'string' },
          count: { type: 'number' },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleMap,
});
