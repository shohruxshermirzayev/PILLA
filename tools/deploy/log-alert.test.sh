#!/usr/bin/env bash
# tools/deploy/log-alert.sh sinovi: signal xizmati o'rnida lokal fayl (curl file://… emas — kichik HTTP qabul qiluvchi o'rniga
# PATH'dagi soxta curl). Jurnal matni signalga tushmasligi tekshiriladi.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
cat > "$tmp/bin/curl" <<'SH'
#!/usr/bin/env bash
# Oxirgi argument — URL; --data-raw dan keyingi qiymat — tana.
body=""; url=""
while (($#)); do case "$1" in --data-raw) body="$2"; shift 2 ;; -*) [[ "$1" == "-m" || "$1" == "--retry" ]] && shift; shift ;; *) url="$1"; shift ;; esac; done
printf '%s %s\n' "$url" "$body" >> "$CURL_LOG"
SH
chmod +x "$tmp/bin/curl"
export PATH="$tmp/bin:$PATH" CURL_LOG="$tmp/curl.log" PILLA_ALERT_URL="https://hc.example/ping/abc"

secret_line='{"ts":"x","level":"error","service":"web","msg":"[pilla-web] request_error route=/[locale]/app type=render method=GET error=Error digest=123 student@example.com"}'
{ for _ in 1 2 3 4 5 6; do echo "$secret_line"; done; echo '{"ts":"x","level":"info","service":"web","msg":"ok"}'; } > "$tmp/bad.log"
echo '{"ts":"x","level":"info","service":"web","msg":"ok"}' > "$tmp/good.log"

PILLA_LOG_SOURCE="$tmp/good.log" "$here/log-alert.sh" >/dev/null
grep -q '^https://hc.example/ping/abc window=5m errors=0 request_errors=0 top=none$' "$tmp/curl.log" || { echo "FAIL: OK signal"; cat "$tmp/curl.log"; exit 1; }

if PILLA_LOG_SOURCE="$tmp/bad.log" "$here/log-alert.sh" >/dev/null; then echo "FAIL: chegaradan oshganda exit 0"; exit 1; fi
grep -q '^https://hc.example/ping/abc/fail window=5m errors=6 request_errors=6 top=request_error=6$' "$tmp/curl.log" || { echo "FAIL: /fail signal"; cat "$tmp/curl.log"; exit 1; }
if grep -q 'student@example.com\|digest=123' "$tmp/curl.log"; then echo "FAIL: jurnal matni signalga tushdi"; exit 1; fi
echo "log-alert: 3/3 OK"
