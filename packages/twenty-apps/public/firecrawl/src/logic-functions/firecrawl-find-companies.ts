import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleFindCompanies } from 'src/enrichment/find-companies';
import { firecrawlFindCompaniesInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.findCompanies,
  name: 'firecrawl_find_companies',
  description:
    'Prospect for companies with a web search: returns company websites matching a description, or similar companies and competitors of an existing Company, flags the ones already in the CRM, and optionally adds the new ones (they are then enriched automatically).',
  timeoutSeconds: 120,
  toolTriggerSettings: {
    inputSchema: firecrawlFindCompaniesInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Find Companies',
    icon: 'IconBuildingSkyscraper',
    inputSchema: jsonSchemaToInputSchema(firecrawlFindCompaniesInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          query: { type: 'string' },
          candidates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                domain: { type: 'string' },
                description: { type: 'string' },
                existingCompanyId: { type: 'string' },
              },
            },
          },
          created: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                companyId: { type: 'string' },
                name: { type: 'string' },
                domain: { type: 'string' },
              },
            },
          },
        },
      },
    ],
  },
  handler: handleFindCompanies,
});
