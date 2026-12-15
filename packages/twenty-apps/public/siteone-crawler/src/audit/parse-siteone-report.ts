import { isNonEmptyString, isNumber } from '@sniptt/guards';

import {
  type CategoryResult,
  type Fix,
  type LinkIssue,
  type ScoreCategoryKey,
  type SecurityFinding,
  type SeoPageIssue,
  type SiteAuditSummary,
  type SiteOneReport,
  type SiteOneTable,
  type SlowPage,
  type SummaryIssue,
} from 'src/types/siteone.types';

const MAX_FIXES = 10;
const MAX_LISTED_LINKS = 20;
const MAX_SEO_PAGES = 20;
const MAX_SLOW_PAGES = 5;
const SLOW_PAGE_SECONDS = 1;
const MAX_TITLE_LENGTH = 60;
const BLOCKED_STATUSES = ['403', '429', '401'];

const CATEGORY_KEYS: Record<string, ScoreCategoryKey> = {
  performance: 'performance',
  seo: 'seo',
  security: 'security',
  accessibility: 'accessibility',
  'best-practices': 'bestPractices',
  bestPractices: 'bestPractices',
};

const CATEGORY_NAMES: Record<ScoreCategoryKey, string> = {
  performance: 'Performance',
  seo: 'SEO',
  security: 'Security',
  accessibility: 'Accessibility',
  bestPractices: 'Best practices',
};

// Skipped and external URLs are links to other domains the crawler did not follow, not problems on the site.
const IGNORED_SUMMARY_CODES = new Set(['skipped', 'external-urls']);

export class SiteOneReportError extends Error {}

const readRows = (table: SiteOneTable | undefined) => table?.rows ?? [];

const readTotal = (table: SiteOneTable | undefined) =>
  isNumber(table?.totalRows) ? table.totalRows : readRows(table).length;

const toNumber = (value: string | undefined): number | null => {
  const parsed = Number(value);

  return isNonEmptyString(value) && Number.isFinite(parsed) ? parsed : null;
};

const roundScore = (score: number | undefined) =>
  isNumber(score) ? Math.round(score * 10) / 10 : null;

const sumStatuses = (
  countByStatus: Record<string, number> | undefined,
  min: number,
  max: number,
) =>
  Object.entries(countByStatus ?? {}).reduce(
    (total, [status, count]) =>
      Number(status) >= min && Number(status) <= max ? total + count : total,
    0,
  );

const readCategories = (report: SiteOneReport): CategoryResult[] =>
  (report.qualityScores?.categories ?? [])
    .map((category) => {
      const key = CATEGORY_KEYS[category.code ?? ''];

      return key
        ? {
            key,
            name: CATEGORY_NAMES[key],
            score: roundScore(category.score),
            label: category.label ?? null,
          }
        : null;
    })
    .filter((category): category is CategoryResult => category !== null);

const readFixes = (report: SiteOneReport): Fix[] =>
  (report.qualityScores?.categories ?? [])
    .flatMap((category) => {
      const key = CATEGORY_KEYS[category.code ?? ''];

      return (category.deductions ?? []).map((deduction) => ({
        category: key ? CATEGORY_NAMES[key] : (category.name ?? ''),
        points: isNumber(deduction.points) ? deduction.points : 0,
        reason: deduction.reason ?? '',
        fix: isNonEmptyString(deduction.fix) ? deduction.fix : null,
      }));
    })
    .filter((fix) => isNonEmptyString(fix.reason))
    .sort((first, second) => second.points - first.points)
    .slice(0, MAX_FIXES);

const readIssues = (report: SiteOneReport): SummaryIssue[] =>
  (report.summary?.items ?? [])
    .filter(
      (item) =>
        (item.status === 'CRITICAL' || item.status === 'WARNING') &&
        isNonEmptyString(item.text) &&
        !IGNORED_SUMMARY_CODES.has(item.aplCode ?? ''),
    )
    .map((item) => ({
      code: item.aplCode ?? '',
      severity: item.status as SummaryIssue['severity'],
      text: item.text ?? '',
    }))
    .sort((first, second) =>
      first.severity === second.severity
        ? 0
        : first.severity === 'CRITICAL'
          ? -1
          : 1,
    );

const readLinks = (table: SiteOneTable | undefined): LinkIssue[] =>
  readRows(table)
    .filter((row) => isNonEmptyString(row.url))
    .slice(0, MAX_LISTED_LINKS)
    .map((row) => ({
      url: row.url ?? '',
      foundOn: isNonEmptyString(row.sourceUqId) ? row.sourceUqId : null,
      statusCode: toNumber(row.statusCode),
      ...(row.targetUrl !== undefined
        ? { targetUrl: row.targetUrl || null }
        : {}),
    }));

const isIndexable = (row: Record<string, string | undefined>) =>
  row.robotsIndex !== '0' &&
  row.deniedByRobotsTxt !== 'true' &&
  !/noindex/i.test(row.indexing ?? '');

const readSeoPages = (
  report: SiteOneReport,
): { pages: SeoPageIssue[]; counts: Record<string, number> } => {
  const counts = {
    missingTitle: 0,
    longTitle: 0,
    missingDescription: 0,
    missingH1: 0,
  };
  const pages: SeoPageIssue[] = [];

  for (const row of readRows(report.tables?.seo).filter(isIndexable)) {
    const problems: string[] = [];
    const title = row.title?.trim() ?? '';

    if (title === '') {
      counts.missingTitle += 1;
      problems.push('No title');
    } else if (title.length > MAX_TITLE_LENGTH) {
      counts.longTitle += 1;
      problems.push(`Title is ${title.length} characters`);
    }

    if (!isNonEmptyString(row.description?.trim())) {
      counts.missingDescription += 1;
      problems.push('No meta description');
    }

    if (!isNonEmptyString(row.h1?.trim())) {
      counts.missingH1 += 1;
      problems.push('No H1 heading');
    }

    if (problems.length > 0 && pages.length < MAX_SEO_PAGES) {
      pages.push({ path: row.urlPathAndQuery ?? '/', problems });
    }
  }

  return { pages, counts };
};

const readSlowPages = (report: SiteOneReport): SlowPage[] =>
  readRows(report.tables?.['slowest-urls'])
    .map((row) => ({
      url: row.url ?? '',
      seconds: toNumber(row.requestTime) ?? 0,
    }))
    .filter(
      (page) => isNonEmptyString(page.url) && page.seconds >= SLOW_PAGE_SECONDS,
    )
    .sort((first, second) => second.seconds - first.seconds)
    .slice(0, MAX_SLOW_PAGES)
    .map((page) => ({
      ...page,
      seconds: Math.round(page.seconds * 100) / 100,
    }));

const readSecurity = (report: SiteOneReport): SecurityFinding[] =>
  readRows(report.tables?.security)
    .filter(
      (row) =>
        (toNumber(row.critical) ?? 0) > 0 || (toNumber(row.warning) ?? 0) > 0,
    )
    .map((row) => ({
      header: row.header ?? '',
      recommendation: row.recommendation ?? '',
      severity:
        (toNumber(row.critical) ?? 0) > 0
          ? ('critical' as const)
          : ('warning' as const),
    }))
    .filter((finding) => isNonEmptyString(finding.header));

const readCertificate = (report: SiteOneReport) => {
  const rows = readRows(report.tables?.['certificate-info']);

  if (rows.length === 0) {
    return null;
  }

  const readInfo = (name: string) =>
    rows.find((row) => row.info?.toLowerCase() === name)?.value ?? null;

  // SiteOne appends "(VALID still for N day(s))" to the OpenSSL date.
  const validTo = readInfo('valid to')?.replace(/\s*\(.*\)\s*$/, '') ?? null;
  const validToTimestamp = validTo ? Date.parse(validTo) : Number.NaN;

  return {
    issuer: readInfo('issuer'),
    validTo: Number.isNaN(validToTimestamp)
      ? validTo
      : new Date(validToTimestamp).toISOString(),
  };
};

export type ParsedSiteReport = SiteAuditSummary & {
  seoCounts: Record<string, number>;
  duplicateTitles: number;
  duplicateDescriptions: number;
};

export const parseSiteOneReport = (
  report: SiteOneReport,
  requestedUrl: string,
): ParsedSiteReport => {
  if (!report.qualityScores && !report.stats) {
    throw new SiteOneReportError('SiteOne Crawler returned an empty report.');
  }

  if ((report.stats?.totalUrls ?? 0) === 0) {
    throw new SiteOneReportError(
      'SiteOne Crawler could not load any page of the website.',
    );
  }

  const blockedStatus = BLOCKED_STATUSES.find(
    (status) => (report.stats?.countByStatus?.[status] ?? 0) > 0,
  );

  // A bot wall answers the start page with 401/403/429, which leaves one page and a meaningless score.
  if (blockedStatus && (report.stats?.htmlPages ?? 0) <= 1) {
    throw new SiteOneReportError(
      `The website refused the crawler (HTTP ${blockedStatus}), so it could not be audited.`,
    );
  }

  const categories = readCategories(report);
  const scoreOf = (key: ScoreCategoryKey) =>
    categories.find((category) => category.key === key)?.score ?? null;
  const issues = readIssues(report);
  const brokenLinks = readLinks(report.tables?.['404']);
  const seo = readSeoPages(report);
  const averageSeconds = report.stats?.totalRequestsTimesAvg;

  return {
    url: report.url ?? requestedUrl,
    crawlerVersion: report.crawler?.version ?? null,
    qualityScore: roundScore(report.qualityScores?.overall?.score),
    qualityLabel: report.qualityScores?.overall?.label ?? null,
    scores: {
      performance: scoreOf('performance'),
      seo: scoreOf('seo'),
      security: scoreOf('security'),
      accessibility: scoreOf('accessibility'),
      bestPractices: scoreOf('bestPractices'),
    },
    stats: {
      urlsCrawled: report.stats?.totalUrls ?? 0,
      pagesCrawled: report.stats?.htmlPages ?? 0,
      brokenLinks: Math.max(
        readTotal(report.tables?.['404']),
        sumStatuses(report.stats?.countByStatus, 404, 404) +
          sumStatuses(report.stats?.countByStatus, 410, 410),
      ),
      redirects: readTotal(report.tables?.redirects),
      serverErrors: sumStatuses(report.stats?.countByStatus, 500, 599),
      averageResponseMs: isNumber(averageSeconds)
        ? Math.round(averageSeconds * 1000)
        : null,
      criticalIssues: issues.filter((issue) => issue.severity === 'CRITICAL')
        .length,
      warnings: issues.filter((issue) => issue.severity === 'WARNING').length,
    },
    findings: {
      categories,
      fixes: readFixes(report),
      issues,
      brokenLinks,
      redirects: readLinks(report.tables?.redirects),
      seoPages: seo.pages,
      slowPages: readSlowPages(report),
      security: readSecurity(report),
      certificate: readCertificate(report),
    },
    seoCounts: seo.counts,
    duplicateTitles: readTotal(report.tables?.['non-unique-titles']),
    duplicateDescriptions: readTotal(
      report.tables?.['non-unique-descriptions'],
    ),
  };
};
