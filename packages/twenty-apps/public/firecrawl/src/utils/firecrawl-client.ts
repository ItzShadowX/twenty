import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import {
  type FirecrawlCrawlStartResponse,
  type FirecrawlCrawlStatusResponse,
  type FirecrawlHealthResult,
  type FirecrawlMapApiResponse,
  type FirecrawlRuntimeConfig,
  type FirecrawlScrapeApiResponse,
  type FirecrawlSearchApiResponse,
} from 'src/types/firecrawl.types';

const DEFAULT_BASE_URL = 'http://firecrawl:3002';
const DEFAULT_CRAWL_LIMIT = 10;
const DEFAULT_TIMEOUT_MS = 45_000;

export const normalizeBaseUrl = (rawUrl?: string): string => {
  const trimmed = (rawUrl ?? '').trim();

  if (!trimmed) {
    return DEFAULT_BASE_URL;
  }

  return trimmed.replace(/\/+$/, '');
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
  const baseUrl = normalizeBaseUrl(process.env[FIRECRAWL_VARIABLE_NAMES.baseUrl]);
  const apiKey = process.env[FIRECRAWL_VARIABLE_NAMES.apiKey]?.trim() || undefined;
  const rawOnlyMain = process.env[FIRECRAWL_VARIABLE_NAMES.onlyMainContent];
  const onlyMainContent =
    rawOnlyMain === undefined ? true : rawOnlyMain.toLowerCase() !== 'false';
  const rawLimit = Number(
    process.env[FIRECRAWL_VARIABLE_NAMES.defaultCrawlLimit],
  );
  const defaultCrawlLimit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : DEFAULT_CRAWL_LIMIT;
  const rawTimeout = Number(process.env[FIRECRAWL_VARIABLE_NAMES.timeoutMs]);
  const timeoutMs =
    Number.isFinite(rawTimeout) && rawTimeout >= 5_000
      ? Math.min(rawTimeout, 120_000)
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
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? config.timeoutMs,
  );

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

      throw new Error(`Firecrawl API error (${response.status}): ${errorDetail}`);
    }

    return parsed as TResponse;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(
        `Firecrawl request timed out after ${options.timeoutMs ?? config.timeoutMs}ms (${path})`,
      );
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export const checkFirecrawlHealth = async (): Promise<FirecrawlHealthResult> => {
  const config = getFirecrawlConfig();
  const startedAt = Date.now();

  try {
    const [livenessRes, readinessRes] = await Promise.all([
      fetch(`${config.baseUrl}/health/liveness`, {
        signal: AbortSignal.timeout(5_000),
      }),
      fetch(`${config.baseUrl}/health/readiness`, {
        signal: AbortSignal.timeout(5_000),
      }),
    ]);

    const livenessOk = livenessRes.ok;
    const readinessOk = readinessRes.ok;

    return {
      success: livenessOk && readinessOk,
      baseUrl: config.baseUrl,
      livenessOk,
      readinessOk,
      latencyMs: Date.now() - startedAt,
      error:
        livenessOk && readinessOk
          ? undefined
          : `Health check failed (liveness=${livenessRes.status}, readiness=${readinessRes.status})`,
    };
  } catch (error) {
    return {
      success: false,
      baseUrl: config.baseUrl,
      livenessOk: false,
      readinessOk: false,
      latencyMs: Date.now() - startedAt,
      error:
        error instanceof Error
          ? error.message
          : 'Unable to connect to Firecrawl instance',
    };
  }
};

export const firecrawlScrape = async (params: {
  url: string;
  onlyMainContent?: boolean;
  includeLinks?: boolean;
  waitFor?: number;
  includeTags?: string[];
  excludeTags?: string[];
}): Promise<FirecrawlScrapeApiResponse> => {
  const config = getFirecrawlConfig();
  const formats: string[] = ['markdown'];

  if (params.includeLinks !== false) {
    formats.push('links');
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
  });
};

export const firecrawlMap = async (params: {
  url: string;
  search?: string;
  limit?: number;
  includeSubdomains?: boolean;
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
  });
};

export const firecrawlStartCrawl = async (params: {
  url: string;
  limit?: number;
  maxDiscoveryDepth?: number;
  includePaths?: string[];
  excludePaths?: string[];
  onlyMainContent?: boolean;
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

  return firecrawlRequest<FirecrawlCrawlStartResponse>('/v2/crawl', {
    method: 'POST',
    body,
  });
};

export const firecrawlGetCrawlStatus = async (
  jobId: string,
): Promise<FirecrawlCrawlStatusResponse> =>
  firecrawlRequest<FirecrawlCrawlStatusResponse>(
    `/v2/crawl/${encodeURIComponent(jobId)}`,
    {
      method: 'GET',
      timeoutMs: 20_000,
    },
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

  return firecrawlRequest<FirecrawlSearchApiResponse>('/v2/search', {
    method: 'POST',
    body,
  });
};
