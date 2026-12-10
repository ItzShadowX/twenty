import { isNonEmptyString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';

import { markCompaniesQueued } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import { ENRICH_STAGGER_MS } from 'src/jobs/queue-enrichment';
import { NEWS_SCAN_KEY_PREFIX } from 'src/monitoring/company-news';
import { startPageChecks } from 'src/monitoring/page-checks';
import { getAutomationSettings } from 'src/utils/automation-settings';
import {
  listActiveTrackedPages,
  listDueTrackedPages,
  listRecords,
  quoteFilterValue,
  type TwentyCompanyRecord,
  updateCompany,
} from 'src/utils/crm-client';
import { toErrorMessage } from 'src/utils/run-budget';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_REFRESHES_PER_DAY = 100;
const MAX_PAGE_CHECKS_PER_RUN = 1_000;
const MAX_NEWS_SCANS_PER_DAY = 50;
const NEWS_SCAN_INTERVAL_MS = 7 * DAY_MS;
const STUCK_ENRICHMENT_MS = 2 * 60 * 60 * 1000;
const NEWS_STAGGER_MS = 15_000;

const refreshStaleCompanies = async (now: Date): Promise<number> => {
  const { refreshIntervalDays } = getAutomationSettings();

  if (refreshIntervalDays <= 0) {
    return 0;
  }

  const cutoff = new Date(
    now.getTime() - refreshIntervalDays * DAY_MS,
  ).toISOString();
  const companies = await listRecords<TwentyCompanyRecord>('companies', {
    // A company that failed recently waits a full interval, so broken sites cannot take every daily slot.
    filter: `and(firecrawlLastScrapedAt[lt]:${quoteFilterValue(cutoff)},domainName.primaryLinkUrl[neq]:"",or(firecrawlEnrichmentStatus[is]:NULL,firecrawlEnrichmentStatus[neq]:"FAILED",updatedAt[lt]:${quoteFilterValue(cutoff)}))`,
    orderBy: 'firecrawlLastScrapedAt[AscNullsLast]',
    maxRecords: MAX_REFRESHES_PER_DAY,
  });
  const companyIds = companies
    .filter((company) => isNonEmptyString(company.domainName?.primaryLinkUrl))
    .map((company) => company.id);

  await markCompaniesQueued(companyIds);

  return enqueueBackgroundJobs(
    companyIds.map((companyId) => ({ action: 'enrich' as const, companyId })),
    { staggerMs: ENRICH_STAGGER_MS },
  );
};

const checkDuePages = async (now: Date, workspaceId?: string) => {
  const pages = await listDueTrackedPages(now, MAX_PAGE_CHECKS_PER_RUN);

  if (pages.length === 0) {
    return { started: 0, jobIds: [] as string[], errors: [] as string[] };
  }

  return startPageChecks({ pages, workspaceId });
};

const scanNewsForWatchedCompanies = async (now: Date): Promise<number> => {
  if (!getAutomationSettings().newsMonitoring) {
    return 0;
  }

  const activePages = await listActiveTrackedPages(5_000);
  const companyIds = [
    ...new Set(
      activePages.map((page) => page.companyId).filter(isNonEmptyString),
    ),
  ];
  const dueCompanyIds: string[] = [];

  for (const companyId of companyIds) {
    if (dueCompanyIds.length >= MAX_NEWS_SCANS_PER_DAY) {
      break;
    }

    const lastScan = await kv
      .get<string>(`${NEWS_SCAN_KEY_PREFIX}${companyId}`)
      .catch(() => null);

    if (
      !lastScan ||
      now.getTime() - new Date(lastScan).getTime() >= NEWS_SCAN_INTERVAL_MS
    ) {
      dueCompanyIds.push(companyId);
    }
  }

  return enqueueBackgroundJobs(
    dueCompanyIds.map((companyId) => ({
      action: 'scan-news' as const,
      companyId,
    })),
    { staggerMs: NEWS_STAGGER_MS },
  );
};

// A run killed by a deploy or timeout would otherwise show "Running" forever.
const releaseStuckEnrichments = async (now: Date): Promise<number> => {
  const cutoff = new Date(now.getTime() - STUCK_ENRICHMENT_MS).toISOString();
  const stuck = await listRecords<TwentyCompanyRecord>('companies', {
    filter: `and(firecrawlEnrichmentStatus[in]:["QUEUED","RUNNING"],updatedAt[lt]:${quoteFilterValue(cutoff)})`,
    maxRecords: 500,
  });

  for (const company of stuck) {
    await updateCompany(company.id, {
      firecrawlEnrichmentStatus: 'FAILED',
      firecrawlEnrichmentError:
        'The enrichment run did not finish. Refresh to try again.',
    }).catch(() => undefined);
  }

  return stuck.length;
};

const runStep = async <TResult>(step: () => Promise<TResult>) => {
  try {
    return await step();
  } catch (error) {
    return { error: toErrorMessage(error) };
  }
};

export const runDailyMaintenance = async ({
  workspaceId,
}: {
  workspaceId?: string;
}) => {
  const now = new Date();

  return {
    releasedStuckEnrichments: await runStep(() => releaseStuckEnrichments(now)),
    refreshesQueued: await runStep(() => refreshStaleCompanies(now)),
    pageChecks: await runStep(() => checkDuePages(now, workspaceId)),
    newsScansQueued: await runStep(() => scanNewsForWatchedCompanies(now)),
  };
};

export const queueBackfill = async (maxCompanies = 500) => {
  const companies = await listRecords<TwentyCompanyRecord>('companies', {
    filter:
      'and(firecrawlLastScrapedAt[is]:NULL,domainName.primaryLinkUrl[neq]:"")',
    orderBy: 'createdAt[DescNullsLast]',
    maxRecords: maxCompanies,
  });
  const companyIds = companies
    .filter(
      (company) =>
        isNonEmptyString(company.domainName?.primaryLinkUrl) &&
        company.firecrawlEnrichmentStatus !== 'QUEUED' &&
        company.firecrawlEnrichmentStatus !== 'RUNNING',
    )
    .map((company) => company.id);

  // Each run marks itself as running; marking hundreds of rows queued up front would outlast the request.
  const queued = await enqueueBackgroundJobs(
    companyIds.map((companyId) => ({ action: 'enrich' as const, companyId })),
    { staggerMs: ENRICH_STAGGER_MS },
  );

  return {
    success: true,
    status: 200,
    message:
      queued > 0
        ? `Queued ${queued} compan${queued === 1 ? 'y' : 'ies'} for enrichment.`
        : 'Every company with a domain is already enriched.',
    queued,
  };
};
