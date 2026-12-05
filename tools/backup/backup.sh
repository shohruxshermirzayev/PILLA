#!/usr/bin/env bash
# PILLA zaxira nusxasi (lokal / sinov / kelajakda server): PostgreSQL (pg_dump, custom format) + Storage fayllari
# + nazorat ro'yxati (sha256, jadvallardagi qatorlar soni). Faqat o'qiydi: bazaga va fayllarga yozmaydi.
#
#   tools/backup/backup.sh <db konteyner> <storage konteyner yoki -> <chiqish papkasi>
#   masalan: tools/backup/backup.sh supabase_db_pilla_iso supabase_storage_pilla_iso ~/pilla-backups
#
# Shifrlash (ixtiyoriy, serverda majburiy): PILLA_BACKUP_GPG_RECIPIENT=<kalit> bo'lsa arxiv gpg bilan shifrlanadi va
# shifrlanmagan nusxa o'chiriladi. Kalit serverda saqlanmaydi (docs/BACKUP_AND_RECOVERY.md).
# Nusxada shaxsiy ma'lumot bor: papka faqat egasiga ochiq (umask 077), Git'ga qo'shilmaydi.
set -euo pipefail
umask 077

db=${1:?db konteyner nomi}
storage=${2:?storage konteyner nomi yoki -}
out_root=${3:?chiqish papkasi}
schemas=(public private auth storage supabase_migrations extensions)

stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="$out_root/pilla-$stamp"
mkdir -p "$out"

echo "[backup] baza: $db → $out/db.dump"
args=()
for s in "${schemas[@]}"; do args+=(-n "$s"); done
docker exec "$db" pg_dump -U postgres -d postgres -Fc --no-owner "${args[@]}" > "$out/db.dump"
docker exec -i "$db" pg_restore --list < "$out/db.dump" > /dev/null # arxiv o'qiladimi

echo "[backup] qatorlar soni (public, auth.users, storage.objects)"
docker exec "$db" psql -U postgres -d postgres -At -F $'\t' -c "
  select 'public.' || relname, n_live_tup from pg_stat_user_tables where schemaname = 'public'
  union all select 'auth.users', count(*) from auth.users
  union all select 'storage.objects', count(*) from storage.objects
  order by 1" > "$out/rows-estimate.tsv"
# Aniq son (taxminiy statistikaga ishonmaslik uchun) — tiklash sinovi shu fayl bilan solishtiradi.
docker exec "$db" psql -U postgres -d postgres -At -c "
  select string_agg(format('select %L as t, count(*) as n from %I.%I', schemaname || '.' || tablename, schemaname, tablename), ' union all ' order by tablename)
  from pg_tables where schemaname in ('public', 'private')" > "$out/.count.sql"
docker exec -i "$db" psql -U postgres -d postgres -At -F $'\t' < "$out/.count.sql" | sort > "$out/rows.tsv"
rm -f "$out/.count.sql" "$out/rows-estimate.tsv"

if [[ "$storage" != "-" ]]; then
  echo "[backup] Storage fayllari: $storage"
  # Fayl backend yo'li konteyner sozlamasidan (Supabase lokal: /mnt); S3 backend bo'lsa — provayderning o'z nusxasi.
  docker exec "$storage" sh -c 'cd "${FILE_STORAGE_BACKEND_PATH:-/var/lib/storage}" && tar -cf - .' > "$out/storage.tar"
  echo "[backup] Storage: $(tar -tf "$out/storage.tar" | grep -vc '/$') fayl"
fi

( cd "$out" && shasum -a 256 db.dump rows.tsv $( [[ -f storage.tar ]] && echo storage.tar ) > SHA256SUMS )

if [[ -n "${PILLA_BACKUP_GPG_RECIPIENT:-}" ]]; then
  echo "[backup] shifrlash: gpg → $out.tar.gpg"
  tar -C "$out_root" -cf - "pilla-$stamp" | gpg --batch --yes --encrypt --recipient "$PILLA_BACKUP_GPG_RECIPIENT" -o "$out.tar.gpg"
  rm -rf "$out"
  echo "[backup] tayyor: $out.tar.gpg"
else
  echo "[backup] tayyor: $out (shifrlanmagan — faqat lokal/sinov uchun)"
fi
