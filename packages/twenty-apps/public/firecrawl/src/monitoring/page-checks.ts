import { isNonEmptyString } from '@sniptt/guards';

import {
  getExtractedNumber,
  parseExtraction,
} from 'src/extraction/extraction-schema';
import { CAREERS_SCHEMA } from 'src/extraction/extraction-schemas';
import {
  buildJsonFormat,
  extractFromText,
  resolvePreferredEngine,
} from 'src/extraction/structured-extraction';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import {
  buildFirecrawlWebhook,
  type FirecrawlJobRecord,
  registerFirecrawlJob,
} from 'src/jobs/firecrawl-job-registry';
import {
  diffContent,
  formatDiffForReview,
  hashContent,
  MAX_SNAPSHOT_LENGTH,
  normalizeForComparison,
} from 'src/monitoring/content-diff';
import { type ChangeJudgement, judgeChange } from 'src/monitoring/judge-change';
import { recordSignal } from 'src/monitoring/record-signal';
import {
  type CheckFrequency,
  type FirecrawlDocument,
  type TrackedPageType,
} from 'src/types/firecrawl.types';
import {
  getCompanyById,
  listRecords,
  quoteFilterValue,
  type TrackedPageRecord,
  type TwentyCompanyRecord,
  updateCompany,
  updateTrackedPage,
} from 'src/utils/crm-client';
import {
  firecrawlStartBatchScrape,
  normalizeTargetUrl,
} from 'src/utils/firecrawl-client';
import { truncateText } from 'src/utils/format-helpers';
import { toErrorMessage } from 'src/utils/run-budget';

const DAY_MS = 24 * 60 * 60 * 1000;
const FREQUENCY_MS: Record<CheckFrequency, number> = {
  DAILY: DAY_MS,
  WEEKLY: 7 * DAY_MS,
  MONTHLY: 30 * DAY_MS,
};
const IN_FLIGHT_GRACE_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = DAY_MS;
const BATCH_SIZE = 100;
export const FIRST_POLL_DELAY_MS = 20_000;

const comparableUrl = (url: string): string => {
  try {
    const parsed = new URL(normalizeTargetUrl(url));

    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
};

const nextCheckAt = (
  frequency: CheckFrequency | null | undefined,
  from: Date,
) =>
  new Date(from.getTime() + FREQUENCY_MS[frequency ?? 'WEEKLY']).toISOString();

const chunk = <TItem>(items: TItem[], size: number): TItem[][] => {
  const chunks: TItem[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
};

export const listTrackedPagesByIds = async (
  trackedPageIds: string[],
): Promise<TrackedPageRecord[]> => {
  const pages: TrackedPageRecord[] = [];

  for (const ids of chunk(trackedPageIds, 50)) {
    pages.push(
      ...(await listRecords<TrackedPageRecord>('firecrawlTrackedPages', {
        filter: `id[in]:[${ids.map(quoteFilterValue).join(',')}]`,
        maxRecords: ids.length,
      })),
    );
  }

  return pages;
};

export const startPageChecks = async ({
  pages,
  workspaceId,
}: {
  pages: TrackedPageRecord[];
  workspaceId?: string;
}): Promise<{ started: number; jobIds: string[]; errors: string[] }> => {
  const checkable = pages.filter(
    (page) => page.isActive && isNonEmptyString(page.url),
  );
  const careersPages = checkable.filter((page) => page.pageType === 'CAREERS');
  const otherPages = checkable.filter((page) => page.pageType !== 'CAREERS');
  const withCareersJson = (await resolvePreferredEngine()) === 'firecrawl';
  const webhook = await buildFirecrawlWebhook(workspaceId);
  const jobIds: string[] = [];
  const errors: string[] = [];
  const now = new Date();
  const groups = [
    ...chunk(careersPages, BATCH_SIZE).map((group) => ({
      group,
      careers: true,
    })),
    ...chunk(otherPages, BATCH_SIZE).map((group) => ({
      group,
      careers: false,
    })),
  ];

  for (const { group, careers } of groups) {
    // Pushing the next check out keeps tomorrow's sweep from starting a duplicate while this runs.
    for (const page of group) {
      await updateTrackedPage(page.id, {
        nextCheckAt: new Date(now.getTime() + IN_FLIGHT_GRACE_MS).toISOString(),
      }).catch(() => undefined);
    }

    try {
      const response = await firecrawlStartBatchScrape({
        urls: group.map((page) => page.url as string),
        onlyMainContent: true,
        jsonFormat:
          careers && withCareersJson
            ? buildJsonFormat(CAREERS_SCHEMA)
            : undefined,
        webhook,
      });

      if (!response.success || !response.id) {
        throw new Error(
          response.error ?? 'Firecrawl did not return a batch job ID.',
        );
      }

      await registerFirecrawlJob({
        jobId: response.id,
        kind: 'page-check',
        apiType: 'batch',
        trackedPageIds: group.map((page) => page.id),
        withCareersJson: careers && withCareersJson,
      });
      await enqueueBackgroundJobs(
        [{ action: 'poll', jobId: response.id, attempt: 1 }],
        {
          delayMs: FIRST_POLL_DELAY_MS,
        },
      );
      jobIds.push(response.id);
    } catch (error) {
      const message = toErrorMessage(error);

      errors.push(message);

      for (const page of group) {
        await updateTrackedPage(page.id, {
          checkStatus: 'ERROR',
          lastError: truncateText(message, 500),
          lastCheckedAt: now.toISOString(),
          nextCheckAt: new Date(
            now.getTime() + RETRY_AFTER_ERROR_MS,
          ).toISOString(),
        }).catch(() => undefined);
      }
    }
  }

  return {
    started:
      groups.reduce((total, { group }) => total + group.length, 0) -
      errors.length,
    jobIds,
    errors,
  };
};

type CompanyCache = Map<string, TwentyCompanyRecord | null>;

const loadCompany = async (
  companyId: string | null | undefined,
  cache: CompanyCache,
): Promise<TwentyCompanyRecord | null> => {
  if (!companyId) {
    return null;
  }

  if (!cache.has(companyId)) {
    cache.set(companyId, await getCompanyById(companyId).catch(() => null));
  }

  return cache.get(companyId) ?? null;
};

const judgeHiringChange = ({
  companyName,
  previous,
  current,
}: {
  companyName: string;
  previous: number;
  current: number;
}): ChangeJudgement => {
  const delta = current - previous;
  const threshold = Math.max(2, Math.ceil(previous * 0.2));
  const meaningful = Math.abs(delta) >= threshold;
  const isGrowth = delta > 0;

  return {
    meaningful,
    signalType: 'HIRING_CHANGE',
    importance:
      isGrowth && (delta >= 5 || delta >= previous * 0.5) ? 'HIGH' : 'MEDIUM',
    title: truncateText(
      `${companyName} ${isGrowth ? 'is hiring more' : 'has fewer open roles'}: ${previous} → ${current}`,
      200,
    ),
    summary: `Open roles on the careers page went from ${previous} to ${current} (${isGrowth ? '+' : ''}${delta}).`,
    judgedBy: 'rules',
  };
};

const readOpenRoles = async ({
  document,
  withCareersJson,
  normalized,
  url,
}: {
  document: FirecrawlDocument;
  withCareersJson: boolean;
  normalized: string;
  url: string;
}): Promise<number | undefined> => {
  if (withCareersJson) {
    const fromJson = getExtractedNumber(
      parseExtraction(CAREERS_SCHEMA, document.json),
      'openRoleCount',
    );

    if (fromJson !== undefined) {
      return fromJson;
    }
  }

  const { extracted } = await extractFromText({
    text: normalized,
    schema: CAREERS_SCHEMA,
    context: `Careers page: ${url}`,
  });

  return getExtractedNumber(extracted, 'openRoleCount');
};

export type PageCheckOutcome =
  | 'error'
  | 'baseline'
  | 'unchanged'
  | 'minor-change'
  | 'signal'
  | 'no-signal';

export const processPageCheck = async ({
  page,
  document,
  withCareersJson,
  companyCache,
}: {
  page: TrackedPageRecord;
  document: FirecrawlDocument | undefined;
  withCareersJson: boolean;
  companyCache: CompanyCache;
}): Promise<PageCheckOutcome> => {
  const now = new Date();
  const statusCode = document?.metadata?.statusCode;

  if (
    !document?.markdown?.trim() ||
    (typeof statusCode === 'number' && statusCode >= 400)
  ) {
    await updateTrackedPage(page.id, {
      checkStatus: 'ERROR',
      lastError: document
        ? `The page answered with HTTP ${statusCode ?? 'error'} or no content.`
        : 'Firecrawl returned no result for this page.',
      lastCheckedAt: now.toISOString(),
      nextCheckAt: new Date(now.getTime() + RETRY_AFTER_ERROR_MS).toISOString(),
    });

    return 'error';
  }

  const normalized = normalizeForComparison(document.markdown);
  const contentHash = await hashContent(normalized);
  const patch: Record<string, unknown> = {
    checkStatus: 'OK',
    lastError: '',
    lastCheckedAt: now.toISOString(),
    nextCheckAt: nextCheckAt(page.checkFrequency, now),
  };
  const company = await loadCompany(page.companyId, companyCache);
  const companyName = company?.name ?? 'Company';
  const pageType: TrackedPageType = page.pageType ?? 'OTHER';
  const isBaseline = !isNonEmptyString(page.contentHash);

  if (!isBaseline && contentHash === page.contentHash) {
    await updateTrackedPage(page.id, patch);

    return 'unchanged';
  }

  patch.contentHash = contentHash;
  patch.snapshot = normalized.slice(0, MAX_SNAPSHOT_LENGTH);

  const diff = isBaseline ? null : diffContent(page.snapshot ?? '', normalized);

  if (diff?.isTrivial) {
    await updateTrackedPage(page.id, patch);

    return 'minor-change';
  }

  let judgement: ChangeJudgement | null = null;
  let isOpenRoleCountUnchanged = false;

  if (pageType === 'CAREERS' && company) {
    const openRoles = await readOpenRoles({
      document,
      withCareersJson,
      normalized,
      url: page.url ?? '',
    }).catch(() => undefined);

    if (openRoles !== undefined) {
      const previous = company.firecrawlOpenRoles;

      await updateCompany(company.id, { firecrawlOpenRoles: openRoles }).catch(
        () => undefined,
      );
      company.firecrawlOpenRoles = openRoles;

      if (
        !isBaseline &&
        typeof previous === 'number' &&
        previous !== openRoles
      ) {
        judgement = judgeHiringChange({
          companyName,
          previous,
          current: openRoles,
        });
      } else {
        // Roles swapped for others at the same count are churn, not a hiring signal.
        isOpenRoleCountUnchanged = true;
      }
    }
  }

  if (isBaseline || !diff) {
    await updateTrackedPage(page.id, patch);

    return 'baseline';
  }

  if (isOpenRoleCountUnchanged) {
    await updateTrackedPage(page.id, patch);

    return 'no-signal';
  }

  judgement ??= await judgeChange({
    pageType,
    url: page.url ?? '',
    companyName,
    diff,
  });

  if (judgement.meaningful && page.companyId) {
    await recordSignal({
      companyId: page.companyId,
      title: judgement.title,
      signalType: judgement.signalType,
      importance: judgement.importance,
      summary: judgement.summary,
      details: formatDiffForReview(diff, 15_000),
      sourceUrl: page.url ?? undefined,
      trackedPageId: page.id,
    });

    patch.lastChangedAt = now.toISOString();
    patch.lastChangeSummary = truncateText(judgement.summary, 1_000);
    patch.changeCount = (page.changeCount ?? 0) + 1;
  }

  await updateTrackedPage(page.id, patch);

  return judgement.meaningful ? 'signal' : 'no-signal';
};

export const processPageCheckResults = async ({
  record,
  documents,
}: {
  record: FirecrawlJobRecord;
  documents: FirecrawlDocument[];
}): Promise<Record<PageCheckOutcome, number>> => {
  const pages = await listTrackedPagesByIds(record.trackedPageIds ?? []);
  const documentsByUrl = new Map<string, FirecrawlDocument>();

  for (const document of documents) {
    const sourceUrl = document.metadata?.sourceURL ?? document.metadata?.url;

    if (isNonEmptyString(sourceUrl)) {
      documentsByUrl.set(comparableUrl(sourceUrl), document);
    }
  }

  const outcomes: Record<PageCheckOutcome, number> = {
    error: 0,
    baseline: 0,
    unchanged: 0,
    'minor-change': 0,
    signal: 0,
    'no-signal': 0,
  };
  const companyCache: CompanyCache = new Map();

  for (const page of pages) {
    try {
      const outcome = await processPageCheck({
        page,
        document: documentsByUrl.get(comparableUrl(page.url ?? '')),
        withCareersJson: record.withCareersJson === true,
        companyCache,
      });

      outcomes[outcome] += 1;
    } catch (error) {
      outcomes.error += 1;
      await updateTrackedPage(page.id, {
        checkStatus: 'ERROR',
        lastError: truncateText(toErrorMessage(error), 500),
        lastCheckedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }
  }

  return outcomes;
};

export const failPageCheckJob = async (
  record: FirecrawlJobRecord,
  reason: string,
) => {
  const now = new Date();

  for (const trackedPageId of record.trackedPageIds ?? []) {
    await updateTrackedPage(trackedPageId, {
      checkStatus: 'ERROR',
      lastError: truncateText(reason, 500),
      lastCheckedAt: now.toISOString(),
      nextCheckAt: new Date(now.getTime() + RETRY_AFTER_ERROR_MS).toISOString(),
    }).catch(() => undefined);
  }
};
