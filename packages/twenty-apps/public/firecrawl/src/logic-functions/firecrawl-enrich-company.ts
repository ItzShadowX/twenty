import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleEnrichCompany } from 'src/logic-functions/handlers/firecrawl-handlers';
import { firecrawlEnrichCompanyInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.enrichCompany,
  name: 'firecrawl_enrich_company',
  description:
    'Enrich a Twenty Company from its website: reads the homepage and key pages (about, pricing, contact, careers), extracts a structured profile (summary, industry, business and pricing model, starting price, products, target customers, founding year, headcount, headquarters, contacts, social links, technologies, open roles) and writes it to the company.',
  timeoutSeconds: 300,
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
          industry: { type: 'string' },
          businessModel: { type: 'string' },
          pricingModel: { type: 'string' },
          startingPrice: { type: 'string' },
          products: { type: 'string' },
          targetCustomers: { type: 'string' },
          foundedYear: { type: 'number' },
          employeeCount: { type: 'number' },
          headquarters: { type: 'string' },
          technologies: { type: 'array', items: { type: 'string' } },
          openRoles: { type: 'number' },
          linkedinUrl: { type: 'string' },
          xUrl: { type: 'string' },
          emails: { type: 'array', items: { type: 'string' } },
          pagesScraped: { type: 'number' },
          peopleCreated: { type: 'number' },
          webScrapeId: { type: 'string' },
        },
      },
    ],
  },
  handler: handleEnrichCompany,
});
