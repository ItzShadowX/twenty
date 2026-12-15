import { type AuditStrategy } from 'src/constants/select-options';
import {
  buildAuditRecord,
  buildCompanyPatch,
} from 'src/audit/build-audit-records';
import { buildOutreachInsights } from 'src/audit/build-outreach-insights';
import { parseLighthouseResponse } from 'src/audit/parse-lighthouse-result';
import {
  type AuditSummary,
  type LighthouseConfig,
} from 'src/types/lighthouse.types';
import {
  createAuditRecord,
  getCompany,
  updateCompany,
} from 'src/utils/crm-client';
import {
  LighthouseRequestError,
  runLighthouse,
} from 'src/utils/lighthouse-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';
import { toWebsiteUrl } from 'src/utils/website-url';

export type AuditOutcome =
  | {
      success: true;
      message: string;
      summary: AuditSummary;
      insights: string[];
      auditId: string | null;
    }
  | { success: false; message: string; willRetry?: boolean };

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const auditUrl = async ({
  url,
  strategy,
  config,
}: {
  url: string;
  strategy: AuditStrategy;
  config: LighthouseConfig;
}): Promise<{ summary: AuditSummary; insights: string[] }> => {
  const response = await runLighthouse({ config, url, strategy });
  const summary = parseLighthouseResponse({
    response,
    requestedUrl: url,
    strategy,
  });

  return { summary, insights: buildOutreachInsights(summary) };
};

const describeScores = (summary: AuditSummary) =>
  `performance ${summary.scores.performance ?? '-'}, accessibility ${summary.scores.accessibility ?? '-'}, best practices ${summary.scores.bestPractices ?? '-'}, SEO ${summary.scores.seo ?? '-'}`;

export const auditCompany = async ({
  companyId,
  strategy,
  canRetry = false,
}: {
  companyId: string;
  strategy?: AuditStrategy;
  canRetry?: boolean;
}): Promise<AuditOutcome> => {
  const config = getLighthouseConfig();
  const company = await getCompany(companyId);

  if (!company) {
    return { success: false, message: 'Company not found.' };
  }

  const url = toWebsiteUrl(company.domainName?.primaryLinkUrl);

  if (!url) {
    const message = 'Add a public website domain to this company to audit it.';

    await updateCompany(companyId, {
      lighthouseStatus: 'FAILED',
      lighthouseError: message,
    });

    return { success: false, message };
  }

  await updateCompany(companyId, {
    lighthouseStatus: 'RUNNING',
    lighthouseError: null,
  });

  try {
    const { summary, insights } = await auditUrl({
      url,
      strategy: strategy ?? config.strategy,
      config,
    });
    const auditId = await createAuditRecord(
      buildAuditRecord({ summary, insights, companyId }),
    );

    await updateCompany(companyId, buildCompanyPatch({ summary, insights }));

    return {
      success: true,
      message: `Audited ${company.name ?? url}: ${describeScores(summary)}.`,
      summary,
      insights,
      auditId,
    };
  } catch (error) {
    const message = toErrorMessage(error);
    const willRetry =
      canRetry && error instanceof LighthouseRequestError && error.isRetryable;

    await updateCompany(companyId, {
      lighthouseStatus: willRetry ? 'QUEUED' : 'FAILED',
      lighthouseError: willRetry ? `${message} Retrying later.` : message,
    }).catch(() => undefined);

    return { success: false, message, willRetry };
  }
};
