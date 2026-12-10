import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleCustomObjectSweep } from 'src/logic-functions/handlers/sweep-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.customObjectSweep,
  name: 'reacher_custom_object_sweep',
  description:
    'Every 5 minutes: finds new and changed records on enabled custom objects and queues their email verification.',
  timeoutSeconds: 300,
  retryLimit: 0,
  handler: (payload: { objectNameSingular?: string }) =>
    handleCustomObjectSweep(payload),
  cronTriggerSettings: { pattern: '*/5 * * * *', spreadMs: 2 * 60 * 1000 },
});
