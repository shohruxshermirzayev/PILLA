#!/usr/bin/env bash
# M0: Supabase lokal PostgreSQL'ining versiyasi va imkoniyatlarini aniqlaydi
# (docs/ARCHITECTURE_MIGRATION_PLAN.md X-01, docs/M0_REPORT.md).
#
# Vaqtinchalik papkada `supabase init` va `supabase db start` bajariladi; repozitoriyga hech narsa
# yozilmaydi. Natijalar GitHub annotatsiyasi sifatida ham chiqadi (hisobga kirmasdan o'qiladi).
#
# Tekshiriladi:
#   1. PostgreSQL versiyasi, uuidv7() va kerakli kengaytmalar mavjudligi;
#   2. mavjud Drizzle migratsiyasi o'zgarishsiz qo'llanadimi (kutilgan: yo'q, K-06);
#   3. sof SQL uuidv7() funksiyasi bilan (D-38) migratsiyalar qo'llanadimi;
#   4. eski 42 ta baza va API testi shu bazada o'tadimi.
#
# 3- va 4-qadam yiqilsa skript xato qaytaradi: D-38 yondashuvi ishlashi shart.
#
# Talab: Docker, Supabase CLI, pnpm (bog'liqliklar o'rnatilgan, @pilla/shared yig'ilgan).
# Lokal ishga tushirish: bash tools/ci/supabase-probe.sh
set -euo pipefail

# Tashqi telemetriya yo'q (D-21).
export DO_NOT_TRACK=1 SUPABASE_TELEMETRY_DISABLED=1

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
PROBE="${WORK}/pilla-probe"
BASE="postgresql://postgres:postgres@127.0.0.1:54322"

notice() { echo "::notice title=supabase-probe: $1::$2"; }
fail() { echo "::error title=supabase-probe: $1::$2"; exit 1; }

cleanup() {
  (cd "${PROBE}" 2> /dev/null && supabase stop --no-backup > /dev/null 2>&1) || true
  rm -rf "${WORK}"
}
trap cleanup EXIT

mkdir -p "${PROBE}"
cd "${PROBE}"
supabase init > /dev/null
supabase db start

DB="$(docker ps --format '{{.Names}}' | grep '^supabase_db_' | head -n 1)"
[ -n "${DB}" ] || fail "baza" "Supabase PostgreSQL konteyneri topilmadi"
q() { docker exec -i "${DB}" psql -U postgres -d "${2:-postgres}" -v ON_ERROR_STOP=1 -Atc "$1"; }

echo "== 1. Versiya va imkoniyatlar"
image="$(docker inspect -f '{{.Config.Image}}' "${DB}")"
version="$(q 'select version()')"
version_num="$(q 'show server_version_num')"
has_uuidv7="$(q "select to_regprocedure('uuidv7()') is not null")"
extensions="$(q "select string_agg(name || ' ' || default_version, ', ' order by name) from pg_available_extensions where name in ('vector', 'pgcrypto', 'uuid-ossp', 'pg_uuidv7', 'pg_cron', 'pg_net', 'pg_trgm', 'unaccent', 'pgaudit', 'moddatetime', 'pgtap', 'supabase_vault')")"
echo "tasvir: ${image}"
echo "versiya: ${version}"
echo "uuidv7() mavjud: ${has_uuidv7}"
echo "kengaytmalar: ${extensions}"
notice "versiya" "CLI $(supabase --version | tail -n 1) | ${image} | server_version_num=${version_num} | uuidv7() mavjud=${has_uuidv7}"
notice "kengaytmalar" "${extensions}"

echo "== 2. Mavjud migratsiya o'zgarishsiz"
cd "${REPO}"
q 'create database pilla_raw' > /dev/null
if docker exec -i "${DB}" psql -U postgres -d pilla_raw -v ON_ERROR_STOP=1 -q \
  < apps/api/drizzle/0000_identity_access_audit.sql > "${WORK}/migrate-raw.log" 2>&1; then
  raw="qo'llandi"
else
  raw="qo'llanmadi: $(grep -m 1 'ERROR' "${WORK}/migrate-raw.log" | tr -d '%' | cut -c1-200 || true)"
fi
echo "natija: ${raw}"
notice "migratsiya (o'zgarishsiz)" "${raw}"

echo "== 3. Sof SQL uuidv7() bilan (D-38)"
# template1 ga o'rnatiladi: 4-qadamdagi testlar yaratadigan vaqtinchalik bazalar ham meros oladi.
docker exec -i "${DB}" psql -U supabase_admin -d template1 -v ON_ERROR_STOP=1 -q < tools/ci/uuidv7-probe.sql
q 'create database pilla_shim' > /dev/null
checks="$(q "select 'versiya7=' || bool_and(substring(id::text from 15 for 1) = '7') || ' variant=' || bool_and(substring(id::text from 20 for 1) in ('8', '9', 'a', 'b')) || ' takrorsiz=' || (count(distinct id) = count(*)) from (select uuidv7() as id from generate_series(1, 1000)) s" pilla_shim)"
echo "funksiya tekshiruvi: ${checks}"
[ "${checks}" = "versiya7=true variant=true takrorsiz=true" ] || fail "uuidv7()" "funksiya noto'g'ri qiymat qaytardi: ${checks}"

for attempt in 1 2; do
  if ! DATABASE_URL="${BASE}/pilla_shim" pnpm --filter @pilla/api db:migrate > "${WORK}/migrate-shim.log" 2>&1; then
    tail -n 20 "${WORK}/migrate-shim.log"
    fail "migratsiya (uuidv7 funksiyasi bilan)" "${attempt}-urinish yiqildi"
  fi
done
tables="$(q "select string_agg(table_name, ', ' order by table_name) from information_schema.tables where table_schema = 'public'" pilla_shim)"
echo "natija: ikki marta qo'llandi; jadvallar: ${tables}"
notice "migratsiya (uuidv7 funksiyasi bilan)" "ikki marta qo'llandi; jadvallar: ${tables}; ${checks}"

echo "== 4. Eski 42 ta baza va API testi Supabase PostgreSQL'ida"
TEST_DATABASE_URL="${BASE}/postgres" pnpm --filter @pilla/api test:e2e \
  --reporter=default --reporter=json --outputFile.json="${WORK}/e2e-report.json"
node tools/ci/assert-test-count.mjs "${WORK}/e2e-report.json" 42 "baza va API (Supabase PostgreSQL ${version_num})"
