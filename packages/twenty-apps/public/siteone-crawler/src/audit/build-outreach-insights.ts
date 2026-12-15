import { type ParsedSiteReport } from 'src/audit/parse-siteone-report';

const MAX_INSIGHTS = 6;
const MAX_CATEGORY_FIXES = 2;
const GOOD_SCORE = 9;
const MIN_FIX_POINTS = 0.3;
const CERTIFICATE_WARNING_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;

const toPath = (url: string) => {
  try {
    const parsed = new URL(url);

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
};

const buildSeoInsight = (report: ParsedSiteReport): string | null => {
  const { missingTitle, longTitle, missingDescription, missingH1 } =
    report.seoCounts;
  const parts = [
    missingTitle > 0 ? `${plural(missingTitle, 'page')} without a title` : null,
    missingDescription > 0
      ? `${plural(missingDescription, 'page')} without a meta description`
      : null,
    missingH1 > 0 ? `${plural(missingH1, 'page')} without an H1 heading` : null,
    longTitle > 0
      ? `${plural(longTitle, 'title')} too long for Google results`
      : null,
    report.duplicateTitles > 0
      ? `${plural(report.duplicateTitles, 'title')} reused across pages`
      : null,
    report.duplicateDescriptions > 0
      ? `${plural(report.duplicateDescriptions, 'meta description')} reused across pages`
      : null,
  ].filter((part): part is string => part !== null);

  return parts.length > 0 ? `On-page SEO gaps: ${parts.join(', ')}.` : null;
};

const buildCertificateInsight = (
  report: ParsedSiteReport,
  now: Date,
): string | null => {
  const validTo = report.findings.certificate?.validTo;
  const expiresAt = validTo ? Date.parse(validTo) : Number.NaN;

  if (Number.isNaN(expiresAt)) {
    return null;
  }

  const daysLeft = Math.floor((expiresAt - now.getTime()) / DAY_MS);

  if (daysLeft < 0) {
    return 'The SSL certificate has expired, so browsers warn visitors before they reach the site.';
  }

  return daysLeft <= CERTIFICATE_WARNING_DAYS
    ? `The SSL certificate expires in ${plural(daysLeft, 'day')}.`
    : null;
};

const buildCategoryInsights = (report: ParsedSiteReport): string[] =>
  report.findings.categories
    .filter(
      (category) => category.score !== null && category.score < GOOD_SCORE,
    )
    .sort((first, second) => (first.score ?? 0) - (second.score ?? 0))
    .flatMap((category) =>
      report.findings.fixes
        .filter(
          (fix) =>
            fix.category === category.name && fix.points >= MIN_FIX_POINTS,
        )
        .slice(0, MAX_CATEGORY_FIXES)
        .map(
          (fix) =>
            `${category.name} (${category.score}/10): ${fix.reason}.${fix.fix ? ` Fix: ${fix.fix}` : ''}`,
        ),
    );

export const buildOutreachInsights = (
  report: ParsedSiteReport,
  now = new Date(),
): string[] => {
  const { stats, findings } = report;
  const insights: string[] = [];

  if (stats.brokenLinks > 0) {
    const example = findings.brokenLinks[0];

    insights.push(
      `${plural(stats.brokenLinks, 'broken link')} (404) found${example ? `, for example ${toPath(example.url)}${example.foundOn ? ` linked from ${example.foundOn}` : ''}` : ''}.`,
    );
  }

  if (stats.serverErrors > 0) {
    insights.push(
      `${plural(stats.serverErrors, 'URL')} returned a server error (5xx) during the crawl.`,
    );
  }

  const certificateInsight = buildCertificateInsight(report, now);

  if (certificateInsight) {
    insights.push(certificateInsight);
  }

  const seoInsight = buildSeoInsight(report);

  if (seoInsight) {
    insights.push(seoInsight);
  }

  if (findings.slowPages.length > 0) {
    const slowest = findings.slowPages[0];

    insights.push(
      `${plural(findings.slowPages.length, 'page')} took over 1 s to respond; the slowest, ${toPath(slowest.url)}, took ${slowest.seconds} s.`,
    );
  }

  insights.push(...buildCategoryInsights(report));

  if (insights.length > 0) {
    const score =
      report.qualityScore !== null && report.qualityScore < GOOD_SCORE
        ? [
            `Overall website quality scores ${report.qualityScore}/10 (${report.qualityLabel ?? 'needs work'}) across ${plural(stats.pagesCrawled, 'page')}.`,
          ]
        : [];

    return [...score, ...insights].slice(0, MAX_INSIGHTS);
  }

  return [
    `The website is in good technical shape (quality ${report.qualityScore ?? '-'}/10 across ${plural(stats.pagesCrawled, 'page')}). Lead with something other than SEO or site health.`,
  ];
};

export const formatInsights = (insights: string[]): string =>
  insights.map((insight) => `- ${insight}`).join('\n');
