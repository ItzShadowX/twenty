import { isNonEmptyString } from '@sniptt/guards';
import { createHash, timingSafeEqual } from 'node:crypto';
import { isDefined } from 'twenty-sdk/utils';

import { enrichCompany } from 'src/enrichment/enrich-company';
import {
  type BackgroundJobPayload,
  enqueueBackgroundJobs,
} from 'src/jobs/background-jobs';
import { queueCompanyOperationPage } from 'src/jobs/company-operations';
import {
  claimFirecrawlJob,
  completeFirecrawlJob,
  type FirecrawlJobRecord,
  getFirecrawlJob,
  getWebhookSecret,
  releaseFirecrawlJob,
} from 'src/jobs/firecrawl-job-registry';
import { scanCompanyNews } from 'src/monitoring/company-news';
import {
  failPageCheckJob,
  listTrackedPagesByIds,
  processPageCheckResults,
  startPageChecks,
} from 'src/monitoring/page-checks';
import { handleWatchCompany } from 'src/monitoring/watch-company';
import { type FirecrawlCrawlStatusResponse } from 'src/types/firecrawl.types';
import { updateWebScrapeRecord } from 'src/utils/crm-client';
import {
  firecrawlGetBatchScrapeStatus,
  firecrawlGetCrawlStatus,
} from 'src/utils/firecrawl-client';
import {
  combineCrawledDocumentsMarkdown,
  formatLinksForStorage,
} from 'src/utils/format-helpers';
import { toErrorMessage } from 'src/utils/run-budget';

const MAX_POLL_ATTEMPTS = 60;
const MAX_JOB_AGE_MS = 6 * 60 * 60 * 1000;

// Starts at 20s and backs off to 2 minutes, covering about two hours in 60 polls.
const pollDelayMs = (attempt: number) =>
  Math.min(20_000 * 1.5 ** Math.min(attempt, 6), 120_000);

const isFinished = (status: string | undefined) =>
  status === 'completed' || status === 'failed' || status === 'cancelled';

const readJobStatus = (record: FirecrawlJobRecord) =>
  record.apiType === 'crawl'
    ? firecrawlGetCrawlStatus(record.jobId, 30_000)
    : firecrawlGetBatchScrapeStatus(record.jobId, 30_000);

const finishCrawlJob = async (
  record: FirecrawlJobRecord,
  status: FirecrawlCrawlStatusResponse,
) => {
  if (!record.webScrapeId) {
    return;
  }

  const documents = status.data ?? [];

  await updateWebScrapeRecord(record.webScrapeId, {
    status: status.status === 'completed' ? 'COMPLETED' : 'FAILED',
    markdown: combineCrawledDocumentsMarkdown(documents),
    discoveredLinks: formatLinksForStorage(
      documents.map(
        (document) =>
          document.metadata?.sourceURL ?? document.metadata?.url ?? '',
      ),
    ),
    pageCount: documents.length,
    scrapedAt: new Date().toISOString(),
    summary: `Crawl ${status.status}: ${documents.length} page(s) captured.`,
    ...(status.status === 'completed'
      ? {}
      : { errorMessage: status.error ?? `Crawl ${status.status}.` }),
  });
};

const finishJob = async (
  record: FirecrawlJobRecord,
  status: FirecrawlCrawlStatusResponse,
) => {
  if (record.kind === 'crawl') {
    await finishCrawlJob(record, status);

    return { outcome: 'crawl-finished', status: status.status };
  }

  if (status.status !== 'completed') {
    await failPageCheckJob(
      record,
      status.error ?? `Firecrawl batch ${status.status}.`,
    );

    return { outcome: 'page-check-failed', status: status.status };
  }

  const outcomes = await processPageCheckResults({
    record,
    documents: status.data ?? [],
  });

  return { outcome: 'page-check-finished', ...outcomes };
};

const settleJob = async (jobId: string) => {
  const record = await claimFirecrawlJob(jobId);

  if (!record) {
    return { outcome: 'already-handled' };
  }

  try {
    const status = await readJobStatus(record);

    if (!isFinished(status.status)) {
      await releaseFirecrawlJob(record);

      return { outcome: 'still-running', status: status.status };
    }

    const result = await finishJob(record, status);

    await completeFirecrawlJob(jobId);

    return result;
  } catch (error) {
    await releaseFirecrawlJob(record);
    throw error;
  }
};

const handlePoll = async (jobId: string, attempt: number) => {
  const record = await getFirecrawlJob(jobId);

  if (!record || record.state === 'done') {
    return { outcome: 'already-handled' };
  }

  const result = await settleJob(jobId).catch((error) => ({
    outcome: 'poll-error',
    error: toErrorMessage(error),
  }));

  // A webhook holding the claim may still fail and release it, so keep polling until the record is gone.
  const isClaimedElsewhere =
    result.outcome === 'already-handled' &&
    isDefined(await getFirecrawlJob(jobId));

  if (
    !isClaimedElsewhere &&
    result.outcome !== 'still-running' &&
    result.outcome !== 'poll-error'
  ) {
    return result;
  }

  const isTooOld =
    Date.now() - new Date(record.createdAt).getTime() > MAX_JOB_AGE_MS;

  if (attempt >= MAX_POLL_ATTEMPTS || isTooOld) {
    if (record.kind === 'page-check') {
      await failPageCheckJob(
        record,
        'Firecrawl did not finish the check in time.',
      );
    } else if (record.webScrapeId) {
      await updateWebScrapeRecord(record.webScrapeId, {
        status: 'FAILED',
        errorMessage: 'Firecrawl did not finish the crawl in time.',
      }).catch(() => undefined);
    }

    await completeFirecrawlJob(jobId);

    return { outcome: 'gave-up', attempt };
  }

  await enqueueBackgroundJobs(
    [{ action: 'poll', jobId, attempt: attempt + 1 }],
    {
      delayMs: pollDelayMs(attempt),
    },
  );

  return { ...result, nextAttempt: attempt + 1 };
};

const isSameSecret = (candidate: string, expected: string): boolean =>
  timingSafeEqual(
    createHash('sha256').update(candidate).digest(),
    createHash('sha256').update(expected).digest(),
  );

const handleWebhook = async (payload: {
  jobId: string;
  eventType?: string;
  token?: string;
}) => {
  const secret = await getWebhookSecret();

  if (
    !isNonEmptyString(payload.token) ||
    !isSameSecret(payload.token, secret)
  ) {
    return { outcome: 'rejected', reason: 'Invalid webhook token.' };
  }

  if (
    !payload.eventType?.endsWith('completed') &&
    !payload.eventType?.endsWith('failed')
  ) {
    return { outcome: 'ignored', eventType: payload.eventType };
  }

  return settleJob(payload.jobId);
};

export const processBackgroundJob = async (
  payload: BackgroundJobPayload,
  context: { workspaceId?: string } = {},
): Promise<Record<string, unknown>> => {
  switch (payload.action) {
    case 'enrich': {
      const result = await enrichCompany({ companyId: payload.companyId });

      return {
        outcome: result.success ? 'enriched' : 'enrichment-failed',
        message: result.message,
      };
    }
    case 'check-pages': {
      const pages = await listTrackedPagesByIds(payload.trackedPageIds);
      const result = await startPageChecks({
        pages,
        workspaceId: context.workspaceId,
      });

      return { outcome: 'page-checks-started', ...result };
    }
    case 'scan-news': {
      const result = await scanCompanyNews({ companyId: payload.companyId });

      return {
        outcome: result.success ? 'news-scanned' : 'news-failed',
        message: result.message,
      };
    }
    case 'watch': {
      const result = await handleWatchCompany({
        companyId: payload.companyId,
        watch: payload.watch,
      });

      return {
        outcome: result.success ? 'watch-updated' : 'watch-failed',
        message: result.message,
      };
    }
    case 'company-operation-page':
      return queueCompanyOperationPage(payload);
    case 'poll':
      return handlePoll(payload.jobId, payload.attempt);
    case 'webhook':
      return handleWebhook(payload);
    default:
      return { outcome: 'unknown-action' };
  }
};
