# Firecrawl for Twenty

Turns company websites into CRM data, powered by Firecrawl Cloud or a self-hosted Firecrawl.

## What it does

- **Company profiles.** Reads the homepage and key pages (about, pricing, contact, careers) and fills structured Company fields: summary, industry, business model, pricing model and starting price, products, target customers, founding year, headcount, headquarters, contact emails and phone, tech stack and open roles. Empty LinkedIn, X, employees and address fields are filled too.
- **Automatic enrichment.** New companies are enriched when created or when their domain changes. Profiles older than the refresh interval (90 days by default) are refreshed daily.
- **Website monitoring.** Watch a company to track its pricing, careers, news, blog and changelog pages. Meaningful changes become **Web Signal** records on the company timeline, judged by AI with rule-based fallbacks. Watched companies also get a weekly news scan for funding, launches, leadership changes, partnerships and acquisitions. High importance signals can create a task for the account owner.
- **People discovery.** Adds the people listed on team and leadership pages as contacts, with title, LinkedIn and a guessed email when the address pattern is known.
- **Prospecting.** Find companies from a description (**⌘K → Find companies with Firecrawl** on Companies) or lookalikes of an existing company, then add the ones you want.

## Where to find it

- **Company → Firecrawl tab**: profile, signals, monitoring, people and lookalikes, recent runs.
- **Companies → select records**: **Enrich with Firecrawl**, **Watch with Firecrawl** and **Stop watching with Firecrawl** act on many companies at once. Work is queued and runs in the background.
- **Web Signals** in the navigation, plus the **Tracked Pages** object.
- **Settings → Firecrawl → Settings**: connection, automation, pace, refresh and daily volumes, and the webhook URL.

## AI tools and workflow actions

`firecrawl_enrich_company`, `firecrawl_find_people`, `firecrawl_find_companies`, `firecrawl_watch_company`, `firecrawl_company_news`, plus the low-level `firecrawl_scrape`, `firecrawl_map`, `firecrawl_crawl`, `firecrawl_crawl_status` and `firecrawl_search`. The `firecrawl-web-intelligence` skill tells the AI agent when to use each one.

## Configuration

Set the connection under **Settings → Firecrawl → Settings**:

- **Firecrawl Cloud** (default): keep the API URL at `https://api.firecrawl.dev` and add your API key.
- **Self-hosted**: set the API URL to your instance, for example `http://firecrawl:3002` on the same Docker network. The API key is optional.

### Extraction

Structured fields come from an LLM. The app tries Firecrawl JSON mode first and falls back to the workspace AI model when it is not available. Firecrawl Cloud includes JSON mode; a self-hosted Firecrawl needs an LLM configured in its `.env`, for example `OPENAI_API_KEY`, plus `OPENAI_BASE_URL` and `MODEL_NAME` for an OpenAI-compatible provider.

### Webhooks

Crawls and page checks report back through a webhook. Firecrawl Cloud needs Twenty on a public HTTPS URL. A self-hosted Firecrawl uses `SERVER_INTERNAL_URL` when it is set on the Twenty server. To use another origin, set the webhook base URL on the Settings page. When no webhook can be delivered the app polls Firecrawl instead, so everything still works, only slower.

### Server

The app saves results through Twenty's REST API. If your public URL is behind a proxy that blocks requests from the server itself, set `SERVER_INTERNAL_URL` on the Twenty server (for example `http://server:3000` in Docker Compose).
