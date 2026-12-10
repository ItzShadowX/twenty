import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { kvSetMock } = vi.hoisted(() => ({ kvSetMock: vi.fn() }));

vi.mock('twenty-sdk/logic-function', () => ({
  ai: {
    generate: vi.fn().mockResolvedValue({ success: false, error: 'No model.' }),
  },
  kv: {
    get: vi.fn().mockResolvedValue(undefined),
    set: kvSetMock,
    delete: vi.fn(),
  },
}));

import { COMPANY_PROFILE_SCHEMA } from 'src/extraction/extraction-schemas';
import { scrapeWithExtraction } from 'src/extraction/structured-extraction';

const PAGE = {
  markdown: '# Acme',
  metadata: { title: 'Acme', statusCode: 200 },
};

const stubResponses = (...responses: { status: number; body: unknown }[]) => {
  const queue = [...responses];

  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const next = queue.shift() ?? responses[responses.length - 1];

      return {
        ok: next.status < 400,
        status: next.status,
        statusText: 'status',
        text: async () => JSON.stringify(next.body),
      };
    }),
  );
};

describe('scrapeWithExtraction in automatic mode', () => {
  beforeEach(() => {
    kvSetMock.mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps JSON mode on after a transient failure', async () => {
    stubResponses(
      {
        status: 500,
        body: { success: false, error: 'TypeError: fetch failed' },
      },
      { status: 200, body: { success: true, data: PAGE } },
    );

    const result = await scrapeWithExtraction({
      url: 'https://acme.com',
      schema: COMPANY_PROFILE_SCHEMA,
    });

    expect(result).toMatchObject({ success: true, engine: 'twenty' });
    expect(kvSetMock).not.toHaveBeenCalled();
  });

  it('turns JSON mode off when Firecrawl answers without JSON', async () => {
    stubResponses({ status: 200, body: { success: true, data: PAGE } });

    const result = await scrapeWithExtraction({
      url: 'https://acme.com',
      schema: COMPANY_PROFILE_SCHEMA,
    });

    expect(result).toMatchObject({ success: true, engine: 'twenty' });
    expect(kvSetMock).toHaveBeenCalledTimes(1);
  });

  it('turns JSON mode off when Firecrawl reports an LLM error', async () => {
    stubResponses(
      {
        status: 500,
        body: { success: false, error: 'OPENAI_API_KEY is not configured' },
      },
      { status: 200, body: { success: true, data: PAGE } },
    );

    await scrapeWithExtraction({
      url: 'https://acme.com',
      schema: COMPANY_PROFILE_SCHEMA,
    });

    expect(kvSetMock).toHaveBeenCalledTimes(1);
  });
});
