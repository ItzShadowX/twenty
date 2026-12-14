set -euo pipefail

LOCK_FILE=/var/lock/twenty-deploy.lock
BACKUP_ROOT=/opt/twenty-backups
BACKUPS_TO_KEEP=5

log() {
  printf '[%s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

# Manual maintenance on the VPS takes the same lock:
#   flock /var/lock/twenty-deploy.lock bash
acquire_deploy_lock() {
  exec 9>"$LOCK_FILE"
  log "Waiting for $LOCK_FILE"
  if ! flock -w 1800 9; then
    log "Timed out waiting for the deploy lock"
    exit 1
  fi
}

load_compose_config() {
  COMPOSE_CONFIG="$(docker compose config --format json)"
  DB_USER="$(jq -r '.services.db.environment.POSTGRES_USER' <<<"$COMPOSE_CONFIG")"
  DB_NAME="$(jq -r '.services.db.environment.POSTGRES_DB' <<<"$COMPOSE_CONFIG")"
  DB_IMAGE="$(jq -r '.services.db.image' <<<"$COMPOSE_CONFIG")"
  REDIS_IMAGE="$(jq -r '.services.redis.image' <<<"$COMPOSE_CONFIG")"
  SERVER_IMAGE="$(jq -r '.services.server.image' <<<"$COMPOSE_CONFIG")"
}

dump_database() {
  docker compose exec -T db pg_dump -U "$DB_USER" -Fc "$DB_NAME" >"$1"
}

# Runs the new image's upgrade against a throwaway copy of production.
# Production containers, Redis and ClickHouse are never touched.
run_rehearsal() (
  image="$1"
  name="twenty-rehearsal-$(date -u +%Y%m%d%H%M%S)"
  work_dir="$(mktemp -d)"

  cleanup() {
    docker rm -fv "$name-db" "$name-redis" >/dev/null 2>&1 || true
    docker network rm "$name" >/dev/null 2>&1 || true
    rm -rf "$work_dir"
  }
  trap cleanup EXIT

  log "Rehearsal: dumping production database"
  dump_database "$work_dir/db.dump"

  docker network create "$name" >/dev/null
  docker run -d --name "$name-db" --network "$name" \
    -e POSTGRES_USER="$DB_USER" -e POSTGRES_PASSWORD=rehearsal -e POSTGRES_DB="$DB_NAME" \
    "$DB_IMAGE" >/dev/null
  docker run -d --name "$name-redis" --network "$name" "$REDIS_IMAGE" >/dev/null

  for attempt in $(seq 1 60); do
    if docker exec "$name-db" pg_isready -q -h localhost -U "$DB_USER" -d "$DB_NAME"; then
      break
    fi
    if [[ "$attempt" -eq 60 ]]; then
      log "Rehearsal: database did not start"
      exit 1
    fi
    sleep 2
  done

  log "Rehearsal: restoring copy"
  docker exec -i "$name-db" pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges --exit-on-error <"$work_dir/db.dump"

  jq -r '.services.server.environment | to_entries[] | "\(.key)=\(.value // "")"' <<<"$COMPOSE_CONFIG" \
    | grep -vE '^(PG_DATABASE_URL|REDIS_URL|CLICKHOUSE_URL|EMAIL_DRIVER)=' >"$work_dir/server.env"

  log "Rehearsal: running upgrade and verification with $image"
  docker run --rm --network "$name" --memory 2g \
    --env-file "$work_dir/server.env" \
    -e PG_DATABASE_URL="postgres://$DB_USER:rehearsal@$name-db:5432/$DB_NAME" \
    -e REDIS_URL="redis://$name-redis:6379" \
    -e EMAIL_DRIVER=LOGGER \
    --entrypoint sh "$image" \
    -c 'yarn command:prod upgrade && yarn command:prod upgrade:verify'

  log "Rehearsal passed"
)
