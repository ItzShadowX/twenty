# Reacher for Twenty

Verifies email addresses on People, and on other objects you turn on, using [Reacher](https://reacher.email). Each object has one verified email field. Its primary and additional addresses are all checked, and the record gets the worst status among them (Safe, Risky, Invalid, Unknown), a reason naming the problem addresses, the Reacher result per address and the time of the check.

Results are informational. The app never edits, merges, deletes or unsubscribes anything based on a verdict. Use the "Emails needing attention" view, filters or your own workflows to act on them.

## What it adds

- **Fields on People**: `reacherStatus`, `reacherReason`, `reacherDetails`, `reacherCheckedEmail`, `reacherLastCheckedAt`, `reacherIsCatchAll`, `reacherIsDisposable`, `reacherIsRoleAccount`.
- **"Emails needing attention" view** on People: Risky, Invalid and Error records, oldest checks first.
- **"Verify email" command** on selected records of objects that have the verification fields (up to 1000 at a time). Manual checks always call Reacher again.
- **AI tool and workflow action** "Reacher: Verify email", for a single address or a record.
- **Settings > Reacher > Connection**: Reacher URL and secret, a connection test, and a switch per object with an email field.
- **Health check** against `GET /version`.

Statuses `Pending` and `Error` are app states: queued, or Reacher could not be reached. Records in Error are retried after a day.

## Configuration

Set these under Settings > Applications > Reacher. The URL and secret can also be set from the Connection page.

| Variable | Default | Notes |
| --- | --- | --- |
| `REACHER_API_URL` | `http://reacher:8080` | Self-hosted URL, or `https://api.reacher.email` |
| `REACHER_API_TOKEN` | empty | Self-hosted `RCH__HEADER_SECRET`, or the hosted API key |
| `REACHER_API_VERSION` | `v1` | `v1` respects Reacher's throttle. Use `v0` for older images |
| `REACHER_REQUEST_TIMEOUT_MS` | `60000` | 5000 to 80000 |
| `REACHER_REQUESTS_PER_MINUTE` | `60` | Keep at or below Reacher's `RCH__THROTTLE__MAX_REQUESTS_PER_MINUTE` |
| `REACHER_DAILY_LIMIT` | `10000` | `0` means no limit. Extra work waits for the next UTC day |
| `REACHER_VERIFY_ON_CREATE` | `false` | Verify when a record is created with an email |
| `REACHER_VERIFY_ON_EMAIL_CHANGE` | `false` | Verify again when the email changes |
| `REACHER_BACKFILL_ENABLED` | `false` | Hourly sweep of records never checked |
| `REACHER_REVERIFY_AFTER_DAYS` | `90` | `0` turns re-verification off |
| `REACHER_FRESHNESS_DAYS` | `30` | Automatic checks skip results younger than this |

Automatic verification is off by default. Test the connection and try the command on a few records before turning it on.

## Other objects

People are always covered, through fields the app declares on the standard object. Any other object with an email field can be turned on under Settings > Reacher:

- Pick the email field to verify when the object has several. Only that field is checked.
- Turning an object on creates the eight fields on it through the metadata API. Their identifiers are not known when the app is built, which is why the app role has the Data model permission. Fields that already exist are reused.
- Changes on those objects are picked up by a sweep every five minutes, using the same triggers as People. People changes are picked up immediately by event triggers.
- Turning an object off stops verification and keeps the fields and their values. "Remove fields" deletes them afterwards. The uninstall step also tries to remove them, but it is best effort and does not run in dev mode.
- The fields are not audit logged, so automatic checks do not flood the record timeline.

To verify an address that lives somewhere else, use the "Reacher: Verify email" workflow action and store the result yourself.

## Avoiding duplicate checks

- A record is skipped when the same set of addresses was checked within `REACHER_FRESHNESS_DAYS`.
- Results are cached per address, so the same email on several records is checked once.
- Automatic jobs for the same record and addresses within ten minutes are merged.
- The worker re-reads the record before saving and drops results for an address that has since changed.

## Self-hosting Reacher

Reacher needs outbound port 25 and a sending IP with a matching reverse DNS (PTR) record, otherwise most checks come back Unknown. Many cloud providers block port 25 by default.

```yaml
reacher:
  image: reacherhq/backend:latest
  restart: unless-stopped
  environment:
    RCH__HEADER_SECRET: change-me
    RCH__HELLO_NAME: mail.example.com
    RCH__FROM_EMAIL: verify@example.com
    RCH__THROTTLE__MAX_REQUESTS_PER_MINUTE: 60
    RCH__THROTTLE__MAX_REQUESTS_PER_DAY: 10000
```

Put it on the same Docker network as Twenty and use `http://reacher:8080` as the URL and the `RCH__HEADER_SECRET` value as the secret.

## Development

```bash
yarn install
yarn test           # unit tests
yarn lint
yarn build
yarn mock-reacher   # fake Reacher on :8080
```

The mock answers by local part: `safe@`, `risky@`, `invalid@`, `unknown@`, `slow@`, `ratelimit@` (429), `auth@` (401) and `boom@` (500). `GET /__hits` lists the requests it received. Set `RCH__HEADER_SECRET` to make it require a secret.
