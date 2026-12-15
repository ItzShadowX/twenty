import { isBoolean, isNonEmptyString, isNumber } from '@sniptt/guards';
import { defineLogicFunction, type InputJsonSchema } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { readCrawlResult, toErrorMessage } from 'src/audit/audit-company';
import { type ParsedSiteReport } from 'src/audit/parse-siteone-report';
import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { queueCompanyAudits } from 'src/jobs/audit-jobs';
import { type SiteAuditFindings } from 'src/types/siteone.types';
import {
  getCompany,
  listRecords,
  quoteFilterValue,
} from 'src/utils/crm-client';
import { createSiteOneClient } from 'src/utils/siteone-client';
import { getSiteOneConfig, MIN_MAX_URLS } from 'src/utils/siteone-config';
import { toWebsiteUrl } from 'src/utils/website-url';

const DEFAULT_INLINE_MAX_URLS = 100;
const INLINE_POLL_INTERVAL_MS = 5_000;
const INLINE_DEADLINE_MS = 13 * 60_000;

type AuditWebsiteInput = {
  companyId?: string;
  url?: string;
  refresh?: boolean;
  maxUrls?: number;
};

type SavedAudit = {
  id: string;
  url?: string | null;
  qualityScore?: number | null;
  performanceScore?: number | null;
  seoScore?: number | null;
  securityScore?: number | null;
  accessibilityScore?: number | null;
  bestPracticesScore?: number | null;
  pagesCrawled?: number | null;
  urlsCrawled?: number | null;
  brokenLinks?: number | null;
  serverErrors?: number | null;
  insights?: string | null;
  findings?: SiteAuditFindings | null;
  completedAt?: string | null;
};

const inputSchema = {
  type: 'object',
  properties: {
    companyId: {
      type: 'string',
      description:
        'Twenty Company record ID. Returns the latest saved crawl of the company website, or queues one if there is none.',
    },
    url: {
      type: 'string',
      description:
        'Website URL or domain to crawl now without saving, for example acme.com. Ignored when companyId is set.',
    },
    refresh: {
      type: 'boolean',
      description:
        'With companyId, queue a new crawl even when saved results exist.',
    },
    maxUrls: {
      type: 'number',
      description: `Most URLs to crawl when url is set. Defaults to ${DEFAULT_INLINE_MAX_URLS}.`,
    },
  },
} as const satisfies InputJsonSchema;

const sleep = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

const toToolResult = (report: ParsedSiteReport, insights: string[]) => ({
  url: report.url,
  qualityScore: report.qualityScore,
  qualityLabel: report.qualityLabel,
  scores: report.scores,
  stats: report.stats,
  topFixes: report.findings.fixes.slice(0, 5),
  issues: report.findings.issues,
  brokenLinks: report.findings.brokenLinks.slice(0, 10),
  seoPages: report.findings.seoPages.slice(0, 10),
  insights,
});

const toSavedResult = (audit: SavedAudit) => ({
  url: audit.url ?? null,
  crawledAt: audit.completedAt ?? null,
  qualityScore: audit.qualityScore ?? null,
  scores: {
    performance: audit.performanceScore ?? null,
    seo: audit.seoScore ?? null,
    security: audit.securityScore ?? null,
    accessibility: audit.accessibilityScore ?? null,
    bestPractices: audit.bestPracticesScore ?? null,
  },
  stats: {
    pagesCrawled: audit.pagesCrawled ?? null,
    urlsCrawled: audit.urlsCrawled ?? null,
    brokenLinks: audit.brokenLinks ?? null,
    serverErrors: audit.serverErrors ?? null,
  },
  topFixes: audit.findings?.fixes?.slice(0, 5) ?? [],
  issues: audit.findings?.issues ?? [],
  brokenLinks: audit.findings?.brokenLinks?.slice(0, 10) ?? [],
  insights: (audit.insights ?? '')
    .split('\n')
    .map((line) => line.replace(/^- /, '').trim())
    .filter(isNonEmptyString),
});

const auditCompanyWebsite = async (companyId: string, refresh: boolean) => {
  const company = await getCompany(companyId);

  if (!company) {
    return { success: false, message: 'Company not found.' };
  }

  if (
    company.siteoneStatus === 'QUEUED' ||
    company.siteoneStatus === 'RUNNING'
  ) {
    return {
      success: true,
      status: 'in-progress',
      message:
        'A SiteOne crawl of this company is already running. Check again in a few minutes.',
      companyId,
    };
  }

  const [latest] = refresh
    ? []
    : await listRecords<SavedAudit>('siteoneAudits', {
        filter: `and(companyId[eq]:${quoteFilterValue(companyId)},status[eq]:"COMPLETED")`,
        orderBy: 'completedAt[DescNullsLast]',
        maxRecords: 1,
      });

  if (latest) {
    return {
      success: true,
      status: 'saved',
      message: `Latest SiteOne crawl of ${company.name ?? 'the company'}. Pass refresh to crawl again.`,
      companyId,
      ...toSavedResult(latest),
    };
  }

  if (!toWebsiteUrl(company.domainName?.primaryLinkUrl)) {
    return {
      success: false,
      message: 'The company has no public website domain to crawl.',
    };
  }

  await queueCompanyAudits([companyId]);

  return {
    success: true,
    status: 'queued',
    message:
      'Queued a SiteOne crawl. It usually takes a few minutes; results are saved on the company.',
    companyId,
  };
};

const crawlUrl = async (url: string, requestedMaxUrls: number | undefined) => {
  const config = getSiteOneConfig();
  const client = createSiteOneClient(config);
  const maxUrls = Math.min(
    Math.max(
      Math.round(requestedMaxUrls ?? DEFAULT_INLINE_MAX_URLS),
      MIN_MAX_URLS,
    ),
    config.maxUrls,
  );
  const crawl = await client.startCrawl(url, maxUrls);
  const deadline = Date.now() + INLINE_DEADLINE_MS;

  try {
    while (Date.now() < deadline) {
      await sleep(INLINE_POLL_INTERVAL_MS);

      const result = await readCrawlResult({ client, crawlId: crawl.id });

      if (result.kind === 'completed') {
        return {
          success: true,
          message: `Crawled ${result.report.url}.`,
          ...toToolResult(result.report, result.insights),
        };
      }

      if (result.kind === 'failed') {
        return { success: false, message: result.message };
      }
    }

    return {
      success: false,
      message: 'The crawl did not finish in time. Try a smaller maxUrls.',
    };
  } finally {
    await client.deleteCrawl(crawl.id).catch(() => undefined);
  }
};

const handler = async (input: AuditWebsiteInput) => {
  try {
    if (isNonEmptyString(input.companyId)) {
      return await auditCompanyWebsite(
        input.companyId,
        isBoolean(input.refresh) && input.refresh,
      );
    }

    const url = toWebsiteUrl(input.url);

    if (!url) {
      return {
        success: false,
        message: 'Provide a companyId or a public website URL.',
      };
    }

    return await crawlUrl(
      url,
      isNumber(input.maxUrls) ? input.maxUrls : undefined,
    );
  } catch (error) {
    return { success: false, message: toErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.auditWebsiteTool,
  name: 'siteone_audit_website',
  description:
    'Technical website audit with SiteOne Crawler: crawls the site and returns quality scores (0-10) for performance, SEO, security, accessibility and best practices, broken links, server errors, on-page SEO gaps, the biggest fixes and outreach talking points. With companyId it returns the latest saved crawl or queues one. With url it crawls now, which takes 1 to 10 minutes.',
  timeoutSeconds: 900,
  toolTriggerSettings: {
    inputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'SiteOne: Audit Website',
    icon: 'IconSitemap',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          status: { type: 'string' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          url: { type: 'string' },
          qualityScore: { type: 'number' },
          scores: {
            type: 'object',
            properties: {
              performance: { type: 'number' },
              seo: { type: 'number' },
              security: { type: 'number' },
              accessibility: { type: 'number' },
              bestPractices: { type: 'number' },
            },
          },
          insights: { type: 'array', items: { type: 'string' } },
        },
      },
    ],
  },
  handler,
});
