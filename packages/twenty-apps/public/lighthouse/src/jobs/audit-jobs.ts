import { enqueueJobs } from 'twenty-sdk/logic-function';

import { auditCompany, toErrorMessage } from 'src/audit/audit-company';
import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type CompanySelectionFilter,
  listCompanyIdsPage,
} from 'src/utils/company-selection';
import { updateCompanies, updateCompany } from 'src/utils/crm-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';

export type AuditJobPayload =
  | { action: 'audit'; companyId: string; attempt?: number }
  | { action: 'audit-page'; filter: CompanySelectionFilter; after?: string };

const MAX_JOBS_PER_CALL = 200;
const PAGE_JOB_RETRY_LIMIT = 2;
const RETRY_DELAY_MS = 5 * 60_000;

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

    try {
      await enqueueJobs({
        logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.processJob,
        jobs: companyIdsChunk.map((companyId) => ({
          payload: { action: 'audit', companyId },
        })),
        ...(auditsPerMinute > 0
          ? { limiter: { max: auditsPerMinute, durationMs: 60_000 } }
          : {}),
      });
    } catch (error) {
      await updateCompanies(companyIdsChunk, {
        lighthouseStatus: 'FAILED',
        lighthouseError: `The audit could not be queued: ${toErrorMessage(error)}`,
      }).catch(() => undefined);

      throw error;
    }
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

export const processAuditJob = async ({
  companyId,
  attempt = 1,
}: {
  companyId: string;
  attempt?: number;
}) => {
  const result = await auditCompany({
    companyId,
    canRetry: attempt < getLighthouseConfig().auditAttempts,
  });

  if (result.success) {
    return { outcome: 'audited', message: result.message };
  }

  if (!result.willRetry) {
    return { outcome: 'audit-failed', message: result.message };
  }

  try {
    await enqueueJobs({
      logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.processJob,
      jobs: [{ payload: { action: 'audit', companyId, attempt: attempt + 1 } }],
      delayMs: RETRY_DELAY_MS * attempt,
    });

    return { outcome: 'audit-retry-queued', message: result.message, attempt };
  } catch (error) {
    const message = `${result.message} The retry could not be queued: ${toErrorMessage(error)}`;

    await updateCompany(companyId, {
      lighthouseStatus: 'FAILED',
      lighthouseError: message,
    }).catch(() => undefined);

    return { outcome: 'audit-failed', message };
  }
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
