#!/bin/sh
# Writes one full copy of the database, and only keeps it if it finished. Contacts inside stay encrypted.
set -e
dir="${BACKUP_DIR:-/backups}"; file="$dir/educrm-$(date -u +%Y-%m-%d-%H%M).sql"
mkdir -p "$dir"
pg_dumpall > "$file.part" || { rm -f "$file.part"; exit 1; }
gzip -c "$file.part" > "$file.gz"; rm "$file.part"
find "$dir" -name 'educrm-*.sql.gz' -mtime +14 -delete
echo "Saved $file.gz"
