import { describe, expect, it } from 'vitest';

import {
  DEFAULT_REACHER_CONFIG,
  getReacherConfig,
} from 'src/utils/get-reacher-config';

describe('getReacherConfig', () => {
  it('defaults to a self-hosted instance with automation off', () => {
    expect(getReacherConfig({})).toEqual({
      ...DEFAULT_REACHER_CONFIG,
      apiToken: undefined,
    });
    expect(DEFAULT_REACHER_CONFIG).toMatchObject({
      apiUrl: 'http://reacher:8080',
      verifyOnCreate: false,
      verifyOnEmailChange: false,
      backfillEnabled: false,
    });
  });

  it('parses the injected string values', () => {
    expect(
      getReacherConfig({
        REACHER_API_URL: ' https://api.reacher.email/// ',
        REACHER_API_TOKEN: '  secret ',
        REACHER_API_VERSION: 'v0',
        REACHER_REQUESTS_PER_MINUTE: '30',
        REACHER_DAILY_LIMIT: '0',
        REACHER_VERIFY_ON_CREATE: 'true',
        REACHER_VERIFY_ON_EMAIL_CHANGE: 'false',
      }),
    ).toMatchObject({
      apiUrl: 'https://api.reacher.email',
      apiToken: 'secret',
      apiVersion: 'v0',
      requestsPerMinute: 30,
      dailyLimit: 0,
      verifyOnCreate: true,
      verifyOnEmailChange: false,
    });
  });

  it('keeps the request timeout inside the worker timeout', () => {
    expect(
      getReacherConfig({ REACHER_REQUEST_TIMEOUT_MS: '300000' }).requestTimeoutMs,
    ).toBe(80_000);
    expect(
      getReacherConfig({ REACHER_REQUEST_TIMEOUT_MS: '10' }).requestTimeoutMs,
    ).toBe(5_000);
  });

  it('falls back to defaults for values that are not numbers', () => {
    expect(
      getReacherConfig({ REACHER_REQUESTS_PER_MINUTE: 'fast' }).requestsPerMinute,
    ).toBe(DEFAULT_REACHER_CONFIG.requestsPerMinute);
  });
});
