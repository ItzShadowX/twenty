import { isNonEmptyString, isObject, isString } from '@sniptt/guards';

import { type AuditStrategy } from 'src/constants/select-options';
import {
  type LighthouseConfig,
  type PageSpeedResponse,
} from 'src/types/lighthouse.types';
import { isPageSpeedApiUrl } from 'src/utils/lighthouse-config';

export const AUDIT_REQUEST_TIMEOUT_MS = 240_000;

const CATEGORIES = ['PERFORMANCE', 'ACCESSIBILITY', 'BEST_PRACTICES', 'SEO'];
const MAX_ERROR_DETAIL_LENGTH = 300;
// A plain 500 usually means the site itself failed to load, which a retry will not fix.
const RETRYABLE_STATUSES = [429, 502, 503, 504];

type FetchImplementation = typeof globalThis.fetch;

export class LighthouseRequestError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }

  get isRetryable(): boolean {
    return this.status === null || RETRYABLE_STATUSES.includes(this.status);
  }
}

const readErrorDetail = (body: string): string => {
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };

    if (isObject(parsed.error) && isString(parsed.error.message)) {
      return parsed.error.message;
    }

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

export const describeHttpError = ({
  status,
  detail,
  isPageSpeed,
}: {
  status: number;
  detail: string;
  isPageSpeed: boolean;
}): string => {
  if (status === 429) {
    return isPageSpeed
      ? 'Google PageSpeed quota reached. Add your own API key in Settings, or try again later.'
      : 'The Lighthouse runner is busy. Try again in a few minutes.';
  }

  if (status === 401 || status === 403) {
    return isPageSpeed
      ? 'Google rejected the API key. Check that the key is valid and the PageSpeed Insights API is enabled for its project.'
      : 'The Lighthouse runner rejected the token. Check the API key in Settings.';
  }

  // PageSpeed answers 400/500 with the Lighthouse error code when the site itself fails to load.
  if (
    /FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|DNS_FAILURE|NO_FCP/.test(
      detail,
    )
  ) {
    return 'The website could not be loaded. Check that the company domain is correct and the site is online.';
  }

  return `Lighthouse request failed (${status})${isNonEmptyString(detail) ? `: ${detail}` : '.'}`;
};

export const buildAuditRequestUrl = ({
  config,
  url,
  strategy,
  categories = CATEGORIES,
}: {
  config: LighthouseConfig;
  url: string;
  strategy: AuditStrategy;
  categories?: string[];
}): string => {
  const requestUrl = new URL(config.apiUrl);

  requestUrl.searchParams.set('url', url);
  requestUrl.searchParams.set('strategy', strategy.toLowerCase());

  for (const category of categories) {
    requestUrl.searchParams.append('category', category);
  }

  // The self-hosted runner gets its token as a header so it stays out of access logs.
  if (isNonEmptyString(config.apiKey) && isPageSpeedApiUrl(config.apiUrl)) {
    requestUrl.searchParams.set('key', config.apiKey);
  }

  return requestUrl.toString();
};

export const runLighthouse = async ({
  config,
  url,
  strategy,
  categories,
  timeoutMs = AUDIT_REQUEST_TIMEOUT_MS,
  fetchImplementation = globalThis.fetch,
}: {
  config: LighthouseConfig;
  url: string;
  strategy: AuditStrategy;
  categories?: string[];
  timeoutMs?: number;
  fetchImplementation?: FetchImplementation;
}): Promise<PageSpeedResponse> => {
  const isPageSpeed = isPageSpeedApiUrl(config.apiUrl);
  let response: Response;

  try {
    response = await fetchImplementation(
      buildAuditRequestUrl({ config, url, strategy, categories }),
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(isNonEmptyString(config.apiKey) && !isPageSpeed
            ? { Authorization: `Bearer ${config.apiKey}` }
            : {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');

    throw new LighthouseRequestError(
      isTimeout
        ? `Lighthouse did not answer within ${Math.round(timeoutMs / 1000)} seconds.`
        : `Could not reach Lighthouse at ${new URL(config.apiUrl).origin}: ${error instanceof Error ? error.message : String(error)}`,
      null,
    );
  }

  const body = await response.text();

  if (!response.ok) {
    throw new LighthouseRequestError(
      describeHttpError({
        status: response.status,
        detail: readErrorDetail(body),
        isPageSpeed,
      }),
      response.status,
    );
  }

  try {
    return JSON.parse(body) as PageSpeedResponse;
  } catch {
    throw new LighthouseRequestError(
      'Lighthouse returned a response that is not JSON.',
      response.status,
    );
  }
};
