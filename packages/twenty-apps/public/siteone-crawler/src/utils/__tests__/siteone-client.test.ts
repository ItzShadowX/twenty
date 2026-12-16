import { describe, expect, it, vi } from 'vitest';

import {
  createSiteOneClient,
  SiteOneRequestError,
} from 'src/utils/siteone-client';
import {
  DEFAULT_SITEONE_CONFIG,
  getSiteOneConfig,
} from 'src/utils/siteone-config';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const CONFIG = {
  ...DEFAULT_SITEONE_CONFIG,
  apiUrl: 'http://siteone:8080',
  apiToken: 'secret',
};

describe('createSiteOneClient', () => {
  it('starts a crawl with the token and URL limit', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(
          { id: 'crawl-1', status: 'queued', url: 'https://acme.com/' },
          202,
        ),
      );
    const crawl = await createSiteOneClient(CONFIG, fetchMock).startCrawl(
      'https://acme.com/',
      300,
    );

    expect(crawl.id).toBe('crawl-1');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://siteone:8080/crawls',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          url: 'https://acme.com/',
          maxUrls: 300,
          device: 'desktop',
        }),
        headers: expect.objectContaining({ Authorization: 'Bearer secret' }),
      }),
    );
  });

  it('marks a full queue as busy', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: 'The crawl queue is full.' }, 429),
      );

    await expect(
      createSiteOneClient(CONFIG, fetchMock).startCrawl(
        'https://acme.com/',
        300,
      ),
    ).rejects.toMatchObject({
      status: 429,
      isBusy: true,
    });
  });

  it('explains a rejected token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ error: 'Invalid or missing service token.' }, 401),
      );

    await expect(
      createSiteOneClient(CONFIG, fetchMock).getCrawl('crawl-1'),
    ).rejects.toThrow(
      'The SiteOne service rejected the token. Check the API token in Settings.',
    );
  });

  it('treats an unknown probe crawl as a valid token in the health check', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 'ok',
          crawlerVersion: '2.5.1',
          running: 1,
          queued: 2,
          maxConcurrency: 2,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ error: 'Crawl not found.' }, 404));

    await expect(
      createSiteOneClient(CONFIG, fetchMock).checkHealth(),
    ).resolves.toEqual({
      crawlerVersion: '2.5.1',
      running: 1,
      queued: 2,
      maxConcurrency: 2,
    });
  });

  it('fails the health check when the token is rejected', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: 'ok' }))
      .mockResolvedValueOnce(
        jsonResponse({ error: 'Invalid or missing service token.' }, 401),
      );

    await expect(
      createSiteOneClient(CONFIG, fetchMock).checkHealth(),
    ).rejects.toBeInstanceOf(SiteOneRequestError);
  });

  it('reports an unreachable service', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));

    await expect(
      createSiteOneClient(CONFIG, fetchMock).getCrawl('crawl-1'),
    ).rejects.toMatchObject({
      status: null,
      message: expect.stringContaining(
        'Could not reach the SiteOne service at http://siteone:8080',
      ),
    });
  });
});

describe('getSiteOneConfig', () => {
  it('uses defaults when nothing is set', () => {
    expect(getSiteOneConfig({})).toEqual(DEFAULT_SITEONE_CONFIG);
  });

  it('keeps numbers in range and trims the URL', () => {
    expect(
      getSiteOneConfig({
        SITEONE_API_URL: ' http://crawler:9000/ ',
        SITEONE_API_TOKEN: ' token ',
        SITEONE_MAX_URLS: '50000',
        SITEONE_CRAWLS_PER_MINUTE: '0',
        SITEONE_AUTO_AUDIT: 'TRUE',
        SITEONE_REFRESH_AFTER_DAYS: '-4',
      }),
    ).toEqual({
      apiUrl: 'http://crawler:9000',
      apiToken: 'token',
      maxUrls: 50000,
      crawlsPerMinute: 0,
      autoAudit: true,
      refreshAfterDays: 0,
      refreshesPerDay: 100,
      busyStartAttempts: 12,
      crawlTimeLimitMinutes: 180,
    });
  });
});
