import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type CompanySelectionFilter,
  listCompanyIdsPage,
} from 'src/utils/company-selection';
import { updateCompanies } from 'src/utils/crm-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';

export type AuditJobPayload =
  | { action: 'audit'; companyId: string }
  | { action: 'audit-page'; filter: CompanySelectionFilter; after?: string };

const MAX_JOBS_PER_CALL = 200;
const PAGE_JOB_RETRY_LIMIT = 2;

const chunk = <TItem>(items: TItem[], size: number): TItem[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );

export const queueCompanyAudits = async (
  companyIds: string[],
): Promise<number> => {
  const uniqueCompanyIds = [...new Set(companyIds)];
  const { auditsPerMinute } = getLighthouseConfig();

  for (const companyIdsChunk of chunk(uniqueCompanyIds, MAX_JOBS_PER_CALL)) {
    // Mark first: a job that starts right away must not be overwritten by QUEUED.
    await updateCompanies(companyIdsChunk, {
      lighthouseStatus: 'QUEUED',
      lighthouseError: null,
    });

    await enqueueJobs({
      logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.processJob,
      jobs: companyIdsChunk.map((companyId) => ({
        payload: { action: 'audit', companyId },
      })),
      limiter: { max: auditsPerMinute, durationMs: 60_000 },
    });
  }

  return uniqueCompanyIds.length;
};

export const queueAuditPage = async (
  filter: CompanySelectionFilter,
  after?: string,
): Promise<void> => {
  await enqueueJobs({
    logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.processJob,
    jobs: [{ payload: { action: 'audit-page', filter, after } }],
    retryLimit: PAGE_JOB_RETRY_LIMIT,
  });
};

// One page per run. Only listing and queueing the next page may throw, so a retry never queues the next page twice.
export const processAuditPage = async ({
  filter,
  after,
}: {
  filter: CompanySelectionFilter;
  after?: string;
}) => {
  const { companyIds, nextCursor } = await listCompanyIdsPage(filter, after);

  if (nextCursor) {
    await queueAuditPage(filter, nextCursor);
  }

  try {
    const queued = await queueCompanyAudits(companyIds);

    return { outcome: 'audit-page-queued', queued, nextCursor };
  } catch (error) {
    console.error(
      `Lighthouse: could not queue a page of ${companyIds.length} companies`,
      error,
    );

    return { outcome: 'audit-page-failed', queued: 0, nextCursor };
  }
};
