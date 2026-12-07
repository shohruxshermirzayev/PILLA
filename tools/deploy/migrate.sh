#!/usr/bin/env bash
# PILLA — baza migratsiyalarini qo'llash (supabase/migrations/*.sql), Supabase CLI bilan bir xil hisob jadvalida
# (`supabase_migrations.schema_migrations`). docs/deploy/DEPLOY-RUNBOOK.md.
#
#   docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production run --rm migrate              # faqat ro'yxat
#   docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production run --rm migrate --apply      # qo'llash
#
# Qoidalar:
#   * Sukut bo'yicha hech narsa o'zgartirilmaydi (`--dry-run`): qaysi migratsiyalar qo'llanmagani ko'rsatiladi.
#   * `--apply` — har bir migratsiya alohida tranzaksiyada (`psql -1`), xato bo'lsa to'xtaydi; qo'llangani hisobga yoziladi.
#   * Ishchi bazada `--apply` faqat egasining ruxsati va yangi zaxiradan keyin (BACKUP.md).
#   * `supabase/rollback/` fayllari avtomatik ishlatilmaydi.
# Muhit: PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE. Ixtiyoriy: MIGRATIONS_DIR (standart /work/supabase/migrations).
set -euo pipefail
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"

mode="dry-run"
case "${1:---dry-run}" in
  --dry-run) mode="dry-run" ;;
  --apply) mode="apply" ;;
  *) echo "Foydalanish: migrate.sh [--dry-run|--apply]" >&2; exit 2 ;;
esac

dir="${MIGRATIONS_DIR:-/work/supabase/migrations}"
[[ -d "$dir" ]] || { echo "migratsiyalar papkasi topilmadi: $dir" >&2; exit 2; }

psql_q() { psql -X -v ON_ERROR_STOP=1 -At "$@"; }

psql_q -c "create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);" >/dev/null

applied="$(psql_q -c "select version from supabase_migrations.schema_migrations order by version")"

pending=()
for file in "$dir"/*.sql; do
  base="$(basename "$file" .sql)"
  version="${base%%_*}"
  [[ "$version" =~ ^[0-9]{14}$ ]] || { echo "noto'g'ri nom: $base" >&2; exit 2; }
  grep -qx "$version" <<<"$applied" || pending+=("$file")
done

echo "qo'llangan: $(grep -c . <<<"$applied" || true), qo'llanmagan: ${#pending[@]}"
for file in "${pending[@]}"; do echo "  - $(basename "$file")"; done

if [[ "$mode" == "dry-run" ]]; then
  [[ ${#pending[@]} -eq 0 ]] || echo "Qo'llash uchun: --apply (avval zaxira!)"
  exit 0
fi

for file in "${pending[@]}"; do
  base="$(basename "$file" .sql)"
  version="${base%%_*}"
  name="${base#*_}"
  echo "qo'llanmoqda: $base"
  # Migratsiya va uning hisob yozuvi bitta tranzaksiyada: yarim qo'llangan holat qolmaydi.
  {
    cat "$file"
    printf "\ninsert into supabase_migrations.schema_migrations (version, name) values ('%s', '%s');\n" "$version" "$name"
  } | psql -X -v ON_ERROR_STOP=1 -q -1 >/dev/null
done

psql_q -c "notify pgrst, 'reload schema'" >/dev/null
echo "tayyor: ${#pending[@]} ta migratsiya qo'llandi"
