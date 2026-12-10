import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import {
  type FirecrawlBatchScrapeStartResponse,
  type FirecrawlCrawlStartResponse,
  type FirecrawlCrawlStatusResponse,
  type FirecrawlHealthResult,
  type FirecrawlJsonFormat,
  type FirecrawlMapApiResponse,
  type FirecrawlRuntimeConfig,
  type FirecrawlScrapeApiResponse,
  type FirecrawlSearchApiResponse,
  type FirecrawlWebhookConfig,
} from 'src/types/firecrawl.types';

export const FIRECRAWL_CLOUD_BASE_URL = 'https://api.firecrawl.dev';

const DEFAULT_BASE_URL = FIRECRAWL_CLOUD_BASE_URL;
const HEALTH_TIMEOUT_MS = 5_000;
const DEFAULT_CRAWL_LIMIT = 10;
const DEFAULT_TIMEOUT_MS = 45_000;
// Logic functions time out at 60s and still need to save the result afterwards.
export const MAX_REQUEST_TIMEOUT_MS = 50_000;

export const normalizeBaseUrl = (rawUrl?: string): string => {
  const trimmed = (rawUrl ?? '').trim();

  if (!trimmed) {
    return DEFAULT_BASE_URL;
  }

  return trimmed.replace(/\/+$/, '');
};

export const isFirecrawlCloudUrl = (baseUrl: string): boolean => {
  try {
    return (
      new URL(baseUrl).hostname === new URL(FIRECRAWL_CLOUD_BASE_URL).hostname
    );
  } catch {
    return false;
  }
};

const describeHttpError = (status: number, detail: string): string => {
  switch (status) {
    case 401:
      return 'Firecrawl rejected the API key. Check FIRECRAWL_API_KEY.';
    case 402:
      return 'Your Firecrawl account is out of credits.';
    case 429:
      return 'Firecrawl rate limit reached. Try again shortly.';
    default:
      return `Firecrawl API error (${status}): ${detail}`;
  }
};

export const normalizeTargetUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();

  if (!trimmed) {
    throw new Error('URL is required.');
  }

  const withProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;

  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }

  return parsed.toString();
};

export const getFirecrawlConfig = (): FirecrawlRuntimeConfig => {
  const baseUrl = normalizeBaseUrl(
    process.env[FIRECRAWL_VARIABLE_NAMES.baseUrl],
  );
  const apiKey =
    process.env[FIRECRAWL_VARIABLE_NAMES.apiKey]?.trim() || undefined;
  const rawOnlyMain = process.env[FIRECRAWL_VARIABLE_NAMES.onlyMainContent];
  const onlyMainContent =
    rawOnlyMain === undefined ? true : rawOnlyMain.toLowerCase() !== 'false';
  const rawLimit = Number(
    process.env[FIRECRAWL_VARIABLE_NAMES.defaultCrawlLimit],
  );
  const defaultCrawlLimit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, 100)
      : DEFAULT_CRAWL_LIMIT;
  const rawTimeout = Number(process.env[FIRECRAWL_VARIABLE_NAMES.timeoutMs]);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 5_000
      ? Math.min(rawTimeout, MAX_REQUEST_TIMEOUT_MS)
      : DEFAULT_TIMEOUT_MS;

  return {
    baseUrl,
    apiKey,
    onlyMainContent,
    defaultCrawlLimit,
    timeoutMs,
  };
};

const buildHeaders = (apiKey?: string): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  return headers;
};

const firecrawlRequest = async <TResponse>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: Record<string, unknown>;
    timeoutMs?: number;
  } = {},
): Promise<TResponse> => {
  const config = getFirecrawlConfig();
  const url = `${config.baseUrl}${path}`;
  const timeoutMs = Math.max(
    Math.min(options.timeoutMs ?? config.timeoutMs, config.timeoutMs),
    1,
  );
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: options.method ?? 'POST',
      headers: buildHeaders(config.apiKey),
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = null;

    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { error: rawText.slice(0, 500) };
      }
    }

    if (!response.ok) {
      const errorDetail =
        typeof parsed === 'object' &&
        parsed !== null &&
        'error' in parsed &&
        typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : `HTTP ${response.status} ${response.statusText}`;

      throw new Error(describeHttpError(response.status, errorDetail));
    }

    return parsed as TResponse;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(
        `Firecrawl request timed out after ${timeoutMs}ms (${path})`,
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

const checkSelfHostedHealth = async (
  config: FirecrawlRuntimeConfig,
): Promise<Pick<FirecrawlHealthResult, 'success' | 'error'>> => {
  const [livenessResponse, readinessResponse] = await Promise.all(
    ['/health/liveness', '/health/readiness'].map((path) =>
      fetch(`${config.baseUrl}${path}`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      }),
    ),
  );
  const success = livenessResponse.ok && readinessResponse.ok;

  return {
    success,
    error: success
      ? undefined
      : `Health check failed (liveness=${livenessResponse.status}, readiness=${readinessResponse.status})`,
  };
};

// Cloud exposes no public health route; credit usage also proves the key works.
const checkCloudHealth = async (
  config: FirecrawlRuntimeConfig,
): Promise<
  Pick<FirecrawlHealthResult, 'success' | 'error' | 'remainingCredits'>
> => {
  if (!config.apiKey) {
    return {
      success: false,
      error:
        'Firecrawl Cloud needs an API key. Add it in the Connection section.',
    };
  }

  const response = await fetch(`${config.baseUrl}/v2/team/credit-usage`, {
    headers: buildHeaders(config.apiKey),
    signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
  });

  if (!response.ok) {
    return {
      success: false,
      error: describeHttpError(response.status, response.statusText),
    };
  }

  const body = (await response.json().catch(() => null)) as {
    data?: { remainingCredits?: number };
  } | null;

  return { success: true, remainingCredits: body?.data?.remainingCredits };
};

export const checkFirecrawlHealth =
  async (): Promise<FirecrawlHealthResult> => {
    const config = getFirecrawlConfig();
    const isCloud = isFirecrawlCloudUrl(config.baseUrl);
    const startedAt = Date.now();
    const base = {
      baseUrl: config.baseUrl,
      isCloud,
      hasApiKey: Boolean(config.apiKey),
    };

    try {
      const result = isCloud
        ? await checkCloudHealth(config)
        : await checkSelfHostedHealth(config);

      return { ...base, ...result, latencyMs: Date.now() - startedAt };
    } catch (error) {
      return {
        ...base,
        success: false,
        latencyMs: Date.now() - startedAt,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to connect to Firecrawl.',
      };
    }
  };

export const firecrawlScrape = async (params: {
  url: string;
  onlyMainContent?: boolean;
  includeLinks?: boolean;
  includeRawHtml?: boolean;
  jsonFormat?: FirecrawlJsonFormat;
  waitFor?: number;
  includeTags?: string[];
  excludeTags?: string[];
  timeoutMs?: number;
}): Promise<FirecrawlScrapeApiResponse> => {
  const config = getFirecrawlConfig();
  const formats: (string | FirecrawlJsonFormat)[] = ['markdown'];

  if (params.includeLinks !== false) {
    formats.push('links');
  }

  if (params.includeRawHtml === true) {
    formats.push('rawHtml');
  }

  if (params.jsonFormat) {
    formats.push(params.jsonFormat);
  }

  const body: Record<string, unknown> = {
    url: normalizeTargetUrl(params.url),
    formats,
    onlyMainContent: params.onlyMainContent ?? config.onlyMainContent,
  };

  if (typeof params.waitFor === 'number' && params.waitFor > 0) {
    body.waitFor = Math.min(params.waitFor, 15_000);
  }

  if (params.includeTags && params.includeTags.length > 0) {
    body.includeTags = params.includeTags;
  }

  if (params.excludeTags && params.excludeTags.length > 0) {
    body.excludeTags = params.excludeTags;
  }

  return firecrawlRequest<FirecrawlScrapeApiResponse>('/v2/scrape', {
    method: 'POST',
    body,
    timeoutMs: params.timeoutMs,
  });
};

export const firecrawlMap = async (params: {
  url: string;
  search?: string;
  limit?: number;
  includeSubdomains?: boolean;
  timeoutMs?: number;
}): Promise<FirecrawlMapApiResponse> => {
  const body: Record<string, unknown> = {
    url: normalizeTargetUrl(params.url),
    limit: Math.min(Math.max(params.limit ?? 50, 1), 500),
  };

  if (params.search?.trim()) {
    body.search = params.search.trim();
  }

  if (typeof params.includeSubdomains === 'boolean') {
    body.includeSubdomains = params.includeSubdomains;
  }

  return firecrawlRequest<FirecrawlMapApiResponse>('/v2/map', {
    method: 'POST',
    body,
    timeoutMs: params.timeoutMs,
  });
};

export const firecrawlStartCrawl = async (params: {
  url: string;
  limit?: number;
  maxDiscoveryDepth?: number;
  includePaths?: string[];
  excludePaths?: string[];
  onlyMainContent?: boolean;
  webhook?: FirecrawlWebhookConfig;
  timeoutMs?: number;
}): Promise<FirecrawlCrawlStartResponse> => {
  const config = getFirecrawlConfig();
  const body: Record<string, unknown> = {
    url: normalizeTargetUrl(params.url),
    limit: Math.min(Math.max(params.limit ?? config.defaultCrawlLimit, 1), 100),
    scrapeOptions: {
      formats: ['markdown', 'links'],
      onlyMainContent: params.onlyMainContent ?? config.onlyMainContent,
    },
  };

  if (
    typeof params.maxDiscoveryDepth === 'number' &&
    params.maxDiscoveryDepth >= 0
  ) {
    body.maxDiscoveryDepth = Math.min(params.maxDiscoveryDepth, 5);
  }

  if (params.includePaths && params.includePaths.length > 0) {
    body.includePaths = params.includePaths;
  }

  if (params.excludePaths && params.excludePaths.length > 0) {
    body.excludePaths = params.excludePaths;
  }

  if (params.webhook) {
    body.webhook = params.webhook;
  }

  return firecrawlRequest<FirecrawlCrawlStartResponse>('/v2/crawl', {
    method: 'POST',
    body,
    timeoutMs: params.timeoutMs,
  });
};

const MAX_RESULT_PAGES = 20;

const toRelativeApiPath = (nextUrl: string): string | null => {
  try {
    const parsed = new URL(nextUrl);

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return nextUrl.startsWith('/') ? nextUrl : null;
  }
};

// Large job results are paginated through `next`; completed jobs are read to the end.
const getJobStatusWithAllPages = async (
  path: string,
  timeoutMs: number,
): Promise<FirecrawlCrawlStatusResponse> => {
  const first = await firecrawlRequest<FirecrawlCrawlStatusResponse>(path, {
    method: 'GET',
    timeoutMs,
  });

  if (first.status !== 'completed') {
    return first;
  }

  const data = [...(first.data ?? [])];
  let next = first.next;
  let pagesRead = 1;

  while (next && pagesRead < MAX_RESULT_PAGES) {
    const nextPath = toRelativeApiPath(next);

    if (!nextPath) {
      break;
    }

    const page = await firecrawlRequest<FirecrawlCrawlStatusResponse>(
      nextPath,
      { method: 'GET', timeoutMs },
    );

    data.push(...(page.data ?? []));
    next = page.next;
    pagesRead += 1;
  }

  return { ...first, data, next: null };
};

export const firecrawlGetCrawlStatus = async (
  jobId: string,
  timeoutMs = 20_000,
): Promise<FirecrawlCrawlStatusResponse> =>
  getJobStatusWithAllPages(`/v2/crawl/${encodeURIComponent(jobId)}`, timeoutMs);

export const firecrawlStartBatchScrape = async (params: {
  urls: string[];
  onlyMainContent?: boolean;
  jsonFormat?: FirecrawlJsonFormat;
  webhook?: FirecrawlWebhookConfig;
  timeoutMs?: number;
}): Promise<FirecrawlBatchScrapeStartResponse> => {
  const config = getFirecrawlConfig();
  const formats: (string | FirecrawlJsonFormat)[] = ['markdown'];

  if (params.jsonFormat) {
    formats.push(params.jsonFormat);
  }

  const body: Record<string, unknown> = {
    urls: params.urls.map((url) => normalizeTargetUrl(url)),
    formats,
    onlyMainContent: params.onlyMainContent ?? config.onlyMainContent,
    ignoreInvalidURLs: true,
  };

  if (params.webhook) {
    body.webhook = params.webhook;
  }

  return firecrawlRequest<FirecrawlBatchScrapeStartResponse>(
    '/v2/batch/scrape',
    { method: 'POST', body, timeoutMs: params.timeoutMs ?? 20_000 },
  );
};

export const firecrawlGetBatchScrapeStatus = async (
  jobId: string,
  timeoutMs = 20_000,
): Promise<FirecrawlCrawlStatusResponse> =>
  getJobStatusWithAllPages(
    `/v2/batch/scrape/${encodeURIComponent(jobId)}`,
    timeoutMs,
  );

export const firecrawlCancelCrawl = async (
  jobId: string,
): Promise<{ status?: string; success?: boolean }> =>
  firecrawlRequest<{ status?: string; success?: boolean }>(
    `/v2/crawl/${encodeURIComponent(jobId)}`,
    {
      method: 'DELETE',
      timeoutMs: 15_000,
    },
  );

export const firecrawlSearch = async (params: {
  query: string;
  limit?: number;
  scrapeContent?: boolean;
  sources?: ('web' | 'news')[];
  tbs?: string;
  timeoutMs?: number;
}): Promise<FirecrawlSearchApiResponse> => {
  const query = params.query.trim();

  if (!query) {
    throw new Error('Search query is required.');
  }

  const body: Record<string, unknown> = {
    query,
    limit: Math.min(Math.max(params.limit ?? 5, 1), 20),
  };

  if (params.scrapeContent) {
    body.scrapeOptions = {
      formats: ['markdown'],
      onlyMainContent: true,
    };
  }

  if (params.sources && params.sources.length > 0) {
    body.sources = params.sources.map((type) => ({ type }));
  }

  if (params.tbs) {
    body.tbs = params.tbs;
  }

  return firecrawlRequest<FirecrawlSearchApiResponse>('/v2/search', {
    method: 'POST',
    body,
    timeoutMs: params.timeoutMs,
  });
};
