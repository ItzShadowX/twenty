# Fork VPS deploy

Used by `.github/workflows/fork-build-deploy.yaml`. Every push to `main`:

1. **build-and-push** builds `ghcr.io/shadowx-hq/twenty:sha-<commit>`.
2. **rehearse-upgrade** dumps production into a throwaway Postgres on the VPS and runs the new image's `upgrade` and `upgrade:verify` against it. Production is not touched. A red run here means the deploy would have broken something.
3. **deploy-vps** waits for approval on the `production` environment, then repeats the rehearsal (skipped when the same image passed it within the last 6 hours), backs up the database to `/opt/twenty-backups/pre-deploy-*` (last 5 kept), pins `TAG` in `.env`, restarts server and worker, and verifies the result. If any check fails it rolls back to the previous image and restores the backup when the upgrade changed the database.

Rehearse and deploy only run from `main`. `VPS_SSH_KEY` and `VPS_SSH_KNOWN_HOSTS` are environment secrets on both `production-rehearsal` and `production`, never repository secrets, so no other branch or workflow can read them. The host, user and port come from the `VPS_*` repository variables.

`upgrade:verify` fails when an upgrade step was skipped (the runner resumes after its last recorded step, so a step inserted earlier never runs) or when the database lacks a column the server will query.

## Manual work on the VPS

Take the deploy lock so a deploy cannot start halfway through:

```bash
flock /var/lock/twenty-deploy.lock bash
```

## Redeploying or rolling back by hand

```bash
cd /opt/twenty-crm
sed -i 's/^TAG=.*/TAG=sha-abc1234/' .env
docker compose up -d server worker
```

Restoring a backup:

```bash
docker compose stop server worker
docker compose exec -T db psql -U postgres -d postgres -c 'DROP DATABASE "default" WITH (FORCE)' -c 'CREATE DATABASE "default"'
docker compose exec -T db pg_restore -U postgres -d default < /opt/twenty-backups/pre-deploy-<timestamp>/db.dump
docker compose up -d server worker
```

## LinkedIn sign-in browser

The server does not launch Chromium itself on the VPS. It connects to a Playwright browser server in a separate container (`linkedin-browser/`) through `LINKEDIN_BROWSER_WS_ENDPOINT=ws://linkedin-browser:3000/<token>`. That container holds no secrets, shares a network only with the server, and runs with Chromium's sandbox on, using Docker's default seccomp profile plus the namespace syscalls the sandbox needs.

Build or upgrade it with `linkedin-browser/setup.sh` on the VPS. Bump the Playwright version in the Dockerfile together with `playwright-core` in the server, since the client and server versions must match. Without `LINKEDIN_BROWSER_WS_ENDPOINT` the server falls back to launching Chromium locally.
