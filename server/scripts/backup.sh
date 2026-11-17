#!/usr/bin/env bash
# Truth Market database backup. Run from cron (daily) on any machine that has `mongodump` (MongoDB Database Tools).
#   MONGODB_URI=... BACKUP_DIR=/var/backups/truthmarket BACKUP_KEEP_DAYS=14 ./scripts/backup.sh
# Optional: BACKUP_S3_URI=s3://my-bucket/truthmarket (needs the AWS CLI) copies each archive off the machine.
# Optional: BACKUP_GPG_RECIPIENT=you@example.com encrypts the archive (strongly recommended: it holds personal data).
set -euo pipefail
: "${MONGODB_URI:?Set MONGODB_URI}"
DIR="${BACKUP_DIR:-./backups}"; KEEP="${BACKUP_KEEP_DAYS:-14}"
mkdir -p "$DIR"; chmod 700 "$DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$DIR/truthmarket-$STAMP.archive.gz"
mongodump --uri="$MONGODB_URI" --archive="$OUT" --gzip --quiet
if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes --trust-model always -r "$BACKUP_GPG_RECIPIENT" -o "$OUT.gpg" -e "$OUT" && shred -u "$OUT" 2>/dev/null || rm -f "$OUT"
  OUT="$OUT.gpg"
fi
chmod 600 "$OUT"
[ -s "$OUT" ] || { echo "Backup is empty, failing" >&2; exit 1; }
if [ -n "${BACKUP_S3_URI:-}" ]; then aws s3 cp "$OUT" "$BACKUP_S3_URI/$(basename "$OUT")" --only-show-errors; fi
find "$DIR" -name 'truthmarket-*.archive.gz*' -mtime +"$KEEP" -delete
echo "Backup written: $OUT ($(du -h "$OUT" | cut -f1))"
