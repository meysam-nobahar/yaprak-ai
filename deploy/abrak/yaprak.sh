#!/usr/bin/env bash
# YAPRAK server helper (a copy is installed as /usr/local/bin/yaprak; it refreshes itself after each deploy).
#   yaprak update [vX.Y.Z]   deploy the newest release (or a given one); rolls back by itself if it does not start
#   yaprak update --auto     what the 15-minute timer runs: deploys only when a newer release exists
#   yaprak rollback          go back to the version that ran before
#   yaprak backup            back up the data folder now (keeps the last 14)
#   yaprak restore FILE      put a backup back (the current data is backed up first)
#   yaprak status | logs | restart
set -euo pipefail

APP_DIR=/opt/yaprak
COMPOSE_DIR=$APP_DIR/deploy/abrak
DATA_DIR=/srv/yaprak
STATE=$DATA_DIR/deployed
LOCK=/run/yaprak.lock
KEEP_BACKUPS=14

cd "$COMPOSE_DIR"
dc() { docker compose --env-file .env "$@"; }
log() { echo "[$(date '+%F %T')] $*"; }

healthy() {
  # up to ~3 minutes for the app to answer
  for _ in $(seq 1 36); do
    if dc exec -T app wget -qO- http://127.0.0.1/api/health >/dev/null 2>&1; then return 0; fi
    sleep 5
  done
  return 1
}

latest_tag() {
  git -C "$APP_DIR" fetch --quiet --tags --force origin
  git -C "$APP_DIR" tag -l 'v*' --sort=-v:refname | head -n1
}

backup() {
  mkdir -p "$DATA_DIR/backups"
  local file="$DATA_DIR/backups/data-$(date +%F-%H%M).tar.gz"
  tar -czf "$file" -C "$DATA_DIR" data
  ls -1t "$DATA_DIR"/backups/data-*.tar.gz | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f
  log "backup: $file ($(du -h "$file" | cut -f1))"
}

deploy() {
  local tag=$1 previous
  previous=$(cat "$STATE" 2>/dev/null || true)
  log "deploying $tag (running: ${previous:-none})"
  backup
  git -C "$APP_DIR" checkout --quiet --force "$tag"
  YAPRAK_TAG=$tag dc build app
  YAPRAK_TAG=$tag dc up -d --remove-orphans
  if healthy; then
    echo "$tag" > "$STATE"
    [ -n "$previous" ] && echo "$previous" > "$STATE.previous"
    # the helper itself may have changed in this release: install the new copy for next time
    if [ -f "$COMPOSE_DIR/yaprak.sh" ]; then install -m 755 "$COMPOSE_DIR/yaprak.sh" /usr/local/bin/yaprak.new && mv /usr/local/bin/yaprak.new /usr/local/bin/yaprak; fi
    log "✅ $tag is live"
  else
    log "❌ $tag did not start; going back to ${previous:-nothing}"
    dc logs --tail 80 app || true
    if [ -n "$previous" ]; then
      git -C "$APP_DIR" checkout --quiet --force "$previous"
      YAPRAK_TAG=$previous dc up -d
    fi
    exit 1
  fi
}

cmd=${1:-status}
case "$cmd" in
  update)
    exec 9>"$LOCK"; flock -n 9 || { log "another update is running"; exit 0; }
    arg=${2:-}
    target=$(latest_tag)
    [ -z "$target" ] && { log "no release tags (v*) found"; exit 1; }
    case "$arg" in
      --auto) [ "$target" = "$(cat "$STATE" 2>/dev/null || true)" ] && exit 0; deploy "$target" ;;
      --force|"") deploy "$target" ;;
      v*) git -C "$APP_DIR" rev-parse -q --verify "refs/tags/$arg" >/dev/null || { echo "no such release: $arg"; exit 1; }; deploy "$arg" ;;
      *) echo "usage: yaprak update [vX.Y.Z]"; exit 1 ;;
    esac
    ;;
  rollback)
    prev=$(cat "$STATE.previous" 2>/dev/null || true)
    [ -z "$prev" ] && { echo "no earlier version recorded"; exit 1; }
    exec 9>"$LOCK"; flock 9
    deploy "$prev"
    ;;
  backup) backup ;;
  restore)
    file=${2:?usage: yaprak restore /srv/yaprak/backups/data-….tar.gz}
    backup
    dc stop app
    rm -rf "$DATA_DIR/data" && tar -xzf "$file" -C "$DATA_DIR"
    dc start app && healthy && log "restored $file"
    ;;
  restart) dc restart app && healthy && log "restarted" ;;
  logs) dc logs -f --tail 200 app ;;
  status)
    echo "version:  $(cat "$STATE" 2>/dev/null || echo none)   (newest: $(latest_tag))"
    dc ps
    echo; df -h "$DATA_DIR" | tail -1 | awk '{print "disk:     " $3 " used of " $2 " (" $5 ")"}'
    echo "backups:  $(ls -1 "$DATA_DIR"/backups/*.tar.gz 2>/dev/null | wc -l) (last: $(ls -1t "$DATA_DIR"/backups/*.tar.gz 2>/dev/null | head -1))"
    systemctl list-timers 'yaprak-*' --no-pager | head -5
    ;;
  *) sed -n '2,9p' "$0"; exit 1 ;;
esac
