import { isNonEmptyString, isString } from '@sniptt/guards';

import {
  type ReacherCheckEmailResponse,
  type ReacherConfig,
  type ReacherReachability,
} from 'src/types/verification.types';
import {
  classifyReacherStatus,
  describeReacherError,
  parseRetryAfterMs,
  ReacherRequestError,
} from 'src/utils/reacher-request-error';

const REACHABILITY_VALUES: ReacherReachability[] = [
  'safe',
  'risky',
  'invalid',
  'unknown',
];

const VERSION_TIMEOUT_MS = 5_000;
const MAX_ERROR_DETAIL_LENGTH = 300;

type FetchImplementation = typeof globalThis.fetch;

const buildHeaders = (config: ReacherConfig): Record<string, string> => ({
  'Content-Type': 'application/json',
  Accept: 'application/json',
  // Self-hosted Reacher reads x-reacher-secret, the hosted service reads Authorization.
  ...(isNonEmptyString(config.apiToken)
    ? {
        'x-reacher-secret': config.apiToken,
        Authorization: config.apiToken,
      }
    : {}),
});

const isReacherCheckEmailResponse = (
  value: unknown,
): value is ReacherCheckEmailResponse =>
  value !== null &&
  typeof value === 'object' &&
  REACHABILITY_VALUES.includes(
    (value as { is_reachable?: unknown }).is_reachable as ReacherReachability,
  );

const readErrorDetail = (body: string): string | undefined => {
  if (!isNonEmptyString(body.trim())) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(body) as { error?: unknown; message?: unknown };
    const detail = isString(parsed.error)
      ? parsed.error
      : isString(parsed.message)
        ? parsed.message
        : body;

    return detail.slice(0, MAX_ERROR_DETAIL_LENGTH);
  } catch {
    return body.slice(0, MAX_ERROR_DETAIL_LENGTH);
  }
};

const fetchWithTimeout = async ({
  url,
  init,
  timeoutMs,
  fetchImplementation,
}: {
  url: string;
  init: RequestInit;
  timeoutMs: number;
  fetchImplementation: FetchImplementation;
}): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImplementation(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    const isTimeout = controller.signal.aborted;

    throw new ReacherRequestError({
      kind: 'transient',
      message: isTimeout
        ? `Reacher did not answer within ${Math.round(timeoutMs / 1000)} s.`
        : describeReacherError({
            kind: 'transient',
            detail: error instanceof Error ? error.message : String(error),
          }),
    });
  } finally {
    clearTimeout(timeout);
  }
};

export const checkEmailWithReacher = async ({
  email,
  config,
  fetchImplementation = globalThis.fetch,
}: {
  email: string;
  config: ReacherConfig;
  fetchImplementation?: FetchImplementation;
}): Promise<ReacherCheckEmailResponse> => {
  const response = await fetchWithTimeout({
    url: `${config.apiUrl}/${config.apiVersion}/check_email`,
    init: {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({ to_email: email }),
    },
    timeoutMs: config.requestTimeoutMs,
    fetchImplementation,
  });

  const body = await response.text();

  if (!response.ok) {
    const kind = classifyReacherStatus(response.status);

    throw new ReacherRequestError({
      kind,
      status: response.status,
      retryAfterMs: parseRetryAfterMs(response.headers.get('retry-after')),
      message: describeReacherError({
        kind,
        status: response.status,
        detail: readErrorDetail(body),
      }),
    });
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(body);
  } catch {
    parsed = undefined;
  }

  if (!isReacherCheckEmailResponse(parsed)) {
    throw new ReacherRequestError({
      kind: 'invalid-response',
      status: response.status,
      message: describeReacherError({ kind: 'invalid-response' }),
    });
  }

  return parsed;
};

export const getReacherVersion = async ({
  config,
  fetchImplementation = globalThis.fetch,
}: {
  config: ReacherConfig;
  fetchImplementation?: FetchImplementation;
}): Promise<string | undefined> => {
  const response = await fetchWithTimeout({
    url: `${config.apiUrl}/version`,
    init: { method: 'GET', headers: buildHeaders(config) },
    timeoutMs: VERSION_TIMEOUT_MS,
    fetchImplementation,
  });

  const body = await response.text();

  if (!response.ok) {
    const kind = classifyReacherStatus(response.status);

    throw new ReacherRequestError({
      kind,
      status: response.status,
      message: describeReacherError({
        kind,
        status: response.status,
        detail: readErrorDetail(body),
      }),
    });
  }

  const version = body.trim().replace(/^"|"$/g, '');

  return isNonEmptyString(version) ? version.slice(0, 64) : undefined;
};
