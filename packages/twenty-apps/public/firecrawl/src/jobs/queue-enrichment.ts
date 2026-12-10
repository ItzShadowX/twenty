import { markCompaniesQueued } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';

export const ENRICH_STAGGER_MS = 10_000;
const MAX_COMPANIES_MARKED_QUEUED = 50;

export const queueCompanyEnrichment = async (
  companyIds: string[],
): Promise<number> => {
  const uniqueCompanyIds = [...new Set(companyIds)];

  if (uniqueCompanyIds.length === 0) {
    return 0;
  }

  // Marking every row costs one request each, so large selections only show progress once each run starts.
  if (uniqueCompanyIds.length <= MAX_COMPANIES_MARKED_QUEUED) {
    await markCompaniesQueued(uniqueCompanyIds);
  }

  return enqueueBackgroundJobs(
    uniqueCompanyIds.map((companyId) => ({
      action: 'enrich' as const,
      companyId,
    })),
    { staggerMs: uniqueCompanyIds.length > 1 ? ENRICH_STAGGER_MS : 0 },
  );
};
