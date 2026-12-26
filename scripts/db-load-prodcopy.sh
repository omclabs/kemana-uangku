#!/usr/bin/env bash
# Loads a backup into the separate prodcopy database, replacing the previous
# copy. Never touches the normal local database or production.
# Usage: db-load-prodcopy.sh [backup.sql]   (default: the newest backup)
set -euo pipefail

cd "$(dirname "$0")/.."

FILE="${1:-$(ls -t backups/*.sql 2>/dev/null | head -1 || true)}"
if [ ! -f "$FILE" ]; then
  echo "No backup at '${FILE:-backups/*.sql}'. Run 'make deploy-db-backup' to make one."
  exit 1
fi

docker compose -f docker-compose.prodcopy.yml down

rm -rf .prodcopy
mkdir -p .prodcopy/wrangler/state
chmod 700 .prodcopy

# mktemp creates files only the current user can read.
REORDERED="$(mktemp)"
trap 'rm -f "$REORDERED"' EXIT
node scripts/reorder-dump.js "$FILE" "$REORDERED"
(cd api && npx wrangler d1 execute kemana-uangku-db --local \
  --persist-to ../.prodcopy/wrangler/state --file="$REORDERED" -y)

echo "Loaded $(basename "$FILE") into .prodcopy/. Start it with 'make prodcopy-up'."
