DEPLOY_DIR="$1"
IMAGE="$2"

cd "$DEPLOY_DIR"
acquire_deploy_lock
load_compose_config

log "Pulling $IMAGE"
docker pull -q "$IMAGE" >/dev/null

run_rehearsal "$IMAGE"
