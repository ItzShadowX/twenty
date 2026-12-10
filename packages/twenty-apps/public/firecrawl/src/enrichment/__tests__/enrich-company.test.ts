import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { generateMock } = vi.hoisted(() => ({ generateMock: vi.fn() }));

vi.mock('twenty-sdk/logic-function', () => ({
  ai: { generate: generateMock },
  kv: {
    get: vi.fn().mockResolvedValue(undefined),
    set: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  },
  enqueueJobs: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('src/utils/crm-client', () => ({
  getCompanyById: vi.fn().mockResolvedValue({
    id: 'company-1',
    name: 'Acme Corp',
    domainName: { primaryLinkUrl: 'https://acme.com' },
    linkedinLink: { primaryLinkUrl: '' },
  }),
  updateCompany: vi.fn().mockResolvedValue(undefined),
  upsertCompanyWebScrape: vi.fn().mockResolvedValue('scrape-1'),
  findLatestWebScrape: vi.fn().mockResolvedValue(null),
}));

import { enrichCompany } from 'src/enrichment/enrich-company';
import * as crmClient from 'src/utils/crm-client';

const HOMEPAGE_MARKDOWN =
  '# Acme Corp\nRoute planning for delivery fleets. Contact sales@acme.com.';

type ScrapeBody = { url: string; formats: (string | { type: string })[] };

const stubFirecrawl = (json: Record<string, unknown> | undefined) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: string }) => {
      const body = init?.body ? (JSON.parse(init.body) as ScrapeBody) : null;
      const wantsJson =
        body?.formats?.some((format) => typeof format === 'object') ?? false;
      const payload = url.endsWith('/v2/map')
        ? { success: true, links: [{ url: 'https://acme.com/pricing' }] }
        : {
            success: true,
            data: {
              markdown: HOMEPAGE_MARKDOWN,
              links: [
                'https://acme.com/pricing',
                'https://linkedin.com/company/acme',
              ],
              rawHtml: '<script src="https://js.stripe.com/v3"></script>',
              metadata: { title: 'Acme Corp', statusCode: 200 },
              ...(wantsJson && json ? { json } : {}),
            },
          };

      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify(payload),
      };
    }),
  );
};

describe('enrichCompany', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes the Firecrawl JSON profile to the company', async () => {
    stubFirecrawl({
      summary: 'Acme builds route planning software for delivery fleets.',
      industry: 'Logistics software',
      businessModel: 'B2B',
      pricingModel: 'SUBSCRIPTION',
      startingPrice: '$49/month',
      foundedYear: 2015,
    });

    const result = await enrichCompany({ companyId: 'company-1', maxPages: 1 });

    expect(result).toMatchObject({
      success: true,
      industry: 'Logistics software',
      engine: 'firecrawl',
    });
    expect(generateMock).not.toHaveBeenCalled();
    expect(crmClient.updateCompany).toHaveBeenLastCalledWith(
      'company-1',
      expect.objectContaining({
        firecrawlIndustry: 'Logistics software',
        firecrawlBusinessModel: 'B2B',
        firecrawlPricingModel: 'SUBSCRIPTION',
        firecrawlStartingPrice: '$49/month',
        firecrawlFoundedYear: 2015,
        firecrawlContactEmails: 'sales@acme.com',
        firecrawlTechnologies: expect.stringContaining('Stripe'),
        firecrawlEnrichmentStatus: 'COMPLETED',
        linkedinLink: expect.objectContaining({
          primaryLinkUrl: 'https://linkedin.com/company/acme',
        }),
      }),
    );
  });

  it('falls back to Twenty AI when Firecrawl returns no JSON', async () => {
    stubFirecrawl(undefined);
    generateMock.mockResolvedValue({
      success: true,
      object: {
        summary: 'Fleet routing software.',
        industry: 'Logistics',
        businessModel: 'B2B',
      },
    });

    const result = await enrichCompany({ companyId: 'company-1', maxPages: 0 });

    expect(result).toMatchObject({
      success: true,
      engine: 'twenty',
      industry: 'Logistics',
    });
    expect(generateMock).toHaveBeenCalledTimes(1);
  });

  it('fails with a clear message when the company has no domain', async () => {
    vi.mocked(crmClient.getCompanyById).mockResolvedValueOnce({
      id: 'company-1',
      name: 'Acme',
    });

    const result = await enrichCompany({ companyId: 'company-1' });

    expect(result).toMatchObject({ success: false, status: 400 });
    expect(crmClient.updateCompany).toHaveBeenCalledWith(
      'company-1',
      expect.objectContaining({ firecrawlEnrichmentStatus: 'FAILED' }),
    );
  });
});
