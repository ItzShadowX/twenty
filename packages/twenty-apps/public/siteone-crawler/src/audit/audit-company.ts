import { buildOutreachInsights } from 'src/audit/build-outreach-insights';
import {
  buildCompanyPatch,
  buildCompletedAuditPatch,
  buildStartedAuditRecord,
} from 'src/audit/build-audit-records';
import {
  type ParsedSiteReport,
  parseSiteOneReport,
} from 'src/audit/parse-siteone-report';
import { type SiteOneConfig, type SiteOneCrawl } from 'src/types/siteone.types';
import {
  createAuditRecord,
  getCompany,
  updateAuditRecord,
  updateCompany,
} from 'src/utils/crm-client';
import {
  type SiteOneClient,
  SiteOneRequestError,
} from 'src/utils/siteone-client';
import { toWebsiteUrl } from 'src/utils/website-url';

export type StartAuditOutcome =
  | { kind: 'started'; auditId: string; crawlId: string; url: string }
  | { kind: 'busy'; message: string }
  | { kind: 'failed'; message: string };

export type PollAuditOutcome =
  | { kind: 'pending'; status: string }
  | { kind: 'completed'; report: ParsedSiteReport; insights: string[] }
  | { kind: 'failed'; message: string };

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const analyzeReport = (
  report: Parameters<typeof parseSiteOneReport>[0],
  url: string,
) => {
  const parsed = parseSiteOneReport(report, url);

  return { report: parsed, insights: buildOutreachInsights(parsed) };
};

const markCompanyFailed = (companyId: string, message: string) =>
  updateCompany(companyId, {
    siteoneStatus: 'FAILED',
    siteoneError: message,
  }).catch(() => undefined);

export const failAudit = async ({
  companyId,
  auditId,
  message,
}: {
  companyId: string;
  auditId: string;
  message: string;
}) => {
  await updateAuditRecord(auditId, {
    status: 'FAILED',
    errorMessage: message,
    completedAt: new Date().toISOString(),
  }).catch(() => undefined);
  await markCompanyFailed(companyId, message);
};

export const startCompanyAudit = async ({
  companyId,
  config,
  client,
}: {
  companyId: string;
  config: SiteOneConfig;
  client: SiteOneClient;
}): Promise<StartAuditOutcome> => {
  const company = await getCompany(companyId);

  if (!company) {
    return { kind: 'failed', message: 'Company not found.' };
  }

  const url = toWebsiteUrl(company.domainName?.primaryLinkUrl);

  if (!url) {
    const message = 'Add a public website domain to this company to crawl it.';

    await markCompanyFailed(companyId, message);

    return { kind: 'failed', message };
  }

  let crawl: SiteOneCrawl;

  try {
    crawl = await client.startCrawl(url, config.maxUrls);
  } catch (error) {
    const message = toErrorMessage(error);

    if (error instanceof SiteOneRequestError && error.isBusy) {
      return { kind: 'busy', message };
    }

    await markCompanyFailed(companyId, message);

    return { kind: 'failed', message };
  }

  try {
    const auditId = await createAuditRecord(
      buildStartedAuditRecord({
        url: crawl.url,
        crawlId: crawl.id,
        companyId,
        startedAt: new Date().toISOString(),
      }),
    );

    await updateCompany(companyId, {
      siteoneStatus: 'RUNNING',
      siteoneError: null,
    });

    return { kind: 'started', auditId, crawlId: crawl.id, url: crawl.url };
  } catch (error) {
    await client.deleteCrawl(crawl.id).catch(() => undefined);

    const message = toErrorMessage(error);

    await markCompanyFailed(companyId, message);

    return { kind: 'failed', message };
  }
};

export const readCrawlResult = async ({
  client,
  crawlId,
}: {
  client: SiteOneClient;
  crawlId: string;
}): Promise<PollAuditOutcome> => {
  let crawl: SiteOneCrawl;

  try {
    crawl = await client.getCrawl(crawlId);
  } catch (error) {
    if (error instanceof SiteOneRequestError && error.status === 404) {
      return {
        kind: 'failed',
        message:
          'The SiteOne service no longer has this crawl, probably because it restarted. Run the audit again.',
      };
    }

    // Network errors and 5xx are treated as transient; the caller caps the number of polls.
    if (
      error instanceof SiteOneRequestError &&
      (error.status === null || error.status >= 500)
    ) {
      return { kind: 'pending', status: 'unreachable' };
    }

    return { kind: 'failed', message: toErrorMessage(error) };
  }

  if (crawl.status === 'queued' || crawl.status === 'running') {
    return { kind: 'pending', status: crawl.status };
  }

  if (crawl.status !== 'completed') {
    return {
      kind: 'failed',
      message: crawl.error ?? `The crawl was ${crawl.status}.`,
    };
  }

  try {
    return {
      kind: 'completed',
      ...analyzeReport(await client.getReport(crawlId), crawl.url),
    };
  } catch (error) {
    return { kind: 'failed', message: toErrorMessage(error) };
  }
};

export const pollCompanyAudit = async ({
  companyId,
  auditId,
  crawlId,
  client,
}: {
  companyId: string;
  auditId: string;
  crawlId: string;
  client: SiteOneClient;
}): Promise<PollAuditOutcome> => {
  const result = await readCrawlResult({ client, crawlId });

  if (result.kind === 'pending') {
    return result;
  }

  if (result.kind === 'failed') {
    await failAudit({ companyId, auditId, message: result.message });

    return result;
  }

  const completedAt = new Date().toISOString();

  await updateAuditRecord(
    auditId,
    buildCompletedAuditPatch({
      report: result.report,
      insights: result.insights,
      completedAt,
    }),
  );
  await updateCompany(
    companyId,
    buildCompanyPatch({
      report: result.report,
      insights: result.insights,
      completedAt,
    }),
  );
  await client.deleteCrawl(crawlId).catch(() => undefined);

  return result;
};
