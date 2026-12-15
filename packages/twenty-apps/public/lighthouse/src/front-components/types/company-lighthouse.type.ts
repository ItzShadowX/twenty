import { type AuditFindings } from 'src/types/lighthouse.types';

export type CompanyLighthouse = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  lighthouseStatus?: string | null;
  lighthouseError?: string | null;
  lighthouseAuditedAt?: string | null;
  lighthouseInsights?: string | null;
};

export type LighthouseAuditItem = {
  id: string;
  url?: string | null;
  strategy?: string | null;
  performanceScore?: number | null;
  accessibilityScore?: number | null;
  bestPracticesScore?: number | null;
  seoScore?: number | null;
  lcpSeconds?: number | null;
  cls?: number | null;
  tbtMs?: number | null;
  fcpSeconds?: number | null;
  speedIndexSeconds?: number | null;
  fieldDataCategory?: string | null;
  insights?: string | null;
  findings?: AuditFindings | null;
  lighthouseVersion?: string | null;
  auditedAt?: string | null;
};
