import { describe, expect, it, vi } from 'vitest';

import { type ReacherConfig } from 'src/types/verification.types';
import { SAFE_RESPONSE } from 'src/utils/__tests__/reacher-fixtures';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import {
  checkEmailWithReacher,
  getReacherVersion,
} from 'src/utils/reacher-client';
import { ReacherRequestError } from 'src/utils/reacher-request-error';

const CONFIG: ReacherConfig = {
  ...DEFAULT_REACHER_CONFIG,
  apiUrl: 'http://reacher:8080',
  apiToken: 'shh',
};

const respond = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  vi.fn().mockResolvedValue(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers,
    }),
  );

const captureError = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error as ReacherRequestError;
  }

  throw new Error('Expected the request to fail');
};

describe('checkEmailWithReacher', () => {
  it('posts the email to the configured version with both auth headers', async () => {
    const fetchImplementation = respond(200, SAFE_RESPONSE);

    const response = await checkEmailWithReacher({
      email: 'jane@acme.com',
      config: CONFIG,
      fetchImplementation,
    });

    expect(response.is_reachable).toBe('safe');
    expect(fetchImplementation).toHaveBeenCalledWith(
      'http://reacher:8080/v1/check_email',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ to_email: 'jane@acme.com' }),
        headers: expect.objectContaining({
          'x-reacher-secret': 'shh',
          Authorization: 'shh',
        }),
      }),
    );
  });

  it('sends no auth headers when no secret is configured', async () => {
    const fetchImplementation = respond(200, SAFE_RESPONSE);

    await checkEmailWithReacher({
      email: 'jane@acme.com',
      config: { ...CONFIG, apiToken: undefined, apiVersion: 'v0' },
      fetchImplementation,
    });

    const [url, init] = fetchImplementation.mock.calls[0];

    expect(url).toBe('http://reacher:8080/v0/check_email');
    expect(init.headers).not.toHaveProperty('x-reacher-secret');
  });

  it.each([
    [401, 'auth', false],
    [403, 'auth', false],
    [429, 'rate-limit', true],
    [402, 'rate-limit', true],
    [500, 'transient', true],
    [503, 'transient', true],
    [400, 'permanent', false],
    [422, 'permanent', false],
  ])('classifies HTTP %i as %s', async (status, kind, isRetryable) => {
    const error = await captureError(
      checkEmailWithReacher({
        email: 'jane@acme.com',
        config: CONFIG,
        fetchImplementation: respond(status, { error: 'nope' }),
      }),
    );

    expect(error).toBeInstanceOf(ReacherRequestError);
    expect(error.kind).toBe(kind);
    expect(error.status).toBe(status);
    expect(error.isRetryable).toBe(isRetryable);
  });

  it('reads Retry-After on rate limits', async () => {
    const error = await captureError(
      checkEmailWithReacher({
        email: 'jane@acme.com',
        config: CONFIG,
        fetchImplementation: respond(429, '', { 'Retry-After': '7' }),
      }),
    );

    expect(error.retryAfterMs).toBe(7000);
  });

  it('rejects a body without a known is_reachable value', async () => {
    const error = await captureError(
      checkEmailWithReacher({
        email: 'jane@acme.com',
        config: CONFIG,
        fetchImplementation: respond(200, { is_reachable: 'maybe' }),
      }),
    );

    expect(error.kind).toBe('invalid-response');
    expect(error.isRetryable).toBe(false);
  });

  it('treats network failures as transient', async () => {
    const error = await captureError(
      checkEmailWithReacher({
        email: 'jane@acme.com',
        config: CONFIG,
        fetchImplementation: vi
          .fn()
          .mockRejectedValue(new TypeError('getaddrinfo ENOTFOUND reacher')),
      }),
    );

    expect(error.kind).toBe('transient');
    expect(error.message).toContain('ENOTFOUND');
  });

  it('aborts requests that exceed the timeout', async () => {
    vi.useFakeTimers();

    const fetchImplementation = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          );
        }),
    );

    const pending = captureError(
      checkEmailWithReacher({
        email: 'slow@acme.com',
        config: { ...CONFIG, requestTimeoutMs: 5000 },
        fetchImplementation,
      }),
    );

    await vi.advanceTimersByTimeAsync(5000);
    const error = await pending;

    vi.useRealTimers();

    expect(error.kind).toBe('transient');
    expect(error.message).toBe('Reacher did not answer within 5 s.');
  });
});

describe('getReacherVersion', () => {
  it('returns the version string', async () => {
    await expect(
      getReacherVersion({
        config: CONFIG,
        fetchImplementation: respond(200, '"0.11.6"'),
      }),
    ).resolves.toBe('0.11.6');
  });

  it('reports a rejected secret as an auth error', async () => {
    const error = await captureError(
      getReacherVersion({ config: CONFIG, fetchImplementation: respond(401, '') }),
    );

    expect(error.kind).toBe('auth');
  });
});
