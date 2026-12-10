import { defineSkill } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSkill({
  universalIdentifier: UI_IDS.firecrawlResearchSkill,
  name: 'firecrawl-web-intelligence',
  label: 'Firecrawl Web Intelligence',
  description:
    'Scrape web pages, map domains, crawl documentation or company sites, search the web, and enrich Twenty Company records using Firecrawl (Cloud or self-hosted).',
  icon: 'IconFlame',
  content: [
    'You have access to a Firecrawl v2 engine (Cloud or self-hosted) integrated directly into Twenty.',
    '',
    'Available Firecrawl tools:',
    '- `firecrawl_scrape`: Scrape a single URL into clean Markdown and extract discovered links. Set `saveToCrm: true` (and optional `companyId` or `personId`) to persist the capture in the Web Scrapes object.',
    '- `firecrawl_map`: Discover URLs on a domain quickly (supports an optional `search` keyword filter, e.g., "pricing", "about", "careers").',
    '- `firecrawl_crawl`: Multi-page site crawl with `limit` and `maxDiscoveryDepth`. Returns scraped pages immediately when `waitForCompletion: true` (default) or returns a `jobId` for larger crawls.',
    '- `firecrawl_crawl_status`: Poll or cancel an async Firecrawl crawl job using its `jobId`, optionally syncing the result into an existing `webScrapeId` record.',
    '- `firecrawl_search`: Search the web via Firecrawl and optionally scrape full Markdown content for each result (`scrapeContent: true`).',
    '- `firecrawl_enrich_company`: Given a Twenty `companyId`, automatically reads the company domain, scrapes the homepage and key subpages, extracts social profiles and contact emails, saves a linked Web Scrape record, and updates `firecrawlSummary` and `firecrawlLastScrapedAt` on the Company.',
    '',
    'Guidelines:',
    '- When asked to research or enrich a Company in Twenty, prefer `firecrawl_enrich_company` with the Company ID.',
    '- When looking for a specific section on a large website (like pricing or docs), call `firecrawl_map` with a `search` filter first, then `firecrawl_scrape` the best matching URL.',
    '- Keep `limit` modest (3-10 pages) when crawling unless the user explicitly requests a larger crawl.',
    '- Always cite source URLs and note when results were saved to the Web Scrapes object.',
  ].join('\n'),
});
