#!/usr/bin/env bash
# M5: veb-serverning salomatlik manzili haqiqiy Supabase bilan (docs/M5_REPORT.md).
#
# Yig'ilgan ilova ishchi rejimda ishga tushiriladi va butun zanjir sinaladi:
#   brauzer o'rnida curl → Next.js /api/health → Supabase API shlyuzi → REST xizmati → baza.
# Keyin API shlyuzi to'xtatiladi: manzil 503 qaytarishi va sababni oshkor qilmasligi kerak;
# shlyuz qaytgach holat server qayta ishga tushirilmasdan tiklanishi kerak.
#
# Talab: `supabase start` bajarilgan, `pnpm --filter @pilla/web build` bajarilgan.
# Lokal ishga tushirish: bash tools/ci/web-health-check.sh
set -euo pipefail

export DO_NOT_TRACK=1 SUPABASE_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${WEB_HEALTH_PORT:-3917}"
URL="http://127.0.0.1:${PORT}/api/health"
WORK="$(mktemp -d)"
SERVER_PID=""

fail() { echo "::error title=web-health-check::$1"; exit 1; }

cleanup() {
  [ -n "${SERVER_PID}" ] && kill "${SERVER_PID}" 2> /dev/null || true
  # Shlyuz to'xtatilgan holda qolib ketmasin.
  [ -n "${GATEWAY:-}" ] && docker start "${GATEWAY}" > /dev/null 2>&1 || true
  rm -rf "${WORK}"
}
trap cleanup EXIT

cd "${REPO}"
[ -f apps/web/.next/BUILD_ID ] || fail "apps/web yig'ilmagan: avval pnpm --filter @pilla/web build"

# Lokal Supabase manzili va ochiq kaliti. Kalit chop etilmaydi.
supabase status -o env > "${WORK}/supabase.env" 2> /dev/null
set -a; . "${WORK}/supabase.env"; set +a
rm -f "${WORK}/supabase.env"
GATEWAY="$(docker ps --format '{{.Names}}' | grep '^supabase_kong_' | head -n 1)"
[ -n "${GATEWAY}" ] || fail "Supabase API shlyuzi konteyneri topilmadi"

(
  cd apps/web
  SUPABASE_URL="${API_URL}" SUPABASE_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-${ANON_KEY}}" NODE_ENV=production \
    exec node node_modules/next/dist/bin/next start -p "${PORT}" -H 127.0.0.1
) > "${WORK}/server.log" 2>&1 &
SERVER_PID=$!

# Holat kodi va javob matnini oladi; server javob bermasa kod "000".
probe() { curl -s -o "${WORK}/body.json" -w '%{http_code}' --max-time 10 "${URL}" || true; }

wait_for() {
  local expected="$1" code=""
  for _ in $(seq 1 60); do
    code="$(probe)"
    [ "${code}" = "${expected}" ] && return 0
    kill -0 "${SERVER_PID}" 2> /dev/null || { cat "${WORK}/server.log"; fail "veb-server to'xtab qoldi"; }
    sleep 0.5
  done
  cat "${WORK}/server.log"
  fail "kutilgan holat kodi ${expected}, olingani ${code}: $(tr -d '%' < "${WORK}/body.json" | cut -c1-200)"
}

echo "== 1. Supabase ishlayotganda"
wait_for 200
grep -q '"status":"ok"' "${WORK}/body.json" || fail "holat ok emas: $(cat "${WORK}/body.json")"
grep -q '"database":"up"' "${WORK}/body.json" || fail "baza up emas: $(cat "${WORK}/body.json")"
cat "${WORK}/body.json"; echo

echo "== 2. API shlyuzi to'xtatilganda"
docker stop "${GATEWAY}" > /dev/null
wait_for 503
grep -q '"status":"degraded"' "${WORK}/body.json" || fail "holat degraded emas: $(cat "${WORK}/body.json")"
grep -q '"database":"down"' "${WORK}/body.json" || fail "baza down emas: $(cat "${WORK}/body.json")"
if grep -q -i -E 'ECONNREFUSED|fetch failed|54321|supabase' "${WORK}/body.json"; then
  fail "javobda ichki tafsilot bor: $(cat "${WORK}/body.json")"
fi
cat "${WORK}/body.json"; echo

echo "== 3. API shlyuzi qaytgach"
docker start "${GATEWAY}" > /dev/null
wait_for 200
cat "${WORK}/body.json"; echo

echo "::notice title=web-health-check::haqiqiy Supabase bilan: 200 (ok, up) → shlyuz to'xtaganda 503 (degraded, down), sabab oshkor qilinmadi → qaytgach 200"
