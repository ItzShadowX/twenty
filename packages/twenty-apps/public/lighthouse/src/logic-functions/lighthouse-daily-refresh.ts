import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { queueCompanyAudits } from 'src/jobs/audit-jobs';
import {
  type CompanyRecord,
  listRecords,
  quoteFilterValue,
  updateCompanies,
} from 'src/utils/crm-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REFRESHES_PER_DAY = 200;
// Large selections are paced by the per-minute limit, so only a day-old wait counts as stuck.
const STUCK_AFTER_MS = DAY_MS;

const releaseStuckAudits = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
  const stuck = await listRecords<CompanyRecord>('companies', {
    filter: `and(lighthouseStatus[in]:["QUEUED","RUNNING"],updatedAt[lt]:${quoteFilterValue(cutoff)})`,
    maxRecords: 1_000,
  });

  await updateCompanies(
    stuck.map((company) => company.id),
    {
      lighthouseStatus: 'FAILED',
      lighthouseError: 'The audit did not finish. Run it again.',
    },
  );

  return stuck.length;
};

const refreshStaleAudits = async (now: Date): Promise<number> => {
  const { refreshAfterDays } = getLighthouseConfig();

  if (refreshAfterDays === 0) {
    return 0;
  }

  const cutoff = new Date(
    now.getTime() - refreshAfterDays * DAY_MS,
  ).toISOString();
  const stale = await listRecords<CompanyRecord>('companies', {
    filter: `and(lighthouseStatus[eq]:"COMPLETED",lighthouseAuditedAt[lt]:${quoteFilterValue(cutoff)})`,
    orderBy: 'lighthouseAuditedAt[AscNullsFirst]',
    maxRecords: MAX_REFRESHES_PER_DAY,
  });

  return queueCompanyAudits(stale.map((company) => company.id));
};

const handler = async () => {
  const now = new Date();
  const released = await releaseStuckAudits(now);
  const refreshed = await refreshStaleAudits(now);

  return { released, refreshed };
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.dailyRefresh,
  name: 'lighthouse_daily_refresh',
  description:
    'Re-audits companies whose last Lighthouse audit is older than the refresh interval and releases stuck audits.',
  timeoutSeconds: 120,
  cronTriggerSettings: {
    pattern: '30 3 * * *',
    spreadMs: 2 * 60 * 60 * 1000,
  },
  handler,
});
