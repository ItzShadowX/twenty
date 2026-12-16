import { describe, expect, it, vi } from 'vitest';

import {
  buildAuditRequestUrl,
  LighthouseRequestError,
  runLighthouse,
} from 'src/utils/lighthouse-client';
import {
  DEFAULT_LIGHTHOUSE_CONFIG,
  getLighthouseConfig,
  PAGESPEED_API_URL,
} from 'src/utils/lighthouse-config';

const RUNNER_URL = 'http://lighthouse-runner:8080/runPagespeed';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('buildAuditRequestUrl', () => {
  it('sends the Google key as a query parameter with every category', () => {
    const url = new URL(
      buildAuditRequestUrl({
        config: { ...DEFAULT_LIGHTHOUSE_CONFIG, apiKey: 'google-key' },
        url: 'https://acme.com/',
        strategy: 'MOBILE',
      }),
    );

    expect(url.origin + url.pathname).toBe(PAGESPEED_API_URL);
    expect(url.searchParams.get('url')).toBe('https://acme.com/');
    expect(url.searchParams.get('strategy')).toBe('mobile');
    expect(url.searchParams.getAll('category')).toEqual([
      'PERFORMANCE',
      'ACCESSIBILITY',
      'BEST_PRACTICES',
      'SEO',
    ]);
    expect(url.searchParams.get('key')).toBe('google-key');
  });

  it('keeps a runner token out of the URL', () => {
    const url = new URL(
      buildAuditRequestUrl({
        config: {
          ...DEFAULT_LIGHTHOUSE_CONFIG,
          apiUrl: RUNNER_URL,
          apiKey: 'runner-token',
        },
        url: 'https://acme.com/',
        strategy: 'DESKTOP',
      }),
    );

    expect(url.searchParams.get('key')).toBeNull();
    expect(url.searchParams.get('strategy')).toBe('desktop');
  });
});

describe('runLighthouse', () => {
  it('sends the runner token as a bearer header', async () => {
    const fetchImplementation = vi
      .fn()
      .mockResolvedValue(jsonResponse({ lighthouseResult: {} }));

    await runLighthouse({
      config: {
        ...DEFAULT_LIGHTHOUSE_CONFIG,
        apiUrl: RUNNER_URL,
        apiKey: 'runner-token',
      },
      url: 'https://acme.com/',
      strategy: 'MOBILE',
      fetchImplementation,
    });

    expect(fetchImplementation.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer runner-token',
    );
  });

  it('explains an exhausted Google quota', async () => {
    const fetchImplementation = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: { code: 429, message: 'Quota exceeded' } }, 429),
      );

    await expect(
      runLighthouse({
        config: DEFAULT_LIGHTHOUSE_CONFIG,
        url: 'https://acme.com/',
        strategy: 'MOBILE',
        fetchImplementation,
      }),
    ).rejects.toThrow(
      'Google PageSpeed quota reached. Add your own API key in Settings, or try again later.',
    );
  });

  it('reports a site that cannot be loaded', async () => {
    const fetchImplementation = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 500,
            message:
              'Lighthouse returned error: FAILED_DOCUMENT_REQUEST. Lighthouse was unable to reliably load the page you requested.',
          },
        },
        500,
      ),
    );

    const error = await runLighthouse({
      config: DEFAULT_LIGHTHOUSE_CONFIG,
      url: 'https://acme.com/',
      strategy: 'MOBILE',
      fetchImplementation,
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(LighthouseRequestError);
    expect((error as LighthouseRequestError).message).toMatch(
      /could not be loaded/,
    );
  });

  it('reports a network failure with the API origin', async () => {
    const fetchImplementation = vi
      .fn()
      .mockRejectedValue(new TypeError('fetch failed'));

    await expect(
      runLighthouse({
        config: { ...DEFAULT_LIGHTHOUSE_CONFIG, apiUrl: RUNNER_URL },
        url: 'https://acme.com/',
        strategy: 'MOBILE',
        fetchImplementation,
      }),
    ).rejects.toThrow(
      'Could not reach Lighthouse at http://lighthouse-runner:8080: fetch failed',
    );
  });
});

describe('getLighthouseConfig', () => {
  it('falls back to defaults and keeps numbers in range', () => {
    expect(
      getLighthouseConfig({
        LIGHTHOUSE_API_URL: ' ',
        LIGHTHOUSE_STRATEGY: 'desktop',
        LIGHTHOUSE_AUDITS_PER_MINUTE: '10000',
        LIGHTHOUSE_REFRESH_AFTER_DAYS: '-5',
        LIGHTHOUSE_AUTO_AUDIT: 'true',
      }),
    ).toEqual({
      apiUrl: PAGESPEED_API_URL,
      apiKey: undefined,
      strategy: 'DESKTOP',
      auditsPerMinute: 10000,
      autoAudit: true,
      refreshAfterDays: 0,
      refreshesPerDay: 200,
      auditAttempts: 4,
    });
  });
});
