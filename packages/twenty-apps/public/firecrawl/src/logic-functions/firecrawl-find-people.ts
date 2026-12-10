import { defineLogicFunction } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleFindPeople } from 'src/enrichment/find-people';
import { firecrawlFindPeopleInputSchema } from 'src/logic-functions/schemas/firecrawl-input.schemas';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.findPeople,
  name: 'firecrawl_find_people',
  description:
    'Find the people named on a company website (team, leadership, founders) and add the new ones to the Company in Twenty, with job title, LinkedIn URL, and email or a guessed email when the address pattern is known.',
  timeoutSeconds: 180,
  toolTriggerSettings: {
    inputSchema: firecrawlFindPeopleInputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Firecrawl: Find People on Company Website',
    icon: 'IconUserPlus',
    inputSchema: jsonSchemaToInputSchema(firecrawlFindPeopleInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          found: { type: 'number' },
          created: { type: 'number' },
          existing: { type: 'number' },
          emailPattern: { type: 'string' },
        },
      },
    ],
  },
  handler: handleFindPeople,
});
