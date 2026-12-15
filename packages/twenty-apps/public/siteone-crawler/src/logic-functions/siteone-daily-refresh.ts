import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { queueCompanyAudits } from 'src/jobs/audit-jobs';
import {
  type CompanyRecord,
  listRecords,
  quoteFilterValue,
  updateAuditRecord,
  updateCompanies,
} from 'src/utils/crm-client';
import { getSiteOneConfig } from 'src/utils/siteone-config';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REFRESHES_PER_DAY = 100;
// Large selections are paced by the per-minute limit, so only a day-old wait counts as stuck.
const STUCK_AFTER_MS = DAY_MS;
const STUCK_MESSAGE = 'The crawl did not finish. Run it again.';

const releaseStuckAudits = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
  const stuck = await listRecords<CompanyRecord>('companies', {
    filter: `and(siteoneStatus[in]:["QUEUED","RUNNING"],updatedAt[lt]:${quoteFilterValue(cutoff)})`,
    maxRecords: 1_000,
  });

  await updateCompanies(
    stuck.map((company) => company.id),
    {
      siteoneStatus: 'FAILED',
      siteoneError: STUCK_MESSAGE,
    },
  );

  const stuckAudits = await listRecords<{ id: string }>('siteoneAudits', {
    filter: `and(status[eq]:"RUNNING",startedAt[lt]:${quoteFilterValue(cutoff)})`,
    maxRecords: 1_000,
  });

  for (const audit of stuckAudits) {
    await updateAuditRecord(audit.id, {
      status: 'FAILED',
      errorMessage: STUCK_MESSAGE,
      completedAt: now.toISOString(),
    });
  }

  return stuck.length;
};

const refreshStaleAudits = async (now: Date): Promise<number> => {
  const { refreshAfterDays } = getSiteOneConfig();

  if (refreshAfterDays === 0) {
    return 0;
  }

  const cutoff = new Date(
    now.getTime() - refreshAfterDays * DAY_MS,
  ).toISOString();
  const stale = await listRecords<CompanyRecord>('companies', {
    filter: `and(siteoneStatus[eq]:"COMPLETED",siteoneCrawledAt[lt]:${quoteFilterValue(cutoff)})`,
    orderBy: 'siteoneCrawledAt[AscNullsFirst]',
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
  name: 'siteone_daily_refresh',
  description:
    'Re-audits companies whose last SiteOne crawl is older than the refresh interval and releases stuck audits.',
  timeoutSeconds: 120,
  cronTriggerSettings: {
    pattern: '0 2 * * *',
    spreadMs: 2 * 60 * 60 * 1000,
  },
  handler,
});
