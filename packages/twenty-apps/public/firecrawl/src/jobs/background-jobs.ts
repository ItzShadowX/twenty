import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { type CompanyOperation } from 'src/jobs/company-operations';
import { type CompanySelectionFilter } from 'src/utils/company-selection';

export type BackgroundJobPayload =
  | { action: 'enrich'; companyId: string }
  | { action: 'check-pages'; trackedPageIds: string[] }
  | { action: 'scan-news'; companyId: string }
  | { action: 'watch'; companyId: string; watch: boolean }
  | {
      action: 'company-operation-page';
      operation: CompanyOperation;
      filter: CompanySelectionFilter;
      after?: string;
      delayMs: number;
    }
  | { action: 'poll'; jobId: string; attempt: number }
  | { action: 'webhook'; jobId: string; eventType?: string; token?: string };

const MAX_PAYLOADS_PER_CALL = 100;
const STAGGER_GROUP_SIZE = 10;

export const enqueueBackgroundJobs = async (
  payloads: BackgroundJobPayload[],
  options: { delayMs?: number; staggerMs?: number; retryLimit?: number } = {},
): Promise<number> => {
  if (payloads.length === 0) {
    return 0;
  }

  const baseDelayMs = options.delayMs ?? 0;
  const staggerMs = options.staggerMs ?? 0;
  const retryLimit = options.retryLimit ?? 0;

  if (staggerMs === 0) {
    for (
      let index = 0;
      index < payloads.length;
      index += MAX_PAYLOADS_PER_CALL
    ) {
      await enqueueJobs({
        logicFunctionUniversalIdentifier:
          LOGIC_FUNCTION_IDS.processFirecrawlJob,
        payloads: payloads.slice(index, index + MAX_PAYLOADS_PER_CALL),
        retryLimit,
        delayMs: baseDelayMs > 0 ? baseDelayMs : undefined,
      });
    }

    return payloads.length;
  }

  // Groups share a delay so a large selection is spread out without one queue call per company.
  for (let index = 0; index < payloads.length; index += STAGGER_GROUP_SIZE) {
    await enqueueJobs({
      logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.processFirecrawlJob,
      payloads: payloads.slice(index, index + STAGGER_GROUP_SIZE),
      retryLimit,
      delayMs: baseDelayMs + index * staggerMs || undefined,
    });
  }

  return payloads.length;
};
