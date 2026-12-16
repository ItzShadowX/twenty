import { kv } from 'twenty-sdk/logic-function';

import { markCompaniesQueued } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import { getEnrichStaggerMs } from 'src/utils/automation-settings';

const MAX_COMPANIES_MARKED_QUEUED = 50;
const AUTOMATIC_SLOT_KEY = 'firecrawl-automatic-enrichment-next-slot';

// Each trigger run sees one company, so an import is spaced out by handing every run the next free slot.
const reserveAutomaticSlotDelayMs = async (
  staggerMs: number,
): Promise<number> => {
  if (staggerMs === 0) {
    return 0;
  }

  try {
    const now = Date.now();
    const nextSlot = (await kv.get<number>(AUTOMATIC_SLOT_KEY)) ?? 0;
    const slot = Math.max(now, nextSlot);

    await kv.set(AUTOMATIC_SLOT_KEY, slot + staggerMs);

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

  const staggerMs = getEnrichStaggerMs();
  const delayMs =
    options.isAutomatic === true
      ? await reserveAutomaticSlotDelayMs(staggerMs)
      : (options.delayMs ?? 0);

  return enqueueBackgroundJobs(
    uniqueCompanyIds.map((companyId) => ({
      action: 'enrich' as const,
      companyId,
    })),
    {
      delayMs,
      staggerMs: uniqueCompanyIds.length > 1 ? staggerMs : 0,
    },
  );
};
