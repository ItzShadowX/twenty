import { kv } from 'twenty-sdk/logic-function';

import { markCompaniesQueued } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';

export const ENRICH_STAGGER_MS = 10_000;
const MAX_COMPANIES_MARKED_QUEUED = 50;
const AUTOMATIC_SLOT_KEY = 'firecrawl-automatic-enrichment-next-slot';

// Each trigger run sees one company, so an import is spaced out by handing every run the next free slot.
const reserveAutomaticSlotDelayMs = async (): Promise<number> => {
  try {
    const now = Date.now();
    const nextSlot = (await kv.get<number>(AUTOMATIC_SLOT_KEY)) ?? 0;
    const slot = Math.max(now, nextSlot);

    await kv.set(AUTOMATIC_SLOT_KEY, slot + ENRICH_STAGGER_MS);

    return slot - now;
  } catch {
    return 0;
  }
};

export const queueCompanyEnrichment = async (
  companyIds: string[],
  options: { isAutomatic?: boolean; delayMs?: number } = {},
): Promise<number> => {
  const uniqueCompanyIds = [...new Set(companyIds)];

  if (uniqueCompanyIds.length === 0) {
    return 0;
  }

  // Marking every row costs one request each, so large selections only show progress once each run starts.
  if (uniqueCompanyIds.length <= MAX_COMPANIES_MARKED_QUEUED) {
    await markCompaniesQueued(uniqueCompanyIds);
  }

  const delayMs =
    options.isAutomatic === true
      ? await reserveAutomaticSlotDelayMs()
      : (options.delayMs ?? 0);

  return enqueueBackgroundJobs(
    uniqueCompanyIds.map((companyId) => ({
      action: 'enrich' as const,
      companyId,
    })),
    {
      delayMs,
      staggerMs: uniqueCompanyIds.length > 1 ? ENRICH_STAGGER_MS : 0,
    },
  );
};
