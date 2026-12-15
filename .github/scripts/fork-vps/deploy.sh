DEPLOY_DIR="$1"
IMAGE="$2"
NEW_TAG="${IMAGE##*:}"
LOG_WATCH_SECONDS=180
ERROR_PATTERN='QueryFailedError|does not exist|EntityPropertyNotFoundError|Cannot find module|Upgrade completed with errors'

cd "$DEPLOY_DIR"
acquire_deploy_lock
load_compose_config

if [[ "${SERVER_IMAGE%:*}" != "${IMAGE%:*}" ]]; then
  log "Compose runs ${SERVER_IMAGE%:*}, refusing to deploy ${IMAGE%:*}"
  exit 1
fi

log "Pulling $IMAGE"
docker pull -q "$IMAGE" >/dev/null

if rehearsal_is_fresh "$IMAGE"; then
  log "Skipping rehearsal, this image already passed one within the last $((REHEARSAL_MAX_AGE_SECONDS / 3600))h"
else
  run_rehearsal "$IMAGE"
fi

set_env_tag() {
  if grep -q '^TAG=' .env; then
    sed -i "s|^TAG=.*|TAG=$1|" .env
  else
    printf 'TAG=%s\n' "$1" >>.env
  fi
}

count_upgrade_migrations() {
  docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME" -tAc 'SELECT count(*) FROM core."upgradeMigration"'
}

wait_for_healthy_server() {
  local status server_id
  for _ in $(seq 1 120); do
    server_id="$(docker compose ps -q server)"
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$server_id" 2>/dev/null || echo unknown)"
    case "$status" in
      healthy) return 0 ;;
      exited | dead) return 1 ;;
    esac
    sleep 5
  done
  return 1
}

PREVIOUS_IMAGE_ID="$(docker inspect --format '{{.Image}}' "$(docker compose ps -q server)")"
PREVIOUS_TAG="$(sed -n 's/^TAG=//p' .env | tail -1)"
if [[ -z "$PREVIOUS_TAG" || "$PREVIOUS_TAG" == "latest" ]]; then
  PREVIOUS_TAG=previous
  docker tag "$PREVIOUS_IMAGE_ID" "${IMAGE%:*}:previous"
fi

BACKUP_DIR="$BACKUP_ROOT/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
log "Backing up to $BACKUP_DIR"
dump_database "$BACKUP_DIR/db.dump"
cp .env compose*.yaml "$BACKUP_DIR/"
printf '%s\n' "$PREVIOUS_TAG" >"$BACKUP_DIR/previous-tag"
UPGRADE_MIGRATIONS_BEFORE="$(count_upgrade_migrations)"

rollback() {
  trap - ERR
  set +e
  log "Deploy failed, rolling back to $PREVIOUS_TAG"
  docker compose logs --since "$DEPLOY_STARTED_AT" --tail 150 server worker || true

  if [[ "$(count_upgrade_migrations || echo unknown)" != "$UPGRADE_MIGRATIONS_BEFORE" ]]; then
    log "The upgrade changed the database, restoring $BACKUP_DIR/db.dump"
    docker compose stop server worker
    docker compose exec -T db psql -U "$DB_USER" -d postgres \
      -c "DROP DATABASE \"$DB_NAME\" WITH (FORCE)" \
      -c "CREATE DATABASE \"$DB_NAME\""
    docker compose exec -T db pg_restore -U "$DB_USER" -d "$DB_NAME" <"$BACKUP_DIR/db.dump"
  fi

  set_env_tag "$PREVIOUS_TAG"
  docker compose up -d server worker
  if wait_for_healthy_server; then
    log "Rolled back to $PREVIOUS_TAG"
  else
    log "Rollback did not come up healthy, manual action needed"
  fi
  exit 1
}

DEPLOY_STARTED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
set -E
trap rollback ERR

log "Deploying $NEW_TAG"
set_env_tag "$NEW_TAG"
docker compose up -d server worker

wait_for_healthy_server
log "Server healthy, verifying"

docker compose exec -T server yarn command:prod upgrade:verify
docker compose exec -T server sh -c 'if [ -n "${CLICKHOUSE_URL:-}" ]; then yarn clickhouse:migrate:prod; fi'

log "Watching logs for ${LOG_WATCH_SECONDS}s"
sleep "$LOG_WATCH_SECONDS"
docker compose ps --status running --services | grep -qx worker
ERROR_LINES="$(docker compose logs --since "$DEPLOY_STARTED_AT" server worker | grep -E "$ERROR_PATTERN" || true)"
if [[ -n "$ERROR_LINES" ]]; then
  printf '%s\n' "$ERROR_LINES" | tail -30
  false
fi

trap - ERR
log "Deployed $NEW_TAG"

ls -1dt "$BACKUP_ROOT"/pre-deploy-* | tail -n +$((BACKUPS_TO_KEEP + 1)) | xargs -r rm -rf
docker images --format '{{.Repository}}:{{.Tag}}' "${IMAGE%:*}" \
  | grep -vxF -e "$IMAGE" -e "${IMAGE%:*}:$PREVIOUS_TAG" \
  | xargs -r docker rmi >/dev/null 2>&1 || true
docker image prune -f >/dev/null 2>&1 || true
docker compose ps
