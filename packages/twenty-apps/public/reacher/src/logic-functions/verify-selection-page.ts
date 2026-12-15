import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  verifySelectionPage,
  type VerifySelectionPagePayload,
} from 'src/logic-functions/handlers/verify-records-handler';
import { getReacherConfig } from 'src/utils/get-reacher-config';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.verifySelectionPage,
  name: 'reacher-verify-selection-page',
  description:
    'Queued worker that queues email verifications for one page of a Select all selection, then queues the next page.',
  timeoutSeconds: 120,
  retryLimit: 0,
  handler: (payload: VerifySelectionPagePayload) =>
    verifySelectionPage({ payload, config: getReacherConfig() }),
});
