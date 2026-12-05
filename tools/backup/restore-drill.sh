#!/usr/bin/env bash
# Tiklash sinovi (drill): zaxira nusxasini o'sha PostgreSQL klasteridagi VAQTINCHALIK bazaga tiklaydi, jadvallardagi
# qatorlar sonini nusxa olingan paytdagi son bilan solishtiradi va vaqtinchalik bazani o'chiradi. Ishlayotgan
# `postgres` bazasiga tegmaydi. Asosiy (lokal yoki server) klasterda faqat PILLA_DRILL_ALLOW=1 bilan.
#
#   tools/backup/restore-drill.sh <db konteyner> <zaxira papkasi>
set -euo pipefail

db=${1:?db konteyner nomi}
dir=${2:?zaxira papkasi (pilla-YYYYMMDDTHHMMSSZ)}
if [[ "$db" != *_iso && "${PILLA_DRILL_ALLOW:-}" != 1 ]]; then
  echo "faqat sinov (…_iso) konteynerida; boshqasida PILLA_DRILL_ALLOW=1" >&2
  exit 2
fi

( cd "$dir" && shasum -a 256 -c SHA256SUMS )
drill="pilla_drill_$(date +%s)"
cleanup() { docker exec "$db" psql -U postgres -d postgres -q -c "drop database if exists $drill with (force)" >/dev/null 2>&1 || true; }
trap cleanup EXIT

start=$(date +%s)
docker exec "$db" psql -U postgres -d postgres -q -c "create database $drill"
# Yangi bazadagi bo'sh `public` sxemasi nusxadagisi bilan to'qnashadi.
docker exec "$db" psql -U postgres -d "$drill" -q -c "drop schema public"
# Rollar klaster darajasida mavjud (Supabase). Ruxsatlar (GRANT, default privileges) ham tiklanadi — buning uchun
# superuser kerak (Supabase lokal: supabase_admin). Egalik tiklanmaydi (--no-owner).
docker exec -i "$db" pg_restore -U "${PILLA_DRILL_SUPERUSER:-supabase_admin}" -d "$drill" --no-owner --exit-on-error < "$dir/db.dump"
seconds=$(( $(date +%s) - start ))

docker exec "$db" psql -U postgres -d "$drill" -At -c "
  select string_agg(format('select %L as t, count(*) as n from %I.%I', schemaname || '.' || tablename, schemaname, tablename), ' union all ' order by tablename)
  from pg_tables where schemaname in ('public', 'private')" > "$dir/.drill-count.sql"
docker exec -i "$db" psql -U postgres -d "$drill" -At -F $'\t' < "$dir/.drill-count.sql" | sort > "$dir/rows-restored.tsv"
rm -f "$dir/.drill-count.sql"

if diff -u "$dir/rows.tsv" "$dir/rows-restored.tsv"; then
  tables=$(wc -l < "$dir/rows.tsv" | tr -d ' ')
  rows=$(awk -F'\t' '{s+=$2} END {print s}' "$dir/rows.tsv")
  echo "[drill] OK: $tables jadval, $rows qator mos; tiklash ${seconds} s"
else
  echo "[drill] XATO: qatorlar soni mos emas" >&2
  exit 1
fi
