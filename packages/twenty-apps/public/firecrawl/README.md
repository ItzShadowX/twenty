# Firecrawl for Twenty

Firecrawl web scraping, site mapping, crawling, web search, and company enrichment integrated directly into Twenty.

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

Works with Firecrawl Cloud or a self-hosted Firecrawl instance. Set the connection under **Settings → Apps → Firecrawl → Connection**:

- **Firecrawl Cloud** (default): keep the API URL at `https://api.firecrawl.dev` and add your API key. The connection check verifies the key and shows remaining credits.
- **Self-hosted**: set the API URL to your instance (for example `http://firecrawl:3002` on the same Docker network). The API key is optional. The connection check uses `/health/liveness` and `/health/readiness`.

Other variables, under **Settings → Applications → Firecrawl**:

- `FIRECRAWL_ONLY_MAIN_CONTENT` (default: `true`)
- `FIRECRAWL_DEFAULT_CRAWL_LIMIT` (default: `10`)
- `FIRECRAWL_TIMEOUT_MS` (default: `45000`, max `50000` so each run can save its result within the 60s function limit)

The app saves results through Twenty's REST API. If your public URL is behind a proxy that blocks requests from the server itself (for example an IP allowlist), set `SERVER_INTERNAL_URL` on the Twenty server (for example `http://server:3000` in Docker Compose) so app functions call Twenty directly.
