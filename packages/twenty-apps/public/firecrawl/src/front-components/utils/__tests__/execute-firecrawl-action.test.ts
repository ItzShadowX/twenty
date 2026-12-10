import { afterEach, describe, expect, it, vi } from 'vitest';

import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';

const stubRoute = (status: number, body: unknown) => {
  vi.stubEnv('TWENTY_API_URL', 'http://twenty.test');
  vi.stubEnv('TWENTY_APP_ACCESS_TOKEN', 'token');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status })),
  );
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('executeFirecrawlAction', () => {
  it('returns the route result on success', async () => {
    stubRoute(200, { success: true, message: 'Scraped' });

    await expect(executeFirecrawlAction('scrape')).resolves.toEqual({
      success: true,
      message: 'Scraped',
    });
  });

  it('returns the Firecrawl reason from an error response', async () => {
    stubRoute(503, {
      success: false,
      error: 'Firecrawl rejected the API key. Check FIRECRAWL_API_KEY.',
    });

    await expect(executeFirecrawlAction('health')).resolves.toMatchObject({
      success: false,
      error: 'Firecrawl rejected the API key. Check FIRECRAWL_API_KEY.',
    });
  });

  it('throws when the error response is not a Firecrawl result', async () => {
    stubRoute(502, { message: 'Bad gateway' });

    await expect(executeFirecrawlAction('health')).rejects.toThrow(/502/);
  });
});
