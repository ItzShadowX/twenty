export type ReacherErrorKind =
  | 'auth'
  | 'rate-limit'
  | 'transient'
  | 'permanent'
  | 'invalid-response';

export class ReacherRequestError extends Error {
  readonly kind: ReacherErrorKind;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor({
    message,
    kind,
    status,
    retryAfterMs,
  }: {
    message: string;
    kind: ReacherErrorKind;
    status?: number;
    retryAfterMs?: number;
  }) {
    super(message);
    this.name = 'ReacherRequestError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }

  get isRetryable(): boolean {
    return this.kind === 'rate-limit' || this.kind === 'transient';
  }
}

export const classifyReacherStatus = (status: number): ReacherErrorKind => {
  if (status === 401 || status === 403) {
    return 'auth';
  }

  if (status === 402 || status === 429) {
    return 'rate-limit';
  }

  if (status === 408 || status >= 500) {
    return 'transient';
  }

  return 'permanent';
};

export const describeReacherError = ({
  kind,
  status,
  detail,
}: {
  kind: ReacherErrorKind;
  status?: number;
  detail?: string;
}): string => {
  switch (kind) {
    case 'auth':
      return 'Reacher rejected the secret. Check the Reacher secret in the app settings.';
    case 'rate-limit':
      return 'Reacher is rate limiting requests. The verification will be retried.';
    case 'transient':
      return status === undefined
        ? `Could not reach Reacher: ${detail ?? 'network error'}`
        : `Reacher is unavailable (${status}).`;
    case 'invalid-response':
      return 'Unexpected response from Reacher.';
    case 'permanent':
      return `Reacher refused the request (${status ?? 'unknown status'})${detail ? `: ${detail}` : ''}`;
  }
};

export const parseRetryAfterMs = (
  header: string | null,
  now: number = Date.now(),
): number | undefined => {
  if (header === null || header.trim() === '') {
    return undefined;
  }

  const seconds = Number(header);

  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const date = Date.parse(header);

  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
};
