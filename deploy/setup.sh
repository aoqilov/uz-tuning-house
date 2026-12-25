#!/usr/bin/env bash
# Yangi Ubuntu serverni tayyorlash: Node, Caddy (https), xavfsizlik devori, o'yin xizmati va kunlik zaxira.
# Kompyuterdan ishga tushadi: npm run deploy:setup. Qayta ishga tushirsa bo'ladi: baza va token joyida qoladi, Node yangilanadi.
#   bash setup.sh <domen>
set -euo pipefail

domain=${1:?domen kerak}
root=${UZ_ROOT:-/srv/uz}
etc=${UZ_ETC:-/etc}
opt=${UZ_OPT:-/opt}
bin=${UZ_BIN:-/usr/local/bin}
here=$(cd "$(dirname "$0")" && pwd)
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt() { apt-get -yq -o Dpkg::Options::=--force-confold -o DPkg::Lock::Timeout=300 "$@"; }
say() { printf '\n── %s\n' "$*"; }
stop() { printf 'XATO: %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || stop "root huquqi kerak"
command -v apt-get >/dev/null || stop "bu skript Ubuntu uchun yozilgan"
busy=$(ss -Hltnp '( sport = :80 or sport = :443 )' | grep -v caddy || true)
[ -z "$busy" ] || stop "80 yoki 443-port band. Bo'sh, yangi server kerak: $busy"

say "Tizim yangilanishlari"
apt update
apt upgrade
apt install curl gnupg ca-certificates xz-utils ufw unattended-upgrades
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > "$etc/apt/apt.conf.d/20auto-upgrades"

say "Node.js 24"
case $(dpkg --print-architecture) in amd64) arch=x64 ;; arm64) arch=arm64 ;; *) stop "protsessor turi mos emas" ;; esac
dist=https://nodejs.org/dist/latest-v24.x
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL "$dist/SHASUMS256.txt" -o "$tmp/sums"
file=$(awk -v end="-linux-$arch.tar.xz" 'index($2, end) { print $2 }' "$tmp/sums")
[ -n "$file" ] || stop "Node topilmadi"
name=${file%.tar.xz}
if [ ! -x "$opt/$name/bin/node" ]; then
  curl -fsSL "$dist/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " $file\$" sums | sha256sum -c -)
  tar -xJf "$tmp/$file" -C "$opt" --no-same-owner
fi
ln -sfn "$opt/$name/bin/node" "$bin/node"
"$bin/node" --version

say "Caddy (https)"
if ! command -v caddy >/dev/null; then
  key=/usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o "$key"
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > "$etc/apt/sources.list.d/caddy-stable.list"
  chmod o+r "$key" "$etc/apt/sources.list.d/caddy-stable.list"
  apt update
  apt install caddy
fi

say "O'yin papkalari va xizmatlari"
id uz >/dev/null 2>&1 || useradd --system --home-dir "$root" --shell /usr/sbin/nologin uz
install -d -m 755 "$root" "$root/releases"
install -d -m 700 -o uz -g uz "$root/data" "$root/backup"
[ -f "$root/.env" ] || install -m 600 /dev/null "$root/.env"
install -m 644 "$here"/uz.service "$here"/uz-backup.service "$here"/uz-backup.timer "$etc/systemd/system/"
systemctl daemon-reload
systemctl enable uz.service
systemctl enable --now uz-backup.timer

say "Domen: $domain"
sed "s/^DOMAIN {/$domain {/" "$here/Caddyfile" > "$tmp/Caddyfile"
# www ham shu serverga ko'rsatilgan bo'lsa, asosiy manzilga o'tkaziladi
if getent ahosts "www.$domain" >/dev/null; then
  printf '\nwww.%s {\n\tredir https://%s{uri} permanent\n}\n' "$domain" "$domain" >> "$tmp/Caddyfile"
fi
checked=$(caddy validate --adapter caddyfile --config "$tmp/Caddyfile" 2>&1) || stop "$checked"
if [ -f "$etc/caddy/Caddyfile" ] && ! cmp -s "$tmp/Caddyfile" "$etc/caddy/Caddyfile"; then
  cp "$etc/caddy/Caddyfile" "$etc/caddy/Caddyfile.oldingi"
fi
install -m 644 "$tmp/Caddyfile" "$etc/caddy/Caddyfile"
systemctl enable caddy
systemctl reload-or-restart caddy

say "Xavfsizlik devori: faqat ssh, http va https"
ssh_port=${SSH_CONNECTION:-22}
ufw allow "${ssh_port##* }/tcp"
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

say "Serverga faqat kalit bilan kirish"
# parolni internetdagi robotlar tinmay terib ko'radi. Kalit ishlayapti: bu skriptning o'zi kalit bilan kirib ishga tushgan
if [ -s "${HOME:-/root}/.ssh/authorized_keys" ]; then
  printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\n' > "$etc/ssh/sshd_config.d/10-uz.conf"
  sshd -t
  systemctl try-reload-or-restart ssh
fi

say "Server tayyor"
