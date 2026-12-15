#!/usr/bin/env bash
# Usage: run-remote.sh <rehearse|deploy> <image>
set -euo pipefail

ACTION="$1"
IMAGE="$2"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -z "${SSH_KEY:-}" ]]; then
  echo "::notice::VPS_SSH_KEY is not configured; skipping $ACTION."
  exit 0
fi

mkdir -p ~/.ssh
chmod 700 ~/.ssh
printf '%s\n' "$SSH_KEY" >~/.ssh/deploy_key
chmod 600 ~/.ssh/deploy_key
trap 'rm -f ~/.ssh/deploy_key ~/.ssh/known_hosts' EXIT

SSH_OPTS=(-i ~/.ssh/deploy_key -p "$VPS_PORT" -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=30)
if [[ -n "${SSH_KNOWN_HOSTS:-}" ]]; then
  printf '%s\n' "$SSH_KNOWN_HOSTS" >~/.ssh/known_hosts
  SSH_OPTS+=(-o StrictHostKeyChecking=yes -o UserKnownHostsFile=~/.ssh/known_hosts)
else
  SSH_OPTS+=(-o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=~/.ssh/known_hosts)
fi

TARGET="${VPS_USER}@${VPS_HOST}"

# Throwaway DOCKER_CONFIG keeps the registry token out of ~/.docker/config.json.
# The token is the first stdin line; the scripts follow and run from a file so
# docker compose exec cannot consume them.
{
  printf '%s\n' "$GHCR_TOKEN"
  cat "$SCRIPT_DIR/common.sh" "$SCRIPT_DIR/$ACTION.sh"
} | ssh "${SSH_OPTS[@]}" "$TARGET" \
  "set -e; export DOCKER_CONFIG=\$(mktemp -d); script=\$(mktemp); trap 'rm -rf \"\$DOCKER_CONFIG\" \"\$script\"' EXIT; read -r token; printf '%s\n' \"\$token\" | docker login ghcr.io -u '$GHCR_USER' --password-stdin >/dev/null; cat >\"\$script\"; bash \"\$script\" '$VPS_DEPLOY_DIR' '$IMAGE' </dev/null"
