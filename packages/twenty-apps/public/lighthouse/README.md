# Lighthouse for Twenty

Runs Google Lighthouse on company websites and saves the results on the Company: performance, accessibility, best practices and SEO scores (0-100), lab Core Web Vitals, real-user speed from the Chrome UX Report when Google has it, the biggest speed fixes, failing checks, and plain-language talking points for outreach.

## What it adds

- **Lighthouse Audit object**: one record per audit, linked to the company, with scores, LCP, CLS, TBT, FCP, Speed Index, findings and talking points.
- **Fields on Companies**: `lighthousePerformanceScore`, `lighthouseAccessibilityScore`, `lighthouseBestPracticesScore`, `lighthouseSeoScore`, `lighthouseLcpSeconds`, `lighthouseCls`, `lighthouseTbtMs`, `lighthouseInsights`, `lighthouseStatus`, `lighthouseError`, `lighthouseAuditedAt`.
- **Lighthouse tab** on the company page with scores, talking points, top fixes, failing checks, vitals and history. It refreshes by itself while an audit runs.
- **"Audit website with Lighthouse" command** on selected companies, including select-all on a view. Audits are queued and paced.
- **Views** on Companies: "Slow websites" (performance 49 or less) and "Lighthouse audit issues" (failed audits).
- **AI tool and workflow action** "Lighthouse: Audit Website", for a company or any URL, plus a skill that explains how to use the results in outreach.
- **Settings > Lighthouse > Settings**: every setting below, plus a connection test.

A daily job re-audits companies whose last audit is older than the refresh interval and releases audits stuck for more than a day.

## Choosing a backend

**Google PageSpeed Insights** (default). Create an API key in Google Cloud with the PageSpeed Insights API enabled and paste it in Settings. The free quota is 25,000 audits a day. Without a key, Google rejects most requests with 429.

**Self-hosted runner**. The `runner/` folder holds a small service that runs Lighthouse with headless Chromium and answers in the PageSpeed format. Use it when you need more volume, or want audits to come from your own servers.

```yaml
lighthouse-runner:
  build: ./packages/twenty-apps/public/lighthouse/runner
  restart: unless-stopped
  environment:
    LIGHTHOUSE_RUNNER_TOKEN: change-me
```

Put it on the same Docker network as Twenty, set the API URL to `http://lighthouse-runner:8080/runPagespeed` and the API key to the token. Real-user (CrUX) data is only available through Google.

| Runner variable | Default | Notes |
| --- | --- | --- |
| `LIGHTHOUSE_RUNNER_TOKEN` | empty | Bearer token. The service refuses to start without one |
| `ALLOW_UNAUTHENTICATED` | `false` | Set to run without a token |
| `MAX_CONCURRENCY` | `1` | Parallel audits. Each Chromium needs about 1 GB of RAM |
| `MAX_QUEUE` | `20` | Requests beyond this get 429 |
| `AUDIT_TIMEOUT_MS` | `120000` | Per audit |
| `ALLOW_PRIVATE_TARGETS` | `false` | Private and local addresses are refused unless set. Every request, including redirects and page assets, goes through a built-in proxy that enforces this |

## Configuration

Set these on the Settings page under Settings > Lighthouse > Settings.

| Variable | Default | Notes |
| --- | --- | --- |
| `LIGHTHOUSE_API_URL` | PageSpeed Insights v5 | Or the runner's `/runPagespeed` URL |
| `LIGHTHOUSE_API_KEY` | empty | Google API key, or the runner token |
| `LIGHTHOUSE_STRATEGY` | `MOBILE` | `MOBILE` or `DESKTOP` |
| `LIGHTHOUSE_AUDITS_PER_MINUTE` | `6` | Queued audits are paced to this rate. `0` means no pacing |
| `LIGHTHOUSE_AUTO_AUDIT` | `false` | Audit when a company is created or its domain changes |
| `LIGHTHOUSE_REFRESH_AFTER_DAYS` | `30` | `0` turns refresh off |
| `LIGHTHOUSE_REFRESHES_PER_DAY` | `200` | Most companies the daily refresh queues, oldest first |
| `LIGHTHOUSE_AUDIT_ATTEMPTS` | `4` | Tries before a company is marked failed |

## Development

```bash
yarn install
yarn test
yarn lint
yarn typecheck
cd runner && npm install && node --test   # runner target guard tests
```
