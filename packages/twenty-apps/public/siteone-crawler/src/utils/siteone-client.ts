import { isNonEmptyString, isString } from '@sniptt/guards';

import {
  type SiteOneConfig,
  type SiteOneCrawl,
  type SiteOneReport,
} from 'src/types/siteone.types';

const REQUEST_TIMEOUT_MS = 30_000;
const REPORT_TIMEOUT_MS = 60_000;
const MAX_ERROR_DETAIL_LENGTH = 300;
const AUTH_PROBE_CRAWL_ID = '00000000-0000-0000-0000-000000000000';

type FetchImplementation = typeof globalThis.fetch;

type SiteOneHealth = {
  crawlerVersion: string | null;
  running: number;
  queued: number;
  maxConcurrency: number;
};

export class SiteOneRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }

  get isBusy(): boolean {
    return this.status === 429 || this.status === 503;
  }
}

const readErrorDetail = (body: string): string => {
  try {
    const parsed = JSON.parse(body) as { error?: unknown; message?: unknown };

    if (isString(parsed.error)) {
      return parsed.error;
    }

    if (isString(parsed.message)) {
      return parsed.message;
    }
  } catch {
    // Not JSON, keep the raw body.
  }

  return body.trim().slice(0, MAX_ERROR_DETAIL_LENGTH);
};

export const describeHttpError = (status: number, detail: string): string => {
  if (status === 401 || status === 403) {
    return 'The SiteOne service rejected the token. Check the API token in Settings.';
  }

  if (status === 429) {
    return 'The SiteOne crawl queue is full. Try again later.';
  }

  return `SiteOne service request failed (${status})${isNonEmptyString(detail) ? `: ${detail}` : '.'}`;
};

export const createSiteOneClient = (
  config: SiteOneConfig,
  fetchImplementation: FetchImplementation = globalThis.fetch,
) => {
  const request = async <TResult>(
    path: string,
    {
      method = 'GET',
      body,
      timeoutMs = REQUEST_TIMEOUT_MS,
    }: { method?: string; body?: unknown; timeoutMs?: number } = {},
  ): Promise<TResult> => {
    let response: Response;

    try {
      response = await fetchImplementation(`${config.apiUrl}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(isNonEmptyString(config.apiToken)
            ? { Authorization: `Bearer ${config.apiToken}` }
            : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');

      throw new SiteOneRequestError(
        isTimeout
          ? `The SiteOne service did not answer within ${Math.round(timeoutMs / 1000)} seconds.`
          : `Could not reach the SiteOne service at ${config.apiUrl}: ${error instanceof Error ? error.message : String(error)}`,
        null,
      );
    }

    const text = await response.text();

    if (!response.ok) {
      throw new SiteOneRequestError(
        describeHttpError(response.status, readErrorDetail(text)),
        response.status,
      );
    }

    try {
      return JSON.parse(text) as TResult;
    } catch {
      throw new SiteOneRequestError(
        'The SiteOne service returned a response that is not JSON.',
        response.status,
      );
    }
  };

  return {
    startCrawl: (url: string, maxUrls: number) =>
      request<SiteOneCrawl>('/crawls', {
        method: 'POST',
        body: { url, maxUrls, device: 'desktop' },
      }),
    getCrawl: (crawlId: string) =>
      request<SiteOneCrawl>(`/crawls/${encodeURIComponent(crawlId)}`),
    getReport: (crawlId: string) =>
      request<SiteOneReport>(`/crawls/${encodeURIComponent(crawlId)}/report`, {
        timeoutMs: REPORT_TIMEOUT_MS,
      }),
    deleteCrawl: (crawlId: string) =>
      request<unknown>(`/crawls/${encodeURIComponent(crawlId)}`, {
        method: 'DELETE',
      }),
    // /health is public, so a lookup of an unknown crawl tells whether the token is accepted.
    checkHealth: async (): Promise<SiteOneHealth> => {
      const health = await request<Record<string, unknown>>('/health');

      try {
        await request(`/crawls/${AUTH_PROBE_CRAWL_ID}`);
      } catch (error) {
        if (!(error instanceof SiteOneRequestError) || error.status !== 404) {
          throw error;
        }
      }

      return {
        crawlerVersion: isString(health.crawlerVersion)
          ? health.crawlerVersion
          : null,
        running: Number(health.running) || 0,
        queued: Number(health.queued) || 0,
        maxConcurrency: Number(health.maxConcurrency) || 0,
      };
    },
  };
};

export type SiteOneClient = ReturnType<typeof createSiteOneClient>;
