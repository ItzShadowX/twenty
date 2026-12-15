import { type AuditSummary } from 'src/types/lighthouse.types';
import { formatInsights } from 'src/audit/build-outreach-insights';

const toSeconds = (milliseconds: number | null) =>
  milliseconds === null ? null : Math.round(milliseconds / 100) / 10;

const roundTo = (value: number | null, decimals: number) =>
  value === null ? null : Number(value.toFixed(decimals));

export const getSiteLabel = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export const buildAuditRecord = ({
  summary,
  insights,
  companyId,
}: {
  summary: AuditSummary;
  insights: string[];
  companyId?: string;
}): Record<string, unknown> => ({
  name: `${getSiteLabel(summary.finalUrl)} · ${summary.strategy === 'DESKTOP' ? 'Desktop' : 'Mobile'}`,
  url: summary.finalUrl,
  strategy: summary.strategy,
  performanceScore: summary.scores.performance,
  accessibilityScore: summary.scores.accessibility,
  bestPracticesScore: summary.scores.bestPractices,
  seoScore: summary.scores.seo,
  lcpSeconds: toSeconds(summary.metrics.lcpMs),
  cls: roundTo(summary.metrics.cls, 3),
  tbtMs: roundTo(summary.metrics.tbtMs, 0),
  fcpSeconds: toSeconds(summary.metrics.fcpMs),
  speedIndexSeconds: toSeconds(summary.metrics.speedIndexMs),
  fieldDataCategory: summary.findings.fieldData.category,
  insights: formatInsights(insights),
  findings: summary.findings,
  lighthouseVersion: summary.lighthouseVersion,
  auditedAt: summary.auditedAt,
  ...(companyId ? { companyId } : {}),
});

export const buildCompanyPatch = ({
  summary,
  insights,
}: {
  summary: AuditSummary;
  insights: string[];
}): Record<string, unknown> => ({
  lighthousePerformanceScore: summary.scores.performance,
  lighthouseAccessibilityScore: summary.scores.accessibility,
  lighthouseBestPracticesScore: summary.scores.bestPractices,
  lighthouseSeoScore: summary.scores.seo,
  lighthouseLcpSeconds: toSeconds(summary.metrics.lcpMs),
  lighthouseCls: roundTo(summary.metrics.cls, 3),
  lighthouseTbtMs: roundTo(summary.metrics.tbtMs, 0),
  lighthouseInsights: formatInsights(insights),
  lighthouseAuditedAt: summary.auditedAt,
  lighthouseStatus: 'COMPLETED',
  lighthouseError: null,
});
