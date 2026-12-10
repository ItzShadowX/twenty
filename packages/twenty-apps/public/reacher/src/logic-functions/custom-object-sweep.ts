import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handleChangedRecordsSweep } from 'src/logic-functions/handlers/sweep-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.customObjectSweep,
  name: 'reacher_changed_records_sweep',
  description:
    'Every 5 minutes: sets up verification on objects with email fields, then queues new and changed records.',
  timeoutSeconds: 300,
  retryLimit: 0,
  handler: (payload: { objectNameSingular?: string }) =>
    handleChangedRecordsSweep(payload),
  cronTriggerSettings: { pattern: '*/5 * * * *', spreadMs: 2 * 60 * 1000 },
});
