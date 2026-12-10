import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  createProspects,
  handleFindCompanies,
  type CompanyCandidate,
} from 'src/enrichment/find-companies';
import { handleFindPeople } from 'src/enrichment/find-people';
import { testExtraction } from 'src/extraction/test-extraction';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import { queueBackfill } from 'src/jobs/daily-maintenance';
import { queueCompanyEnrichment } from 'src/jobs/queue-enrichment';
import {
  handleCrawl,
  handleCrawlStatus,
  handleEnrichCompany,
  handleHealthCheck,
  handleMap,
  handleScrape,
  handleSearch,
} from 'src/logic-functions/handlers/firecrawl-handlers';
import { handleScanCompanyNews } from 'src/monitoring/company-news';
import {
  handleWatchCompany,
  requestCompanyPageChecks,
  setTrackedPageActive,
  trackPage,
} from 'src/monitoring/watch-company';
import {
  type CrawlInput,
  type CrawlStatusInput,
  type EnrichCompanyInput,
  type FindCompaniesInput,
  type FindPeopleInput,
  type MapInput,
  type ScanCompanyNewsInput,
  type ScrapeInput,
  type SearchInput,
  type TrackPageInput,
  type WatchCompanyInput,
} from 'src/types/firecrawl.types';

type FirecrawlExecuteRequest = {
  action?: string;
  params?: Record<string, unknown>;
};

type ActionResult = {
  success: boolean;
  status?: number;
  [key: string]: unknown;
};

const MAX_BULK_COMPANIES = 500;

const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const resultResponse = (result: ActionResult): Response =>
  jsonResponse(result, result.success ? 200 : (result.status ?? 400));

const badRequest = (error: string): Response =>
  jsonResponse({ success: false, status: 400, message: error, error }, 400);

const readStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === 'string' && item.trim().length > 0,
      )
    : [];

const enqueueEnrichment = async (params: Record<string, unknown>) => {
  const companyIds = readStringArray(params.companyIds).slice(
    0,
    MAX_BULK_COMPANIES,
  );

  if (companyIds.length === 0) {
    return badRequest('companyIds is required.');
  }

  const queued = await queueCompanyEnrichment(companyIds);

  return resultResponse({
    success: true,
    status: 200,
    message: `Queued ${queued} compan${queued === 1 ? 'y' : 'ies'} for enrichment.`,
    queued,
  });
};

const WATCH_STAGGER_MS = 5_000;

// Setting up pages can take most of a minute per company, longer than one route call may run.
const watchCompanies = async (params: Record<string, unknown>) => {
  const companyIds = [...new Set(readStringArray(params.companyIds))].slice(
    0,
    MAX_BULK_COMPANIES,
  );

  if (companyIds.length === 0) {
    return badRequest('companyIds is required.');
  }

  const watch = params.watch !== false;
  const queued = await enqueueBackgroundJobs(
    companyIds.map((companyId) => ({
      action: 'watch' as const,
      companyId,
      watch,
    })),
    { staggerMs: watch ? WATCH_STAGGER_MS : 0 },
  );
  const companies = `${queued} compan${queued === 1 ? 'y' : 'ies'}`;

  return resultResponse({
    success: true,
    status: 200,
    message: watch
      ? `Setting up page tracking for ${companies} in the background.`
      : `Stopping page tracking for ${companies} in the background.`,
    queued,
  });
};

const handler = async (
  event: RoutePayload,
  context: { workspaceId?: string },
): Promise<Response> => {
  const body = (event.body ?? {}) as FirecrawlExecuteRequest;
  const action = body.action;
  const params = body.params ?? {};

  switch (action) {
    case 'health': {
      const result = await handleHealthCheck();

      return jsonResponse(result, result.success ? 200 : 503);
    }
    case 'scrape':
      return resultResponse(
        await handleScrape(params as unknown as ScrapeInput),
      );
    case 'map':
      return resultResponse(await handleMap(params as unknown as MapInput));
    case 'crawl':
      return resultResponse(
        await handleCrawl(params as unknown as CrawlInput, context),
      );
    case 'crawl-status':
      return resultResponse(
        await handleCrawlStatus(params as unknown as CrawlStatusInput),
      );
    case 'search':
      return resultResponse(
        await handleSearch(params as unknown as SearchInput),
      );
    case 'enrich-company':
      return resultResponse(
        await handleEnrichCompany(params as unknown as EnrichCompanyInput),
      );
    case 'enqueue-enrich':
      return enqueueEnrichment(params);
    case 'watch':
      return resultResponse(
        await handleWatchCompany(params as unknown as WatchCompanyInput),
      );
    case 'watch-many':
      return watchCompanies(params);
    case 'track-page':
      return resultResponse(
        await trackPage(params as unknown as TrackPageInput),
      );
    case 'set-page-active': {
      if (typeof params.trackedPageId !== 'string') {
        return badRequest('trackedPageId is required.');
      }

      return resultResponse(
        await setTrackedPageActive(
          params.trackedPageId,
          params.isActive !== false,
        ),
      );
    }
    case 'check-pages': {
      if (typeof params.companyId !== 'string') {
        return badRequest('companyId is required.');
      }

      return resultResponse(await requestCompanyPageChecks(params.companyId));
    }
    case 'scan-news':
      return resultResponse(
        await handleScanCompanyNews(params as unknown as ScanCompanyNewsInput),
      );
    case 'find-people':
      return resultResponse(
        await handleFindPeople(params as unknown as FindPeopleInput),
      );
    case 'find-companies':
      return resultResponse(
        await handleFindCompanies({
          ...(params as unknown as FindCompaniesInput),
          createRecords: false,
        }),
      );
    case 'create-prospects': {
      const candidates = Array.isArray(params.candidates)
        ? (params.candidates as CompanyCandidate[]).filter(
            (candidate) =>
              typeof candidate?.domain === 'string' &&
              typeof candidate?.name === 'string',
          )
        : [];

      if (candidates.length === 0) {
        return badRequest('candidates is required.');
      }

      return resultResponse(
        await createProspects({
          query: typeof params.query === 'string' ? params.query : '',
          candidates: candidates.slice(0, 50),
        }),
      );
    }
    case 'backfill':
      return resultResponse(await queueBackfill());
    case 'test-extraction':
      return resultResponse(
        await testExtraction(typeof params.url === 'string' ? params.url : ''),
      );
    default:
      return badRequest(
        `Unsupported Firecrawl action: "${String(action ?? '')}"`,
      );
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.apiRoute,
  name: 'firecrawl_api_route',
  description:
    'Authenticated HTTP endpoint bridging Twenty front components to the Firecrawl app.',
  timeoutSeconds: 300,
  handler,
  httpRouteTriggerSettings: {
    path: '/firecrawl/execute',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
