#!/usr/bin/env bash
# M6: AI xizmati haqiqiy jarayon sifatida ishga tushadi (docs/M6_REPORT.md).
#
#   1. kalitsiz ishga tushadi, /ai/health javob beradi, "ready" false, kalit va server nomi oshkor emas;
#   2. noto'g'ri sozlama bilan ishga tushmaydi (chiqish kodi 1), xabarda faqat o'zgaruvchi nomi.
#
# Talab: apps/ai bog'liqliklari o'rnatilgan Python muhiti faol. Ishlatish: bash tools/ci/ai-smoke.sh
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${AI_SMOKE_PORT:-38917}"
WORK="$(mktemp -d)"
PID=""

fail() { echo "::error title=ai-smoke::$1"; exit 1; }
cleanup() {
  [ -n "${PID}" ] && kill "${PID}" 2> /dev/null || true
  rm -rf "${WORK}"
}
trap cleanup EXIT

cd "${REPO}/apps/ai"
export PYTHONPATH=src

echo "== 1. Kalitsiz ishga tushirish"
env -u AI_PRIMARY_PROVIDER -u AI_FALLBACK_PROVIDER -u ANTHROPIC_API_KEY -u OPENAI_API_KEY -u GEMINI_API_KEY \
  AI_PORT="${PORT}" python -m pilla_ai > "${WORK}/server.log" 2>&1 &
PID=$!
code="000"
for _ in $(seq 1 60); do
  code="$(curl -s -D "${WORK}/headers" -o "${WORK}/body.json" -w '%{http_code}' --max-time 5 "http://127.0.0.1:${PORT}/ai/health" || true)"
  [ "${code}" = "200" ] && break
  kill -0 "${PID}" 2> /dev/null || { cat "${WORK}/server.log"; fail "xizmat to'xtab qoldi"; }
  sleep 0.25
done
[ "${code}" = "200" ] || { cat "${WORK}/server.log"; fail "salomatlik manzili javob bermadi (${code})"; }
cat "${WORK}/body.json"; echo
grep -q '"service":"pilla-ai"' "${WORK}/body.json" || fail "kutilmagan javob"
grep -q '"ready":false' "${WORK}/body.json" || fail "kalitsiz xizmat tayyor deb ko'rsatildi"
if grep -q -i '^server:' "${WORK}/headers"; then fail "javob sarlavhasida server dasturi oshkor qilingan"; fi
kill "${PID}"; wait "${PID}" 2> /dev/null || true; PID=""

echo "== 2. Noto'g'ri sozlama"
set +e
AI_PRIMARY_PROVIDER=claude ANTHROPIC_API_KEY="" AI_PORT="${PORT}" python -m pilla_ai > "${WORK}/bad.log" 2>&1
status=$?
set -e
cat "${WORK}/bad.log"
[ "${status}" = "1" ] || fail "noto'g'ri sozlama bilan chiqish kodi ${status} (kutilgan: 1)"
grep -q 'AI_PRIMARY_PROVIDER' "${WORK}/bad.log" || fail "xabarda o'zgaruvchi nomi yo'q"

echo "::notice title=ai-smoke::kalitsiz ishga tushdi (ready: false, server nomi oshkor emas); noto'g'ri sozlama bilan ishga tushmadi"
