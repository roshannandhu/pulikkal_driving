#!/bin/sh
set -eu

dest=/var/backups/wa-gateway/$(date +%F)
mkdir -p "$dest"

for f in /var/lib/wa-gateway/*.sqlite; do
  [ -e "$f" ] || continue
  sqlite3 "$f" ".backup '$dest/$(basename "$f")'"
done

find /var/backups/wa-gateway -mindepth 1 -maxdepth 1 -type d -mtime +7 -exec rm -rf {} +
