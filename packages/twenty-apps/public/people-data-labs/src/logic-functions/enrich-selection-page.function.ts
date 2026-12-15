import { defineLogicFunction } from 'twenty-sdk/define';

import { PDL_LOGIC_FUNCTION_CONSTANTS } from 'src/constants/universal-identifiers';
import {
  enrichSelectionPage,
  type EnrichSelectionPagePayload,
} from 'src/logic-functions/handlers/enrich-selection';

export default defineLogicFunction({
  universalIdentifier:
    PDL_LOGIC_FUNCTION_CONSTANTS.enrichSelectionPage.universalIdentifier,
  name: 'enrich-selection-page',
  description:
    'Queued worker that enriches one page of a Select all selection, then queues the next page.',
  timeoutSeconds: 300,
  handler: (payload: EnrichSelectionPagePayload) =>
    enrichSelectionPage(payload),
});
