export type SiteOneConfig = {
  apiUrl: string;
  apiToken?: string;
  maxUrls: number;
  crawlsPerMinute: number;
  autoAudit: boolean;
  refreshAfterDays: number;
  refreshesPerDay: number;
  busyStartAttempts: number;
  crawlTimeLimitMinutes: number;
};

export type SiteOneCrawlStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type SiteOneCrawl = {
  id: string;
  status: SiteOneCrawlStatus;
  url: string;
  error?: string;
  queuePosition?: number;
};

export type SiteOneDeduction = {
  points?: number;
  reason?: string;
  fix?: string;
};

export type SiteOneCategoryScore = {
  code?: string;
  name?: string;
  score?: number;
  label?: string;
  deductions?: SiteOneDeduction[];
};

export type SiteOneSummaryItem = {
  aplCode?: string;
  status?: string;
  text?: string;
};

export type SiteOneTable = {
  title?: string;
  totalRows?: number;
  rows?: Record<string, string | undefined>[];
};

export type SiteOneReport = {
  crawler?: { name?: string; version?: string; executedAt?: string };
  url?: string;
  qualityScores?: {
    overall?: SiteOneCategoryScore;
    categories?: SiteOneCategoryScore[];
  } | null;
  stats?: {
    totalUrls?: number;
    htmlPages?: number;
    totalSize?: number;
    totalRequestsTimesAvg?: number;
    countByStatus?: Record<string, number>;
  };
  summary?: { items?: SiteOneSummaryItem[] };
  tables?: Record<string, SiteOneTable | undefined>;
};

export type ScoreCategoryKey =
  | 'performance'
  | 'seo'
  | 'security'
  | 'accessibility'
  | 'bestPractices';

export type CategoryResult = {
  key: ScoreCategoryKey;
  name: string;
  score: number | null;
  label: string | null;
};

export type Fix = {
  category: string;
  points: number;
  reason: string;
  fix: string | null;
};

export type SummaryIssue = {
  code: string;
  severity: 'CRITICAL' | 'WARNING';
  text: string;
};

export type LinkIssue = {
  url: string;
  foundOn: string | null;
  statusCode: number | null;
  targetUrl?: string | null;
};

export type SeoPageIssue = {
  path: string;
  problems: string[];
};

export type SlowPage = {
  url: string;
  seconds: number;
};

export type SecurityFinding = {
  header: string;
  recommendation: string;
  severity: 'critical' | 'warning';
};

export type SiteAuditFindings = {
  categories: CategoryResult[];
  fixes: Fix[];
  issues: SummaryIssue[];
  brokenLinks: LinkIssue[];
  redirects: LinkIssue[];
  seoPages: SeoPageIssue[];
  slowPages: SlowPage[];
  security: SecurityFinding[];
  certificate: { issuer: string | null; validTo: string | null } | null;
};

export type SiteAuditSummary = {
  url: string;
  crawlerVersion: string | null;
  qualityScore: number | null;
  qualityLabel: string | null;
  scores: Record<ScoreCategoryKey, number | null>;
  stats: {
    urlsCrawled: number;
    pagesCrawled: number;
    brokenLinks: number;
    redirects: number;
    serverErrors: number;
    averageResponseMs: number | null;
    criticalIssues: number;
    warnings: number;
  };
  findings: SiteAuditFindings;
};
