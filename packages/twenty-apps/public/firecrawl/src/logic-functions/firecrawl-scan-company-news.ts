import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleScanCompanyNews } from 'src/monitoring/company-news';
import { firecrawlScanCompanyNewsInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.scanCompanyNews,
  name: 'firecrawl_company_news',
  description:
    'Search recent news about a Company, keep the results that are really about it, classify them (funding, launch, leadership, partnership, acquisition, hiring, pricing, news) and save new ones as Web Signals.',
  timeoutSeconds: 120,
  toolTriggerSettings: {
    inputSchema: firecrawlScanCompanyNewsInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Scan Company News',
    icon: 'IconNews',
    inputSchema: jsonSchemaToInputSchema(firecrawlScanCompanyNewsInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          resultsFound: { type: 'number' },
          signalsCreated: { type: 'number' },
        },
      },
    ],
  },
  handler: handleScanCompanyNews,
});
