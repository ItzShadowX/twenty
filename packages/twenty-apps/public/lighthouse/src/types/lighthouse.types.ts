import {
  type AuditStrategy,
  type FieldDataCategory,
} from 'src/constants/select-options';

export type LighthouseConfig = {
  apiUrl: string;
  apiKey?: string;
  strategy: AuditStrategy;
  auditsPerMinute: number;
  autoAudit: boolean;
  refreshAfterDays: number;
  refreshesPerDay: number;
  auditAttempts: number;
};

export type LighthouseAuditRef = {
  id: string;
  weight?: number;
  group?: string;
};

export type LighthouseCategory = {
  id?: string;
  title?: string;
  score: number | null;
  auditRefs?: LighthouseAuditRef[];
};

export type LighthouseAuditResult = {
  id: string;
  title?: string;
  description?: string;
  score: number | null;
  scoreDisplayMode?: string;
  displayValue?: string;
  numericValue?: number;
  metricSavings?: Record<string, number | undefined>;
  details?: {
    type?: string;
    overallSavingsMs?: number;
    overallSavingsBytes?: number;
  };
};

export type LighthouseResult = {
  lighthouseVersion?: string;
  requestedUrl?: string;
  finalUrl?: string;
  finalDisplayedUrl?: string;
  fetchTime?: string;
  runtimeError?: { code?: string; message?: string };
  runWarnings?: string[];
  configSettings?: { formFactor?: string };
  categories?: Record<string, LighthouseCategory | undefined>;
  audits?: Record<string, LighthouseAuditResult | undefined>;
};

export type CruxMetric = {
  percentile?: number;
  category?: string;
};

export type CruxLoadingExperience = {
  overall_category?: string;
  metrics?: Record<string, CruxMetric | undefined>;
};

export type PageSpeedResponse = {
  id?: string;
  analysisUTCTimestamp?: string;
  lighthouseResult?: LighthouseResult;
  loadingExperience?: CruxLoadingExperience;
};

export type CategoryKey =
  | 'performance'
  | 'accessibility'
  | 'bestPractices'
  | 'seo';

export type CategoryScores = Record<CategoryKey, number | null>;

export type LabMetrics = {
  lcpMs: number | null;
  fcpMs: number | null;
  tbtMs: number | null;
  cls: number | null;
  speedIndexMs: number | null;
};

export type FieldData = {
  category: FieldDataCategory;
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
};

export type Opportunity = {
  id: string;
  title: string;
  displayValue?: string;
  savingsMs: number;
  savingsBytes: number;
};

export type FailedCheck = {
  id: string;
  title: string;
};

export type AuditFindings = {
  opportunities: Opportunity[];
  failedChecks: Record<Exclude<CategoryKey, 'performance'>, FailedCheck[]>;
  fieldData: FieldData;
  runWarnings: string[];
};

export type AuditSummary = {
  requestedUrl: string;
  finalUrl: string;
  strategy: AuditStrategy;
  lighthouseVersion: string | null;
  auditedAt: string;
  scores: CategoryScores;
  metrics: LabMetrics;
  findings: AuditFindings;
};
