import { formatInsights } from 'src/audit/build-outreach-insights';
import { type ParsedSiteReport } from 'src/audit/parse-siteone-report';

export const getSiteLabel = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export const buildCompletedAuditPatch = ({
  report,
  insights,
  completedAt,
}: {
  report: ParsedSiteReport;
  insights: string[];
  completedAt: string;
}): Record<string, unknown> => ({
  status: 'COMPLETED',
  qualityScore: report.qualityScore,
  performanceScore: report.scores.performance,
  seoScore: report.scores.seo,
  securityScore: report.scores.security,
  accessibilityScore: report.scores.accessibility,
  bestPracticesScore: report.scores.bestPractices,
  pagesCrawled: report.stats.pagesCrawled,
  urlsCrawled: report.stats.urlsCrawled,
  brokenLinks: report.stats.brokenLinks,
  redirects: report.stats.redirects,
  serverErrors: report.stats.serverErrors,
  criticalIssues: report.stats.criticalIssues,
  warnings: report.stats.warnings,
  averageResponseMs: report.stats.averageResponseMs,
  insights: formatInsights(insights),
  findings: report.findings,
  crawlerVersion: report.crawlerVersion,
  errorMessage: null,
  completedAt,
});

export const buildCompanyPatch = ({
  report,
  insights,
  completedAt,
}: {
  report: ParsedSiteReport;
  insights: string[];
  completedAt: string;
}): Record<string, unknown> => ({
  siteoneQualityScore: report.qualityScore,
  siteonePerformanceScore: report.scores.performance,
  siteoneSeoScore: report.scores.seo,
  siteoneSecurityScore: report.scores.security,
  siteoneAccessibilityScore: report.scores.accessibility,
  siteoneBestPracticesScore: report.scores.bestPractices,
  siteoneBrokenLinks: report.stats.brokenLinks,
  siteonePagesCrawled: report.stats.pagesCrawled,
  siteoneInsights: formatInsights(insights),
  siteoneCrawledAt: completedAt,
  siteoneStatus: 'COMPLETED',
  siteoneError: null,
});

export const buildStartedAuditRecord = ({
  url,
  crawlId,
  companyId,
  startedAt,
}: {
  url: string;
  crawlId: string;
  companyId: string;
  startedAt: string;
}): Record<string, unknown> => ({
  name: getSiteLabel(url),
  url,
  status: 'RUNNING',
  crawlId,
  startedAt,
  companyId,
});
