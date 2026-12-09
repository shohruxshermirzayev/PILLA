#!/usr/bin/env bash
# tools/deploy/restart-unhealthy.sh sinovi: docker va curl o'rnida PATH'dagi soxta buyruqlar.
# Tekshiriladi: sog' holatda hech narsa qayta ishga tushmaydi; holatsiz xizmat (web) qayta ishga tushadi; baza (db)
# avtomatik qayta ishga tushirilMAYDI, faqat signal; baza sog' bo'lmasa hech narsa qayta ishga tushmaydi (web va rest
# healthcheck'i bazaga bog'liq — sabab bazada); boshqa compose loyihasining konteyneri tanlanmaydi.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
cat > "$tmp/bin/docker" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$DOCKER_LOG"
case "$1" in
  ps)
    # Skript loyiha va holat filtrini berishi shart — aks holda begona konteynerlar ham ko'rinadi.
    [[ "$*" == *"label=com.docker.compose.project=pilla"* ]] || exit 0
    if [[ "$*" == *"com.docker.compose.service=db"* && "$*" == *"health=healthy"* ]]; then
      if [[ "${DB_HEALTHY:-1}" == 1 ]]; then echo dbc0ffee; fi
    elif [[ "$*" == *"health=unhealthy"* ]]; then
      cat "$UNHEALTHY"
    fi ;;
  restart) echo "$2" ;;
esac
SH
cat > "$tmp/bin/curl" <<'SH'
#!/usr/bin/env bash
body=""; url=""
while (($#)); do case "$1" in --data-raw) body="$2"; shift 2 ;; -*) [[ "$1" == "-m" || "$1" == "--retry" ]] && shift; shift ;; *) url="$1"; shift ;; esac; done
printf '%s %s\n' "$url" "$body" >> "$CURL_LOG"
SH
chmod +x "$tmp/bin/docker" "$tmp/bin/curl"
export PATH="$tmp/bin:$PATH" DOCKER_LOG="$tmp/docker.log" CURL_LOG="$tmp/curl.log" UNHEALTHY="$tmp/unhealthy.txt"
export PILLA_ALERT_URL="https://hc.example/ping/abc"

# 1) Hammasi sog': qayta ishga tushirish ham, signal ham yo'q.
: > "$UNHEALTHY"
"$here/restart-unhealthy.sh" >/dev/null
if grep -q '^restart' "$tmp/docker.log"; then echo "FAIL: sog' holatda restart"; exit 1; fi
if [[ -s "$tmp/curl.log" ]]; then echo "FAIL: sog' holatda signal"; exit 1; fi

# 2) Baza sog', web va clamav nosog': ikkalasi qayta ishga tushadi.
printf 'web c0ffee01\nclamav c0ffee04\n' > "$UNHEALTHY"
out="$("$here/restart-unhealthy.sh")"
grep -qx 'restart c0ffee01' "$tmp/docker.log" || { echo "FAIL: web qayta ishga tushmadi"; cat "$tmp/docker.log"; exit 1; }
grep -qx 'restart c0ffee04' "$tmp/docker.log" || { echo "FAIL: clamav qayta ishga tushmadi"; exit 1; }
grep -q '^https://hc.example/ping/abc/fail restarted=web,clamav skipped=none$' "$tmp/curl.log" || { echo "FAIL: signal"; cat "$tmp/curl.log"; exit 1; }
grep -q '"event":"watchdog.restart".*"service":"web"' <<<"$out" || { echo "FAIL: jurnal yozuvi"; echo "$out"; exit 1; }

# 3) Baza nosog' (web va rest ham — oqibat): hech narsa qayta ishga tushmaydi, faqat signal.
: > "$tmp/docker.log"; : > "$tmp/curl.log"
printf 'web c0ffee01\ndb c0ffee02\nrest c0ffee05\n' > "$UNHEALTHY"
out="$(DB_HEALTHY=0 "$here/restart-unhealthy.sh")"
if grep -q '^restart' "$tmp/docker.log"; then echo "FAIL: baza nosog'ida restart"; cat "$tmp/docker.log"; exit 1; fi
grep -q '^https://hc.example/ping/abc/fail restarted=none skipped=web,db,rest db=not_healthy$' "$tmp/curl.log" || { echo "FAIL: baza signali"; cat "$tmp/curl.log"; exit 1; }
grep -q '"event":"watchdog.db_not_healthy"' <<<"$out" || { echo "FAIL: baza jurnal yozuvi"; echo "$out"; exit 1; }

# 4) Signal manzili berilmasa ham ishlaydi (faqat jurnal).
: > "$tmp/docker.log"; : > "$tmp/curl.log"
printf 'ai c0ffee03\n' > "$UNHEALTHY"
PILLA_ALERT_URL="" "$here/restart-unhealthy.sh" >/dev/null
grep -qx 'restart c0ffee03' "$tmp/docker.log" || { echo "FAIL: ai qayta ishga tushmadi"; exit 1; }
if [[ -s "$tmp/curl.log" ]]; then echo "FAIL: URL'siz signal"; exit 1; fi
echo "restart-unhealthy: 4/4 OK"
