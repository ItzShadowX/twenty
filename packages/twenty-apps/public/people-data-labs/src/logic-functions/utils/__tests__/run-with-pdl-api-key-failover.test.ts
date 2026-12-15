import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  resetPdlApiKeyCooldowns,
  runWithPdlApiKeyFailover,
} from 'src/logic-functions/utils/run-with-pdl-api-key-failover';

const respondWith =
  (httpStatusByApiKey: Record<string, number>) => async (apiKey: string) => ({
    httpStatus: httpStatusByApiKey[apiKey],
    result: `${apiKey}:${httpStatusByApiKey[apiKey]}`,
  });

describe('runWithPdlApiKeyFailover', () => {
  beforeEach(() => {
    process.env.PDL_API_KEY = 'key-a,key-b,key-c';
    resetPdlApiKeyCooldowns();
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.PDL_API_KEY;
  });

  it('uses the first key when it succeeds', async () => {
    const send = vi.fn(respondWith({ 'key-a': 200 }));

    await expect(runWithPdlApiKeyFailover(send)).resolves.toBe('key-a:200');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('does not fail over on a not-found result', async () => {
    const send = vi.fn(respondWith({ 'key-a': 404 }));

    await expect(runWithPdlApiKeyFailover(send)).resolves.toBe('key-a:404');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('fails over on account, rate-limit and server errors', async () => {
    const send = vi.fn(
      respondWith({ 'key-a': 402, 'key-b': 500, 'key-c': 200 }),
    );

    await expect(runWithPdlApiKeyFailover(send)).resolves.toBe('key-c:200');
    expect(send.mock.calls.map(([apiKey]) => apiKey)).toEqual([
      'key-a',
      'key-b',
      'key-c',
    ]);
  });

  it('returns the last error when every key fails', async () => {
    const send = vi.fn(
      respondWith({ 'key-a': 401, 'key-b': 429, 'key-c': 402 }),
    );

    await expect(runWithPdlApiKeyFailover(send)).resolves.toBe('key-c:402');
  });

  it('skips a key cooling down until its cooldown ends', async () => {
    vi.useFakeTimers();
    await runWithPdlApiKeyFailover(respondWith({ 'key-a': 429, 'key-b': 200 }));

    const send = vi.fn(respondWith({ 'key-a': 200, 'key-b': 200 }));

    await runWithPdlApiKeyFailover(send);
    expect(send).toHaveBeenLastCalledWith('key-b');

    vi.advanceTimersByTime(60_001);
    await runWithPdlApiKeyFailover(send);
    expect(send).toHaveBeenLastCalledWith('key-a');
  });

  it('still tries cooling-down keys when no other key is available', async () => {
    process.env.PDL_API_KEY = 'key-a';
    await runWithPdlApiKeyFailover(respondWith({ 'key-a': 402 }));

    const send = vi.fn(respondWith({ 'key-a': 200 }));

    await expect(runWithPdlApiKeyFailover(send)).resolves.toBe('key-a:200');
  });
});
