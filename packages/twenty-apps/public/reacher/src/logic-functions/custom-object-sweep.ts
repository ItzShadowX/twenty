import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleCustomObjectSweep } from 'src/logic-functions/handlers/sweep-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.customObjectSweep,
  name: 'reacher-custom-object-sweep',
  description:
    'Every 5 minutes: queues new and changed records on custom objects with email verification turned on.',
  timeoutSeconds: 300,
  retryLimit: 0,
  handler: (payload: { objectNameSingular?: string }) =>
    handleCustomObjectSweep(payload),
  cronTriggerSettings: { pattern: '*/5 * * * *', spreadMs: 2 * 60 * 1000 },
});
