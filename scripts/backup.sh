#!/usr/bin/env bash
# Database + uploaded-files backup. Works for the local dev container and for docker-compose.prod.yml.
#   scripts/backup.sh                       # → backups/raahi-YYYY-MM-DD_HHMM.dump (+ files archive)
#   RETENTION_DAYS=30 scripts/backup.sh     # delete backups older than 30 days
#   BACKUP_ENCRYPT_TO=you@example.com ...   # also encrypt with gpg (recommended before copying off the machine)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${BACKUP_DIR:-backups}"; mkdir -p "$OUT"; chmod 700 "$OUT"
STAMP="$(date +%F_%H%M)"
CONTAINER="${DB_CONTAINER:-raahi-tails-db}"
set -a; [ -f "${ENV_FILE:-.env}" ] && . "${ENV_FILE:-.env}"; set +a
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}"

docker exec "$CONTAINER" pg_dump -U "$POSTGRES_USER" -Fc --no-owner "$POSTGRES_DB" > "$OUT/raahi-$STAMP.dump"
[ -s "$OUT/raahi-$STAMP.dump" ] || { echo "Backup is empty — aborting" >&2; rm -f "$OUT/raahi-$STAMP.dump"; exit 1; }
# Prove the dump is readable before trusting it.
docker exec -i "$CONTAINER" pg_restore --list < "$OUT/raahi-$STAMP.dump" > /dev/null
FILES="${FILES_DIR:-storage}"
[ -d "$FILES" ] && tar -czf "$OUT/raahi-files-$STAMP.tar.gz" -C "$FILES" . || true
if [ -n "${BACKUP_ENCRYPT_TO:-}" ]; then
  for f in "$OUT"/raahi-*"$STAMP"*; do gpg --batch --yes -e -r "$BACKUP_ENCRYPT_TO" -o "$f.gpg" "$f" && rm -f "$f"; done
fi
chmod 600 "$OUT"/raahi-*"$STAMP"* 2>/dev/null || true
[ -n "${RETENTION_DAYS:-}" ] && find "$OUT" -name 'raahi-*' -mtime +"$RETENTION_DAYS" -delete
echo "Backup written to $OUT (stamp $STAMP)"
