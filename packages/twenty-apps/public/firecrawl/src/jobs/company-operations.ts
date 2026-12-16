import {
  type BackgroundJobPayload,
  enqueueBackgroundJobs,
} from 'src/jobs/background-jobs';
import { queueCompanyEnrichment } from 'src/jobs/queue-enrichment';
import { getStaggerMs } from 'src/utils/automation-settings';
import {
  type CompanySelectionFilter,
  listCompanyIdsPage,
} from 'src/utils/company-selection';

export type CompanyOperation = 'enrich' | 'watch' | 'unwatch';

const getOperationStaggerMs = (operation: CompanyOperation): number => {
  switch (operation) {
    case 'enrich':
      return getStaggerMs('enrichmentsPerMinute');
    case 'watch':
      return getStaggerMs('watchSetupsPerMinute');
    case 'unwatch':
      return 0;
  }
};

// The job queue rejects delays past 7 days, so a page whose turn is further out waits in steps.
const MAX_PAGE_SCHEDULE_AHEAD_MS = 24 * 60 * 60 * 1000;
const PAGE_JOB_RETRY_LIMIT = 2;

export const enqueueCompanyOperationPage = (
  payload: Omit<
    Extract<BackgroundJobPayload, { action: 'company-operation-page' }>,
    'action'
  >,
  enqueueDelayMs = 0,
) =>
  enqueueBackgroundJobs([{ action: 'company-operation-page', ...payload }], {
    delayMs: enqueueDelayMs,
    retryLimit: PAGE_JOB_RETRY_LIMIT,
  });

export const queueCompanyOperation = async (
  operation: CompanyOperation,
  companyIds: string[],
  delayMs = 0,
): Promise<number> => {
  if (operation === 'enrich') {
    return queueCompanyEnrichment(companyIds, { delayMs });
  }

  return enqueueBackgroundJobs(
    companyIds.map((companyId) => ({
      action: 'watch' as const,
      companyId,
      watch: operation === 'watch',
    })),
    { delayMs, staggerMs: getOperationStaggerMs(operation) },
  );
};

// One page per run, then the job queues itself for the next page, so selections of any size fit the run timeout.
export const queueCompanyOperationPage = async ({
  operation,
  filter,
  after,
  delayMs,
}: {
  operation: CompanyOperation;
  filter: CompanySelectionFilter;
  after?: string;
  delayMs: number;
}) => {
  if (delayMs > MAX_PAGE_SCHEDULE_AHEAD_MS) {
    await enqueueCompanyOperationPage(
      {
        operation,
        filter,
        after,
        delayMs: delayMs - MAX_PAGE_SCHEDULE_AHEAD_MS,
      },
      MAX_PAGE_SCHEDULE_AHEAD_MS,
    );

    return { outcome: 'company-operation-page-deferred', queued: 0 };
  }

  const { companyIds, nextCursor } = await listCompanyIdsPage(filter, after);

  // The next page is queued before this page's work so a retry never runs a page's work twice.
  if (nextCursor) {
    await enqueueCompanyOperationPage({
      operation,
      filter,
      after: nextCursor,
      delayMs: delayMs + companyIds.length * getOperationStaggerMs(operation),
    });
  }

  try {
    const queued = await queueCompanyOperation(operation, companyIds, delayMs);

    return { outcome: 'company-operation-page-queued', queued, nextCursor };
  } catch (error) {
    console.error(
      `Firecrawl ${operation}: could not queue a page of ${companyIds.length} companies`,
      error,
    );

    return { outcome: 'company-operation-page-failed', queued: 0, nextCursor };
  }
};
