#!/usr/bin/env bash
# Yangi nashrga o'tish yoki oldingisiga qaytish (serverda, root). Yangi nashr javob bermasa, o'zi eskisiga qaytadi.
#   bash release.sh <nashr>      bash release.sh --orqaga
set -euo pipefail

root=${UZ_ROOT:-/srv/uz}
cd "$root"
now=$(basename "$(readlink current || true)")

if [ "${1:-}" = --orqaga ]; then
  id=$(ls -1 releases | sort | awk -v now="$now" '$0 < now' | tail -n 1)
  [ -n "$id" ] || { echo "XATO: bundan oldingi nashr yo'q" >&2; exit 1; }
else
  id=${1:?nashr raqami kerak}
fi
[ -f "releases/$id/server/index.mjs" ] || { echo "XATO: nashr to'liq emas: $id" >&2; exit 1; }
chown -R root:root "releases/$id"
chmod -R u=rwX,go=rX "releases/$id"

use() {
  ln -sfn "releases/$1" current.new
  mv -T current.new current
  systemctl restart uz
}
alive() {
  for _ in $(seq 40); do
    sleep 0.5
    curl -fsS --max-time 2 http://127.0.0.1:8787/build.json 2>/dev/null | grep -qF "\"$1\"" && return 0
  done
  return 1
}

# yangi nashr bazani o'zgartirishi mumkin: avval nusxa
if [ -n "$now" ] && [ -f data/uz.db ]; then systemctl start uz-backup.service; fi

use "$id"
if ! alive "$id"; then
  echo "XATO: $id ishga tushmadi. Oxirgi yozuvlar:" >&2
  journalctl -u uz -n 25 --no-pager -o cat >&2 || true
  if [ -n "$now" ] && [ "$now" != "$id" ]; then
    use "$now"
    alive "$now" && echo "Oldingi nashrga qaytildi: $now" >&2
    rm -rf "releases/${id:?}" # buzuq nashr keyin "orqaga" bilan tanlanib qolmasin
  fi
  exit 1
fi

# oxirgi 3 ta nashr qoladi
ls -1 releases | sort | head -n -3 | while read -r old; do
  [ "$old" = "$id" ] || [ "$old" = "$now" ] || rm -rf "releases/${old:?}"
done
echo "Ishlayapti: $id"
