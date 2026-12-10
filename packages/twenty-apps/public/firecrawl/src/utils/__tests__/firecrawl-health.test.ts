import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkFirecrawlHealth,
  isFirecrawlCloudUrl,
} from 'src/utils/firecrawl-client';

const setConnection = ({
  baseUrl,
  apiKey,
}: {
  baseUrl?: string;
  apiKey?: string;
}) => {
  vi.stubEnv('FIRECRAWL_BASE_URL', baseUrl ?? '');
  vi.stubEnv('FIRECRAWL_API_KEY', apiKey ?? '');
};

const mockFetch = (responses: Record<string, Response>) => {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    const match = Object.keys(responses).find((path) => url.endsWith(path));

    if (!match) {
      throw new Error(`Unexpected request to ${url}`);
    }

    return responses[match];
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('isFirecrawlCloudUrl', () => {
  it('recognizes the Cloud API host only', () => {
    expect(isFirecrawlCloudUrl('https://api.firecrawl.dev')).toBe(true);
    expect(isFirecrawlCloudUrl('http://firecrawl:3002')).toBe(false);
    expect(isFirecrawlCloudUrl('not a url')).toBe(false);
  });
});

describe('checkFirecrawlHealth', () => {
  it('defaults to Cloud and asks for a key when none is set', async () => {
    setConnection({});
    const fetchMock = mockFetch({});

    const result = await checkFirecrawlHealth();

    expect(result).toMatchObject({
      success: false,
      isCloud: true,
      hasApiKey: false,
    });
    expect(result.error).toMatch(/API key/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks Cloud through credit usage and returns remaining credits', async () => {
    setConnection({ apiKey: 'fc-test' });
    const fetchMock = mockFetch({
      '/v2/team/credit-usage': Response.json({
        success: true,
        data: { remainingCredits: 4200 },
      }),
    });

    const result = await checkFirecrawlHealth();

    expect(result).toMatchObject({ success: true, remainingCredits: 4200 });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: { Authorization: 'Bearer fc-test' },
    });
  });

  it('reports a rejected Cloud key', async () => {
    setConnection({ apiKey: 'fc-bad' });
    mockFetch({
      '/v2/team/credit-usage': new Response(null, { status: 401 }),
    });

    const result = await checkFirecrawlHealth();

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/rejected the API key/);
  });

  it('checks self-hosted instances through liveness and readiness', async () => {
    setConnection({ baseUrl: 'http://firecrawl:3002' });
    mockFetch({
      '/health/liveness': new Response('ok'),
      '/health/readiness': new Response(null, { status: 503 }),
    });

    const result = await checkFirecrawlHealth();

    expect(result).toMatchObject({ success: false, isCloud: false });
    expect(result.error).toMatch(/readiness=503/);
  });
});
