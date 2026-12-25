#!/usr/bin/env bash
# Bazani zaxira nusxadan tiklash (serverda, root). Hozirgi baza ham avval nusxalanadi.
#   bash restore.sh uz-20261225-0400.db
set -euo pipefail

root=${UZ_ROOT:-/srv/uz}
file=$root/backup/$(basename "${1:?nusxa nomi kerak}")
[ -f "$file" ] || { echo "XATO: bunday nusxa yo'q: $file" >&2; exit 1; }
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
cp "$file" "$tmp"

if [ -f "$root/data/uz.db" ] && ! systemctl start uz-backup.service; then
  echo "Hozirgi bazadan toza nusxa olib bo'lmadi, uning o'zi data/uz.db.buzuq nomi bilan qoldi" >&2
  cp "$root/data/uz.db" "$root/data/uz.db.buzuq"
fi
systemctl stop uz
rm -f "$root/data/uz.db-wal" "$root/data/uz.db-shm"
install -m 600 -o uz -g uz "$tmp" "$root/data/uz.db"
systemctl start uz
echo "Tiklandi: $(basename "$file")"
