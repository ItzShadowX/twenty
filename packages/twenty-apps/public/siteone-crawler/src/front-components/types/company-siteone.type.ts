import { type SiteAuditFindings } from 'src/types/siteone.types';

export type CompanySiteOne = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  siteoneStatus?: string | null;
  siteoneError?: string | null;
  siteoneCrawledAt?: string | null;
};

export type SiteOneAuditItem = {
  id: string;
  url?: string | null;
  status?: string | null;
  qualityScore?: number | null;
  performanceScore?: number | null;
  seoScore?: number | null;
  securityScore?: number | null;
  accessibilityScore?: number | null;
  bestPracticesScore?: number | null;
  pagesCrawled?: number | null;
  urlsCrawled?: number | null;
  brokenLinks?: number | null;
  redirects?: number | null;
  serverErrors?: number | null;
  criticalIssues?: number | null;
  warnings?: number | null;
  averageResponseMs?: number | null;
  insights?: string | null;
  findings?: SiteAuditFindings | null;
  errorMessage?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
};
