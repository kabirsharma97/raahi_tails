#!/usr/bin/env bash
# Restore a dump INTO AN EMPTY DATABASE (or one you are happy to overwrite). Asks before doing anything.
#   scripts/restore.sh backups/raahi-2026-12-04_0200.dump
set -euo pipefail
cd "$(dirname "$0")/.."
DUMP="${1:?usage: scripts/restore.sh <file.dump>}"
CONTAINER="${DB_CONTAINER:-raahi-tails-db}"
set -a; [ -f "${ENV_FILE:-.env}" ] && . "${ENV_FILE:-.env}"; set +a
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}"
echo "This will REPLACE the contents of database '$POSTGRES_DB' in container '$CONTAINER' with $DUMP."
read -r -p "Type the database name to continue: " ans
[ "$ans" = "$POSTGRES_DB" ] || { echo "Cancelled."; exit 1; }
docker exec -i "$CONTAINER" pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner < "$DUMP"
echo "Restored. Run a migration check (pnpm db:migrate) and open the app to verify, then restore the files archive if you have one."
