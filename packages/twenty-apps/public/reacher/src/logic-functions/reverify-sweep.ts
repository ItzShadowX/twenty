import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleReverifySweep } from 'src/logic-functions/handlers/sweep-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.reverifySweep,
  name: 'reacher-reverify-sweep',
  description:
    'Hourly: retries stuck and failed verifications, re-verifies old results, and verifies never-checked records when backfill is on.',
  timeoutSeconds: 120,
  retryLimit: 0,
  handler: () => handleReverifySweep(),
  cronTriggerSettings: { pattern: '0 * * * *', spreadMs: 60 * 60 * 1000 },
});
