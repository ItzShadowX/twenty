# People Data Labs: self-hosting setup

This guide covers the People Data Labs API keys the app needs and how IP
enrichment is used.

## API keys

Workspace admins add keys in **Settings → Applications → People Data Labs →
Settings**. Up to 5 keys can be added and reordered there. Saved keys are never
shown again, only their last four characters.

Server admins can also set a fallback on the application registration
(**Settings → Applications → People Data Labs → Application registration**):

| Server variable | Required | Purpose |
|---|---|---|
| `PDL_API_KEY` | No | Fallback keys used only when a workspace has not added its own. Separate several keys with commas or new lines. |

### Multiple keys

With several keys, each request uses the first key and moves to the next one
only when the current key cannot serve it:

| PDL response | What happens |
|---|---|
| Match or no match | Done. A no-match is never retried with another key, since every key queries the same dataset. |
| 401, 402 or 403 (invalid key, out of credits, no access) | The key is skipped for 10 minutes and the request goes to the next key. |
| 429 (rate limited) | The key is skipped for 1 minute and the request goes to the next key. |
| 5xx or network error | The request goes to the next key. |

Skipped keys are tracked in memory per worker, so a fresh worker tries every key
again. If no key is set, or every key is rejected or out of credits,
enrichment fails with *"People Data Labs enrichment is unavailable. Contact your
workspace admin."*

## IP enrichment

**Enrich IP** identifies the company behind an IPv4 or IPv6 address with PDL's
[IP Enrichment API](https://docs.peopledatalabs.com/docs/ip-enrichment-api). It
returns the company and writes nothing to your records. It identifies an
organization, never a person.

| Where | How |
|---|---|
| Workflow | Add the **Enrich IP** step, then use the returned company website to find or create the Company. |
| AI chat | The **IP enrichment** skill and its `app_enrich_ip` tool. |
| API | `POST /s/people-data-labs/enrich-ip` with a Twenty API key and a JSON body `{ "ip": "72.212.42.169" }`. |

**Minimum confidence** (`very high`, `high`, `moderate`, `low`, `very low`) is
optional: only matches at least that confident are returned and billed.

| Status | Meaning | Billed |
|---|---|---|
| `MATCHED` | A company was found. | Yes |
| `NOT_FOUND` | No company for this address. Residential, mobile and VPN addresses usually end here. | No |
| `SKIPPED` | PDL does not enrich this address (hosting provider, proxy, Tor, relay or service). | No |
| `ERROR` | Invalid input, or PDL is unavailable. | No |
