#!/bin/sh
# Sao lưu cơ sở dữ liệu hằng ngày (thêm vào crontab: 0 2 * * * /opt/joycoder/deploy/backup.sh)
set -e
DATA_DIR=${DATA_DIR:-/var/lib/joycoder}
OUT=/var/backups/joycoder
mkdir -p "$OUT"
sqlite3 "$DATA_DIR/joycoder.db" ".backup '$OUT/joycoder-$(date +%F).db'"
find "$OUT" -name 'joycoder-*.db' -mtime +30 -delete
