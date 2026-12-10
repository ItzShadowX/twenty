import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { runDailyMaintenance } from 'src/jobs/daily-maintenance';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.dailyMaintenance,
  name: 'firecrawl_daily_maintenance',
  description:
    'Refreshes stale company profiles, checks tracked pages that are due, and scans news for watched companies.',
  timeoutSeconds: 300,
  cronTriggerSettings: {
    pattern: '0 4 * * *',
    spreadMs: 2 * 60 * 60 * 1000,
  },
  handler: (_payload: object, context) =>
    runDailyMaintenance({ workspaceId: context.workspaceId }),
});
