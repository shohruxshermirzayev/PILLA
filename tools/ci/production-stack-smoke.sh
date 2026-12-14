#!/usr/bin/env bash
# Ishchi to'plam sinovi (infra/production/compose.yml): tasvirlar yig'iladi, toza baza ko'tariladi, migratsiyalar
# qo'llanadi va ilova sog'lomligi tekshiriladi. Caddy (HTTPS, domen) bu sinovga kirmaydi — u alohida
# `caddy validate` bilan tekshiriladi. Sirlar har safar tasodifiy (tools/deploy/generate-secrets.mjs), sinov tugagach
# to'plam va volume'lar o'chiriladi.
#
#   bash tools/ci/production-stack-smoke.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

work="$(mktemp -d "${PILLA_SMOKE_TMP:-${TMPDIR:-/tmp}}/pilla-smoke.XXXXXX")"
env_file="$work/env"
project="pilla-smoke-$$"
compose=(docker compose)
docker compose version >/dev/null 2>&1 || compose=(docker-compose)
dc() { "${compose[@]}" -p "$project" -f infra/production/compose.yml --env-file "$env_file" "$@"; }
# Joriy bosqich: yiqilsa qaysi bosqichda ekani ochiq annotatsiyada ko'rinadi (GitHub logini hisobsiz o'qib bo'lmaydi).
step="boshlanish"
stage() { step="$1"; echo "== $1"; }
# GitHub annotatsiyasi uchun bir qator: yangi qatorlar bo'shliqqa, `%` olib tashlanadi, uzunlik cheklanadi.
one_line() { tr '\n' ' ' | tr -d '%' | cut -c1-900; }
# Tarmoqqa bog'liq buyruq (tasvir yig'ish va yuklash): 3 urinish, oraliq ortib boradi.
retry() {
  local attempt
  for attempt in 1 2 3; do
    "$@" && return 0
    echo "::warning title=smoke: ${step} (urinish ${attempt})::$*"
    sleep $((attempt * 15))
  done
  return 1
}
cleanup() {
  local code=$?
  if (( code != 0 )); then
    dc ps -a || true
    dc logs --no-color --tail 40 web ai auth storage gateway || true
    if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
      echo "::error title=smoke: ${step}::kod ${code}; $(dc ps -a --format '{{.Service}}={{.State}}' 2>/dev/null | one_line)"
      for service in web ai auth storage gateway db; do
        tail_log="$(dc logs --no-color --no-log-prefix --tail 12 "$service" 2>&1 | one_line)"
        # Ishga tushmagan xizmatda log yo'q — bo'sh annotatsiya chiqarilmaydi.
        if [[ -n "${tail_log// /}" ]]; then echo "::error title=smoke ${step}: ${service}::${tail_log}"; fi
      done
    fi
  fi
  dc --profile ops down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$code"
}
trap cleanup EXIT

node tools/deploy/generate-secrets.mjs "$env_file" >/dev/null
cat >> "$env_file" <<'ENV'
DEPLOY_ENV=staging
PILLA_DOMAIN=pilla.example
ACME_EMAIL=ops@pilla.example
TRUSTED_PROXY_COUNT=1
RATE_LIMIT_STORE=database
PILLA_BACKUP_AGE_RECIPIENTS=sinov-uchun-kalit-emas
PILLA_BACKUP_REMOTE=offsite:pilla-backups
ENV

stage "compose config"
dc --profile ops --profile antivirus config -q

stage "tasvirlar"
# Lokal takroriy sinovda: PILLA_SMOKE_SKIP_BUILD=1 — mavjud pilla-web:local va pilla-ai:local ishlatiladi.
[[ "${PILLA_SMOKE_SKIP_BUILD:-}" == "1" ]] || retry dc build web ai

stage "baza va Supabase"
retry dc pull --quiet --ignore-buildable db auth rest storage gateway
dc up -d --wait db auth rest storage gateway

stage "migratsiyalar"
dc --profile ops run --rm migrate --apply
dc --profile ops run --rm migrate | tee "$work/migrate.txt"
grep -q "qo'llanmagan: 0" "$work/migrate.txt"

stage "zaxira (backup xizmati, yangi volume)"
# Haqiqiy `backup` xizmati compose'dagi nomli volume bilan: volume huquqlari, pg_dump, Storage arxivi, age shifrlash va
# rclone yuklash. Kalit har safar yangi (faqat ochiq qismi ishlatiladi), "tashqi joy" — konteyner ichidagi papka.
retry dc --profile ops build backup
recipient="$(dc --profile ops run --rm --no-deps --entrypoint age-keygen backup 2>&1 >/dev/null | sed -n 's/^Public key: //p')"
[[ "$recipient" == age1* ]]
dc --profile ops run --rm -e PILLA_BACKUP_AGE_RECIPIENTS="$recipient" -e RCLONE_CONFIG_OFFSITE_TYPE=local \
  -e PILLA_BACKUP_REMOTE=offsite:/tmp/offsite -e PILLA_BACKUP_HEALTHCHECK_URL= backup | tee "$work/backup.txt"
grep -q "PILLA zaxira OK" "$work/backup.txt"

stage "ilova"
dc up -d --wait web ai
# Konteyner sog'lom deb belgilangach ham baza ulanishi bir necha soniya kechikishi mumkin: 5 urinish.
health=""
for attempt in 1 2 3 4 5; do
  health="$(dc exec -T web node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>{console.log(r.status, await r.text())}).catch(e=>console.log('xato', e.message))" || true)"
  grep -q '^200 .*"database":"up"' <<<"$health" && break
  sleep 3
done
echo "$health"
grep -q '^200 .*"database":"up"' <<<"$health"
dc exec -T ai python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/ai/health').status==200 else 1)"

# Ishga tushishdagi sozlama tekshiruvi: xato yo'q, xodimlar TOTP bayrog'i haqida ogohlantirish bor (baza ulangan).
logs="$(dc logs --no-color --no-log-prefix web)"
if grep -q 'deploy_check \[error\]' <<<"$logs"; then echo "deploy_check xatosi"; exit 1; fi
grep -q 'STAFF_MFA_NOT_REQUIRED' <<<"$logs"
# Jurnal JSON ko'rinishida.
grep -m1 '^{"ts":' <<<"$logs" >/dev/null

stage "to'lov cheklarini o'chirish (receipts-purge, service_role, ichki tarmoq)"
purge="$(dc --profile ops run --rm receipts-purge)"
echo "$purge"
grep -q '"event":"receipts.purge".*"failed":0' <<<"$purge"

stage "tashqi port: faqat caddy (bu sinovda ishga tushirilmagan) — boshqa xizmatda port yo'q"
if dc ps --format '{{.Service}} {{.Publishers}}' | grep -v '^caddy' | grep -qE '[0-9]+->'; then echo "ichki xizmat porti ochiq"; exit 1; fi

echo "OK: ishchi to'plam sinovi o'tdi"
