import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  handleCrawl,
  handleCrawlStatus,
  handleEnrichCompany,
  handleHealthCheck,
  handleMap,
  handleScrape,
  handleSearch,
} from 'src/logic-functions/handlers/firecrawl-handlers';
import {
  type CrawlInput,
  type CrawlStatusInput,
  type EnrichCompanyInput,
  type MapInput,
  type ScrapeInput,
  type SearchInput,
} from 'src/types/firecrawl.types';

type FirecrawlExecuteRequest = {
  action?: string;
  params?: Record<string, unknown>;
};

const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const handler = async (event: RoutePayload): Promise<Response> => {
  const body = (event.body ?? {}) as FirecrawlExecuteRequest;
  const action = body.action;
  const params = body.params ?? {};

  switch (action) {
    case 'health': {
      const result = await handleHealthCheck();

      return jsonResponse(result, result.success ? 200 : 503);
    }
    case 'scrape': {
      const result = await handleScrape(params as unknown as ScrapeInput);

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    case 'map': {
      const result = await handleMap(params as unknown as MapInput);

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    case 'crawl': {
      const result = await handleCrawl(params as unknown as CrawlInput);

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    case 'crawl-status': {
      const result = await handleCrawlStatus(
        params as unknown as CrawlStatusInput,
      );

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    case 'search': {
      const result = await handleSearch(params as unknown as SearchInput);

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    case 'enrich-company': {
      const result = await handleEnrichCompany(
        params as unknown as EnrichCompanyInput,
      );

      return jsonResponse(result, result.success ? 200 : (result.status ?? 400));
    }
    default:
      return jsonResponse(
        {
          success: false,
          error: `Unsupported Firecrawl action: "${String(action ?? '')}"`,
        },
        400,
      );
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.apiRoute,
  name: 'firecrawl_api_route',
  description:
    'Authenticated HTTP endpoint bridging Twenty front components to the self-hosted Firecrawl v2 API.',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: '/firecrawl/execute',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
