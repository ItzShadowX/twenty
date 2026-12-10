import { defineSkill } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSkill({
  universalIdentifier: UI_IDS.firecrawlResearchSkill,
  name: 'firecrawl-web-intelligence',
  label: 'Firecrawl Web Intelligence',
  description:
    'Enrich companies from their websites, watch them for changes and news, find their people, prospect for similar companies, and scrape, map, crawl or search the web with Firecrawl.',
  icon: 'IconFlame',
  content: [
    'You have Firecrawl tools that turn websites into Twenty CRM data.',
    '',
    'Company tools (prefer these whenever a Company record is involved):',
    '- `firecrawl_enrich_company`: reads a company website and writes a structured profile to the Company (summary, industry, business and pricing model, starting price, products, target customers, founding year, headcount, headquarters, contacts, social links, tech stack, open roles). Takes about a minute.',
    '- `firecrawl_find_people`: adds the people listed on the company website as contacts.',
    '- `firecrawl_find_companies`: finds company websites matching a description (`query`) or similar to an existing company (`similarToCompanyId`). Set `createRecords: true` only when the user asked to add them.',
    '- `firecrawl_watch_company`: starts or stops watching pricing, careers, news, blog and changelog pages. Changes become Web Signal records.',
    '- `firecrawl_company_news`: searches recent news about a company and saves new items as Web Signals.',
    '',
    'Low-level tools:',
    '- `firecrawl_scrape`: one URL to Markdown and links.',
    '- `firecrawl_map`: list URLs on a site, with an optional `search` keyword.',
    '- `firecrawl_crawl` and `firecrawl_crawl_status`: multi-page crawls.',
    '- `firecrawl_search`: web search with optional full-page content.',
    '',
    'Guidelines:',
    '- To research a company already in the CRM, read its Firecrawl fields and recent Web Signals first. Run `firecrawl_enrich_company` only when they are missing or stale.',
    '- To find a specific page on a large site, call `firecrawl_map` with a `search` keyword, then `firecrawl_scrape` the best match.',
    '- Keep crawl limits small (3 to 10 pages) unless the user asks for more.',
    '- Cite source URLs and say which records you created or updated.',
  ].join('\n'),
});
