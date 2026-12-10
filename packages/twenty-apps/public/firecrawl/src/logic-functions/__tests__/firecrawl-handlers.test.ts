import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/utils/crm-client', () => ({
  createWebScrapeRecord: vi.fn().mockResolvedValue('scrape-record-1'),
  getCompanyById: vi.fn().mockResolvedValue({
    id: 'company-1',
    name: 'Acme Corp',
    domainName: { primaryLinkUrl: 'https://acme.com' },
  }),
  updateCompanyFirecrawlFields: vi.fn().mockResolvedValue(undefined),
  updateWebScrapeRecord: vi.fn().mockResolvedValue(undefined),
}));

import {
  handleCrawl,
  handleEnrichCompany,
  handleMap,
  handleScrape,
  handleSearch,
} from 'src/logic-functions/handlers/firecrawl-handlers';
import * as crmClient from 'src/utils/crm-client';

describe('firecrawl-handlers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('saves a crawl that outlives the run budget as RUNNING with its job ID', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: string, init?: { method?: string }) => ({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify(
            init?.method === 'GET'
              ? { success: true, status: 'scraping', total: 40, completed: 3 }
              : { success: true, id: 'crawl-job-1' },
          ),
      })),
    );

    const pendingResult = handleCrawl({ url: 'acme.com', companyId: 'company-1' });

    await vi.advanceTimersByTimeAsync(60_000);
    const result = await pendingResult;

    expect(result).toMatchObject({ success: true, jobId: 'crawl-job-1' });
    expect(crmClient.createWebScrapeRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'RUNNING',
        externalJobId: 'crawl-job-1',
      }),
    );
  });

  it('scrapes a URL and saves a WebScrape record', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            success: true,
            data: {
              markdown: '# Acme\nHello world',
              links: ['https://acme.com/about'],
              metadata: {
                title: 'Acme Home',
                description: 'Acme builds widgets',
                statusCode: 200,
              },
            },
          }),
      }),
    );

    const result = await handleScrape({
      url: 'acme.com',
      saveToCrm: true,
      companyId: 'company-1',
    });

    expect(result.success).toBe(true);
    expect(result.title).toBe('Acme Home');
    expect(result.webScrapeId).toBe('scrape-record-1');
    expect(crmClient.createWebScrapeRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: 'SCRAPE',
        status: 'COMPLETED',
        companyId: 'company-1',
      }),
    );
  });

  it('maps a website and returns deduplicated URLs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            success: true,
            links: ['https://acme.com', 'https://acme.com/pricing'],
          }),
      }),
    );

    const result = await handleMap({ url: 'https://acme.com', saveToCrm: false });

    expect(result.success).toBe(true);
    expect(result.count).toBe(2);
  });

  it('runs a web search and normalizes web results', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            success: true,
            data: {
              web: [
                {
                  url: 'https://twenty.com',
                  title: 'Twenty CRM',
                  description: 'Open source CRM',
                },
              ],
            },
          }),
      }),
    );

    const result = await handleSearch({ query: 'Twenty CRM', limit: 3 });

    expect(result.success).toBe(true);
    expect(result.count).toBe(1);
    expect(result.results?.[0].title).toBe('Twenty CRM');
  });

  it('enriches a Company from its domain URL and updates CRM fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            success: true,
            data: {
              markdown:
                '# Acme Corp\nContact sales@acme.com. Follow us at https://linkedin.com/company/acme',
              links: ['https://linkedin.com/company/acme'],
              metadata: {
                title: 'Acme Corp',
                description: 'Enterprise widget platform',
                statusCode: 200,
              },
            },
          }),
      }),
    );

    const result = await handleEnrichCompany({
      companyId: 'company-1',
      includeSubpages: false,
    });

    expect(result.success).toBe(true);
    expect(result.emails).toEqual(['sales@acme.com']);
    expect(result.linkedinUrl).toBe('https://linkedin.com/company/acme');
    expect(crmClient.updateCompanyFirecrawlFields).toHaveBeenCalledWith(
      'company-1',
      expect.objectContaining({
        firecrawlSummary: 'Enterprise widget platform',
      }),
    );
  });
});
