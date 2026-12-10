import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleEnrichCompany } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlEnrichCompanyInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.enrichCompany,
  name: 'firecrawl_enrich_company',
  description:
    'Enrich a Twenty Company by scraping its domain website and key subpages via Firecrawl, saving a linked Web Scrape record, and updating its Firecrawl Summary, Last Scraped timestamp, and missing social URLs.',
  timeoutSeconds: 60,
  toolTriggerSettings: {
    inputSchema: firecrawlEnrichCompanyInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Enrich Company Website',
    icon: 'IconSparkles',
    inputSchema: jsonSchemaToInputSchema(firecrawlEnrichCompanyInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          companyName: { type: 'string' },
          url: { type: 'string' },
          summary: { type: 'string' },
          pagesScraped: { type: 'number' },
          linkedinUrl: { type: 'string' },
          xUrl: { type: 'string' },
          emails: { type: 'array', items: { type: 'string' } },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleEnrichCompany,
});
