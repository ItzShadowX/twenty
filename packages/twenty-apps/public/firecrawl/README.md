# Firecrawl for Twenty

Turns company websites into CRM data, powered by Firecrawl Cloud or a self-hosted Firecrawl.

## What it does

- **Company profiles.** Reads the homepage and key pages (about, pricing, contact, careers) and fills structured Company fields: summary, industry, business model, pricing model and starting price, products, target customers, founding year, headcount, headquarters, contact emails and phone, tech stack and open roles. Empty LinkedIn, X, employees and address fields are filled too.
- **Automatic enrichment.** New companies are enriched when created or when their domain changes. A daily job refreshes stale profiles, and **Settings → Automation → Enrich all** backfills existing companies.
- **Website monitoring.** Watch a company to track its pricing, careers, news, blog and changelog pages. Meaningful changes become **Web Signal** records on the company timeline, judged by AI with rule-based fallbacks. Watched companies also get a weekly news scan for funding, launches, leadership changes, partnerships and acquisitions. High importance signals can create a task for the account owner.
- **People discovery.** Adds the people listed on team and leadership pages as contacts, with title, LinkedIn and a guessed email when the address pattern is known.
- **Prospecting.** Find companies from a description (**⌘K → Find companies with Firecrawl** on Companies) or lookalikes of an existing company, then add the ones you want.

## Where to find it

- **Company → Firecrawl tab**: profile, signals, monitoring, people and lookalikes, recent runs.
- **Companies → select records → Enrich with Firecrawl**: enrich or watch many companies at once. Work is queued and runs in the background.
- **Web Signals** in the navigation, plus the **Tracked Pages** object.
- **Settings → Firecrawl**: Connection, Automation and a Playground for raw scrape, map, crawl and search.

## AI tools and workflow actions

`firecrawl_enrich_company`, `firecrawl_find_people`, `firecrawl_find_companies`, `firecrawl_watch_company`, `firecrawl_company_news`, plus the low-level `firecrawl_scrape`, `firecrawl_map`, `firecrawl_crawl`, `firecrawl_crawl_status` and `firecrawl_search`. The `firecrawl-web-intelligence` skill tells the AI agent when to use each one.

## Configuration

Set the connection under **Settings → Firecrawl → Connection**:

- **Firecrawl Cloud** (default): keep the API URL at `https://api.firecrawl.dev` and add your API key.
- **Self-hosted**: set the API URL to your instance, for example `http://firecrawl:3002` on the same Docker network. The API key is optional.

### Extraction engine

Structured fields come from an LLM. Pick the engine under **Settings → Firecrawl → Automation**:

- **Firecrawl**: Firecrawl JSON mode. Included with Firecrawl Cloud. A self-hosted Firecrawl needs an LLM configured in its `.env`, for example `OPENAI_API_KEY`, plus `OPENAI_BASE_URL` and `MODEL_NAME` for an OpenAI-compatible provider.
- **Twenty AI**: uses the workspace AI model on the scraped Markdown.
- **Automatic** (default): tries Firecrawl JSON mode and falls back to Twenty AI when it is not available.

Use **Test extraction** on the same page to check which engine works.

### Webhooks

Crawls and page checks report back through a webhook. Firecrawl Cloud needs Twenty on a public HTTPS URL. A self-hosted Firecrawl uses `SERVER_INTERNAL_URL` when it is set on the Twenty server, or the URL under **Automation → Webhooks**. When no webhook can be delivered the app polls Firecrawl instead, so everything still works, only slower.

### Server

The app saves results through Twenty's REST API. If your public URL is behind a proxy that blocks requests from the server itself, set `SERVER_INTERNAL_URL` on the Twenty server (for example `http://server:3000` in Docker Compose).
