import { type InputJsonSchema } from 'twenty-sdk/define';

export const firecrawlScrapeInputSchema = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      description: 'The full URL of the web page to scrape (e.g., https://acme.com/pricing).',
    },
    onlyMainContent: {
      type: 'boolean',
      description: 'When true, strips navbars, headers, and footers and returns main page content.',
    },
    includeLinks: {
      type: 'boolean',
      description: 'When true (default), also returns all links discovered on the page.',
    },
    waitFor: {
      type: 'number',
      description: 'Optional delay in milliseconds to wait for client-side JavaScript rendering (0-15000).',
    },
    saveToCrm: {
      type: 'boolean',
      description: 'When true (default), saves the scraped result into the Web Scrapes object.',
    },
    companyId: {
      type: 'string',
      description: 'Optional Twenty Company record ID to link the saved Web Scrape to.',
    },
    personId: {
      type: 'string',
      description: 'Optional Twenty Person record ID to link the saved Web Scrape to.',
    },
  },
  required: ['url'],
} as const satisfies InputJsonSchema;

export const firecrawlMapInputSchema = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      description: 'Website root URL or domain to map (e.g., https://acme.com).',
    },
    search: {
      type: 'string',
      description: 'Optional keyword to prioritize matching URLs (e.g., pricing, about, careers).',
    },
    limit: {
      type: 'number',
      description: 'Maximum number of URLs to return (default 50, max 500).',
    },
    includeSubdomains: {
      type: 'boolean',
      description: 'Whether to include subdomains when discovering URLs.',
    },
    saveToCrm: {
      type: 'boolean',
      description: 'When true, saves the discovered URL map into the Web Scrapes object.',
    },
    companyId: {
      type: 'string',
      description: 'Optional Twenty Company record ID to link the saved site map to.',
    },
  },
  required: ['url'],
} as const satisfies InputJsonSchema;

export const firecrawlCrawlInputSchema = {
  type: 'object',
  properties: {
    url: {
      type: 'string',
      description: 'Starting URL for the multi-page crawl.',
    },
    limit: {
      type: 'number',
      description: 'Maximum number of pages to crawl (default 10, max 100).',
    },
    maxDiscoveryDepth: {
      type: 'number',
      description: 'Maximum link depth from the starting URL (0-5).',
    },
    includePaths: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional regex path patterns to include (e.g., ["/docs.*", "/blog.*"]).',
    },
    excludePaths: {
      type: 'array',
      items: { type: 'string' },
      description: 'Optional regex path patterns to exclude.',
    },
    onlyMainContent: {
      type: 'boolean',
      description: 'Strip headers, footers, and navbars from crawled pages.',
    },
    waitForCompletion: {
      type: 'boolean',
      description: 'When true (default), polls until the crawl finishes or the timeout is reached.',
    },
    saveToCrm: {
      type: 'boolean',
      description: 'When true (default), stores the crawl job and content in Web Scrapes.',
    },
    companyId: {
      type: 'string',
      description: 'Optional Twenty Company record ID to link the crawl record to.',
    },
  },
  required: ['url'],
} as const satisfies InputJsonSchema;

export const firecrawlCrawlStatusInputSchema = {
  type: 'object',
  properties: {
    jobId: {
      type: 'string',
      description: 'Firecrawl crawl job ID returned by firecrawl_crawl.',
    },
    cancel: {
      type: 'boolean',
      description: 'Set true to cancel a running crawl job instead of polling it.',
    },
    webScrapeId: {
      type: 'string',
      description: 'Optional Twenty Web Scrape record ID to update with the latest crawl results.',
    },
  },
  required: ['jobId'],
} as const satisfies InputJsonSchema;

export const firecrawlSearchInputSchema = {
  type: 'object',
  properties: {
    query: {
      type: 'string',
      description: 'Search query string.',
    },
    limit: {
      type: 'number',
      description: 'Maximum number of search results to return (1-20, default 5).',
    },
    scrapeContent: {
      type: 'boolean',
      description: 'When true, Firecrawl also scrapes clean Markdown from each search result.',
    },
    saveToCrm: {
      type: 'boolean',
      description: 'When true, saves the search digest into the Web Scrapes object.',
    },
    companyId: {
      type: 'string',
      description: 'Optional Twenty Company record ID to link the saved search digest to.',
    },
    personId: {
      type: 'string',
      description: 'Optional Twenty Person record ID to link the saved search digest to.',
    },
  },
  required: ['query'],
} as const satisfies InputJsonSchema;

export const firecrawlEnrichCompanyInputSchema = {
  type: 'object',
  properties: {
    companyId: {
      type: 'string',
      description: 'Twenty Company record ID to enrich using its domainName website.',
    },
    includeSubpages: {
      type: 'boolean',
      description: 'When true (default), maps the domain to discover key pages like /about and /pricing.',
    },
    maxPages: {
      type: 'number',
      description: 'Maximum number of subpages to scrape in addition to the homepage (0-3, default 1).',
    },
  },
  required: ['companyId'],
} as const satisfies InputJsonSchema;
