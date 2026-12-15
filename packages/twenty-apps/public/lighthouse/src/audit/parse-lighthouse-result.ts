import { isNonEmptyString, isNumber } from '@sniptt/guards';

import {
  type AuditStrategy,
  type FieldDataCategory,
} from 'src/constants/select-options';
import {
  type AuditSummary,
  type CategoryScores,
  type CruxLoadingExperience,
  type FailedCheck,
  type FieldData,
  type LabMetrics,
  type LighthouseAuditResult,
  type LighthouseCategory,
  type LighthouseResult,
  type Opportunity,
  type PageSpeedResponse,
} from 'src/types/lighthouse.types';

const MAX_OPPORTUNITIES = 8;
const MAX_FAILED_CHECKS = 10;
const OPPORTUNITY_GROUPS = new Set([
  'insights',
  'diagnostics',
  'load-opportunities',
]);
const PASSING_SCORE = 0.9;

const CATEGORY_IDS = {
  performance: 'performance',
  accessibility: 'accessibility',
  bestPractices: 'best-practices',
  seo: 'seo',
} as const;

const FIELD_DATA_CATEGORIES: Record<string, FieldDataCategory> = {
  FAST: 'FAST',
  AVERAGE: 'AVERAGE',
  SLOW: 'SLOW',
};

export class LighthouseRunError extends Error {}

const toScore = (category: LighthouseCategory | undefined): number | null =>
  isNumber(category?.score) ? Math.round(category.score * 100) : null;

const readNumericValue = (
  audit: LighthouseAuditResult | undefined,
): number | null =>
  isNumber(audit?.numericValue) && Number.isFinite(audit.numericValue)
    ? audit.numericValue
    : null;

const readSavingsMs = (audit: LighthouseAuditResult): number => {
  const metricSavings = Object.values(audit.metricSavings ?? {}).filter(
    isNumber,
  );
  const overall = audit.details?.overallSavingsMs;

  return Math.round(
    Math.max(0, ...metricSavings, isNumber(overall) ? overall : 0),
  );
};

const isScoredAndFailing = (audit: LighthouseAuditResult | undefined) =>
  audit !== undefined &&
  isNumber(audit.score) &&
  audit.scoreDisplayMode !== 'informative' &&
  audit.scoreDisplayMode !== 'notApplicable' &&
  audit.scoreDisplayMode !== 'manual';

// Lighthouse marks inline code with backticks and links with markdown, neither renders in a CRM text field.
export const cleanAuditTitle = (title: string): string =>
  title
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`/g, '')
    .trim();

const collectOpportunities = (result: LighthouseResult): Opportunity[] => {
  const performanceRefs = result.categories?.performance?.auditRefs ?? [];
  const opportunities: Opportunity[] = [];

  for (const ref of performanceRefs) {
    if (!OPPORTUNITY_GROUPS.has(ref.group ?? '')) {
      continue;
    }

    const audit = result.audits?.[ref.id];

    if (
      !isScoredAndFailing(audit) ||
      audit === undefined ||
      (audit.score ?? 1) >= PASSING_SCORE
    ) {
      continue;
    }

    const savingsMs = readSavingsMs(audit);
    const savingsBytes = Math.round(audit.details?.overallSavingsBytes ?? 0);

    if (
      !isNonEmptyString(audit.displayValue) &&
      savingsMs === 0 &&
      savingsBytes === 0
    ) {
      continue;
    }

    opportunities.push({
      id: audit.id,
      title: cleanAuditTitle(audit.title ?? audit.id),
      displayValue: isNonEmptyString(audit.displayValue)
        ? audit.displayValue
        : undefined,
      savingsMs,
      savingsBytes,
    });
  }

  return opportunities
    .sort(
      (first, second) =>
        second.savingsMs - first.savingsMs ||
        second.savingsBytes - first.savingsBytes,
    )
    .slice(0, MAX_OPPORTUNITIES);
};

const collectFailedChecks = (
  result: LighthouseResult,
  categoryId: string,
): FailedCheck[] =>
  (result.categories?.[categoryId]?.auditRefs ?? [])
    .filter((ref) => ref.group !== 'hidden')
    .map((ref) => ({ ref, audit: result.audits?.[ref.id] }))
    .filter(
      ({ audit }) =>
        isScoredAndFailing(audit) &&
        audit !== undefined &&
        (audit.score ?? 1) < 1,
    )
    .sort((first, second) => (second.ref.weight ?? 0) - (first.ref.weight ?? 0))
    .slice(0, MAX_FAILED_CHECKS)
    .map(({ ref, audit }) => ({
      id: ref.id,
      title: cleanAuditTitle(audit?.title ?? ref.id),
    }));

const readCruxPercentile = (
  loadingExperience: CruxLoadingExperience | undefined,
  metricKey: string,
): number | null => {
  const percentile = loadingExperience?.metrics?.[metricKey]?.percentile;

  return isNumber(percentile) ? percentile : null;
};

const readFieldData = (
  loadingExperience: CruxLoadingExperience | undefined,
): FieldData => {
  const rawCls = readCruxPercentile(
    loadingExperience,
    'CUMULATIVE_LAYOUT_SHIFT_SCORE',
  );

  return {
    category:
      FIELD_DATA_CATEGORIES[loadingExperience?.overall_category ?? ''] ??
      'NO_DATA',
    lcpMs: readCruxPercentile(loadingExperience, 'LARGEST_CONTENTFUL_PAINT_MS'),
    inpMs: readCruxPercentile(loadingExperience, 'INTERACTION_TO_NEXT_PAINT'),
    // CrUX reports CLS multiplied by 100.
    cls: rawCls === null ? null : rawCls / 100,
  };
};

const readMetrics = (result: LighthouseResult): LabMetrics => ({
  lcpMs: readNumericValue(result.audits?.['largest-contentful-paint']),
  fcpMs: readNumericValue(result.audits?.['first-contentful-paint']),
  tbtMs: readNumericValue(result.audits?.['total-blocking-time']),
  cls: readNumericValue(result.audits?.['cumulative-layout-shift']),
  speedIndexMs: readNumericValue(result.audits?.['speed-index']),
});

const readScores = (result: LighthouseResult): CategoryScores => ({
  performance: toScore(result.categories?.[CATEGORY_IDS.performance]),
  accessibility: toScore(result.categories?.[CATEGORY_IDS.accessibility]),
  bestPractices: toScore(result.categories?.[CATEGORY_IDS.bestPractices]),
  seo: toScore(result.categories?.[CATEGORY_IDS.seo]),
});

const describeRuntimeError = (
  code: string | undefined,
  message: string | undefined,
) => {
  switch (code) {
    case 'FAILED_DOCUMENT_REQUEST':
    case 'ERRORED_DOCUMENT_REQUEST':
    case 'DNS_FAILURE':
      return 'The website could not be loaded. Check that the company domain is correct and the site is online.';
    case 'NO_FCP':
    case 'NO_LCP':
      return 'The page did not render any content during the audit.';
    case 'PAGE_HUNG':
      return 'The page kept loading and never finished.';
    default:
      return isNonEmptyString(message)
        ? message
        : `Lighthouse failed (${code ?? 'unknown error'}).`;
  }
};

export const parseLighthouseResponse = ({
  response,
  requestedUrl,
  strategy,
  now = new Date(),
}: {
  response: PageSpeedResponse | LighthouseResult;
  requestedUrl: string;
  strategy: AuditStrategy;
  now?: Date;
}): AuditSummary => {
  const isPageSpeedResponse = 'lighthouseResult' in response;
  const result: LighthouseResult | undefined = isPageSpeedResponse
    ? (response as PageSpeedResponse).lighthouseResult
    : (response as LighthouseResult);
  const loadingExperience = isPageSpeedResponse
    ? (response as PageSpeedResponse).loadingExperience
    : undefined;

  if (!result || !result.categories) {
    throw new LighthouseRunError('Lighthouse returned no results.');
  }

  if (
    isNonEmptyString(result.runtimeError?.code) &&
    result.runtimeError.code !== 'NO_ERROR'
  ) {
    throw new LighthouseRunError(
      describeRuntimeError(
        result.runtimeError.code,
        result.runtimeError.message,
      ),
    );
  }

  const scores = readScores(result);

  if (Object.values(scores).every((score) => score === null)) {
    throw new LighthouseRunError('Lighthouse could not score the page.');
  }

  return {
    requestedUrl,
    finalUrl: result.finalDisplayedUrl ?? result.finalUrl ?? requestedUrl,
    strategy,
    lighthouseVersion: result.lighthouseVersion ?? null,
    auditedAt: isNonEmptyString(result.fetchTime)
      ? result.fetchTime
      : now.toISOString(),
    scores,
    metrics: readMetrics(result),
    findings: {
      opportunities: collectOpportunities(result),
      failedChecks: {
        accessibility: collectFailedChecks(result, CATEGORY_IDS.accessibility),
        bestPractices: collectFailedChecks(result, CATEGORY_IDS.bestPractices),
        seo: collectFailedChecks(result, CATEGORY_IDS.seo),
      },
      fieldData: readFieldData(loadingExperience),
      runWarnings: (result.runWarnings ?? [])
        .filter(isNonEmptyString)
        .slice(0, 5),
    },
  };
};
