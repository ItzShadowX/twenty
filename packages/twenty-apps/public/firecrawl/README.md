# Firecrawl for Twenty

Self-hosted Firecrawl v2 web scraping, site mapping, crawling, web search, and company enrichment integrated directly into Twenty.

## Capabilities

- **Web Scrapes object** (`webScrapes`) with full Markdown capture, summary, discovered links, status tracking, and relations to **Companies** and **People**.
- **Company enrichment fields**: `firecrawlSummary` and `firecrawlLastScrapedAt` on the standard `Company` object.
- **6 AI Agent tools & Workflow actions**:
  - `firecrawl_scrape` — Scrape any URL to clean Markdown + links.
  - `firecrawl_map` — Discover URLs on a website with optional keyword filter.
  - `firecrawl_crawl` — Crawl multiple pages with depth/limit controls.
  - `firecrawl_crawl_status` — Poll or cancel async crawl jobs and sync to CRM records.
  - `firecrawl_search` — Web search via Firecrawl with optional full-page scraping.
  - `firecrawl_enrich_company` — Scrape a company's domain + key subpages, extract contacts/social URLs, save a `WebScrape`, and update the Company.
- **Native UI**:
  - **Settings → Firecrawl**: Interactive Firecrawl Workbench (Scrape, Map, Crawl, Search) + live connection check.
  - **Company Record Page → Firecrawl tab**: One-click Enrich, Scrape, Map, Crawl, and history viewer.
  - **Company Command Menu (⌘K)**: *Scrape with Firecrawl* side panel for single or multi-selected companies.
  - **Web Scrape Record Page**: *Captured Content* preview tab with Markdown and clickable links.
- **AI Skill**: `firecrawl-web-intelligence` guiding Twenty's AI Agent on using Firecrawl tools.
- **Health Check**: Monitors `/health/liveness` and `/health/readiness` on the configured Firecrawl instance.

## Configuration

Configure under **Settings → Applications → Firecrawl** (defaults target the internal Docker network):

- `FIRECRAWL_BASE_URL` (default: `http://firecrawl:3002`)
- `FIRECRAWL_API_KEY` (optional, blank for local self-hosted)
- `FIRECRAWL_ONLY_MAIN_CONTENT` (default: `true`)
- `FIRECRAWL_DEFAULT_CRAWL_LIMIT` (default: `10`)
- `FIRECRAWL_TIMEOUT_MS` (default: `45000`)
