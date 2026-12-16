# SiteOne Crawler for Twenty

Crawls company websites with [SiteOne Crawler](https://crawler.siteone.io) and saves a technical audit on the Company: quality scores (0-10) for performance, SEO, security, accessibility and best practices, broken links, server errors, redirects, pages missing titles, meta descriptions or H1 headings, slow pages, missing security headers, certificate expiry, the biggest fixes, and plain-language talking points for outreach.

Where the Lighthouse app looks closely at one page, this app looks across the whole site.

## What it adds

- **SiteOne Audit object**: one record per crawl, linked to the company, with scores, counts, findings and talking points. Failed crawls are kept with their error.
- **Fields on Companies**: `siteoneQualityScore`, `siteonePerformanceScore`, `siteoneSeoScore`, `siteoneSecurityScore`, `siteoneAccessibilityScore`, `siteoneBestPracticesScore`, `siteoneBrokenLinks`, `siteonePagesCrawled`, `siteoneInsights`, `siteoneStatus`, `siteoneError`, `siteoneCrawledAt`.
- **SiteOne tab** on the company page with scores, site stats, talking points, top fixes, broken links, SEO gaps, slow pages, crawler warnings and history.
- **"Audit website with SiteOne" command** on selected companies, including select-all on a view.
- **Views** on Companies: "SEO issues" (SEO score 7 or less), "Broken links" and "SiteOne crawl issues" (failed crawls).
- **AI tool and workflow action** "SiteOne: Audit Website". With a company it returns the latest saved crawl, or queues one. With a URL it crawls right away and saves nothing. A skill explains how to use the results in outreach.
- **Settings > SiteOne Crawler > Settings**: every setting below, plus a connection test.

A daily job re-crawls companies whose last crawl is older than the refresh interval and releases crawls stuck for more than a day.

## How it runs

SiteOne Crawler is a command-line tool, so the `service/` folder wraps it in a small HTTP service. Twenty starts a crawl, a background job checks on it every minute, and when it finishes the app fetches the JSON report, saves the results and deletes the crawl from the service. Crawls usually take one to five minutes.

```yaml
siteone-crawler:
  build: ./packages/twenty-apps/public/siteone-crawler/service
  restart: unless-stopped
  environment:
    SITEONE_SERVICE_TOKEN: change-me
  volumes:
    - siteone-data:/data
```

Put it on the same Docker network as Twenty, set the service URL to `http://siteone-crawler:8080` and the token to `SITEONE_SERVICE_TOKEN`. Reports are kept in memory and on disk for a day, so a restart fails the crawls in progress; run them again.

| Service variable | Default | Notes |
| --- | --- | --- |
| `SITEONE_SERVICE_TOKEN` | empty | Bearer token. The service refuses to start without one |
| `ALLOW_UNAUTHENTICATED` | `false` | Set to run without a token |
| `MAX_CONCURRENCY` | `2` | Crawls at the same time |
| `MAX_QUEUE` | `100` | Crawls beyond this get 429, and the app retries later |
| `MAX_URLS_LIMIT` | `2000` | Upper bound for URLs per crawl |
| `CRAWLER_WORKERS` | `3` | Parallel requests per crawl |
| `CRAWLER_MAX_REQS_PER_SEC` | `5` | Keeps crawls polite to the target site |
| `CRAWL_TIMEOUT_MS` | `1200000` | Per crawl |
| `RESULT_TTL_MS` | `86400000` | How long finished crawls are kept |
| `ALLOW_PRIVATE_TARGETS` | `false` | Private and local addresses are refused unless set. Every request, including redirects and page assets, goes through a built-in proxy that enforces this |

## Configuration

Set these on the Settings page under Settings > SiteOne Crawler > Settings.

| Variable | Default | Notes |
| --- | --- | --- |
| `SITEONE_API_URL` | `http://siteone-crawler:8080` | Base URL of the service |
| `SITEONE_API_TOKEN` | empty | `SITEONE_SERVICE_TOKEN` of the service |
| `SITEONE_MAX_URLS` | `300` | Pages, images, scripts and styles all count. At least 10; the service caps it at its `MAX_URLS_LIMIT` |
| `SITEONE_CRAWLS_PER_MINUTE` | `2` | Queued crawls are started at this rate. `0` turns pacing off |
| `SITEONE_AUTO_AUDIT` | `false` | Crawl when a company is created or its domain changes |
| `SITEONE_REFRESH_AFTER_DAYS` | `30` | `0` turns refresh off |
| `SITEONE_REFRESHES_PER_DAY` | `100` | Most companies the daily refresh queues, oldest first |
| `SITEONE_BUSY_START_ATTEMPTS` | `12` | Start attempts, 10 minutes apart, while the service queue is full |
| `SITEONE_CRAWL_TIME_LIMIT_MINUTES` | `180` | A longer crawl is cancelled and marked failed |

## Development

```bash
yarn install
yarn test
yarn lint
yarn typecheck
cd service && node --test   # target guard tests
```

To run the service without Docker, download the SiteOne Crawler binary for your platform, then `SITEONE_CRAWLER_BIN=/path/to/siteone-crawler node server.mjs`.
