import { markCompaniesQueued } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import { ENRICH_STAGGER_MS } from 'src/jobs/queue-enrichment';
import {
  type CompanySelectionFilter,
  listCompanyIdsPage,
} from 'src/utils/company-selection';

export type CompanyOperation = 'enrich' | 'watch' | 'unwatch';

const STAGGER_MS: Record<CompanyOperation, number> = {
  enrich: ENRICH_STAGGER_MS,
  // Setting up pages can take most of a minute per company.
  watch: 5_000,
  unwatch: 0,
};

const MAX_COMPANIES_MARKED_QUEUED = 50;

export const queueCompanyOperation = async (
  operation: CompanyOperation,
  companyIds: string[],
  delayMs = 0,
): Promise<number> => {
  // Marking every row costs one request each, so large selections only show progress once each run starts.
  if (
    operation === 'enrich' &&
    companyIds.length <= MAX_COMPANIES_MARKED_QUEUED
  ) {
    await markCompaniesQueued(companyIds);
  }

  return enqueueBackgroundJobs(
    companyIds.map((companyId) =>
      operation === 'enrich'
        ? { action: 'enrich' as const, companyId }
        : {
            action: 'watch' as const,
            companyId,
            watch: operation === 'watch',
          },
    ),
    { delayMs, staggerMs: STAGGER_MS[operation] },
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
  const { companyIds, nextCursor } = await listCompanyIdsPage(filter, after);
  const queued = await queueCompanyOperation(operation, companyIds, delayMs);

  if (nextCursor) {
    await enqueueBackgroundJobs([
      {
        action: 'company-operation-page',
        operation,
        filter,
        after: nextCursor,
        delayMs: delayMs + queued * STAGGER_MS[operation],
      },
    ]);
  }

  return { outcome: 'company-operation-page-queued', queued, nextCursor };
};
