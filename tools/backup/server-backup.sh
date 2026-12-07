#!/usr/bin/env bash
# PILLA server zaxirasi (zaxira konteyneri ichida, infra/backup/Dockerfile). Har kecha:
#   1. PostgreSQL: pg_dump (custom format; public, private, auth, storage, supabase_migrations, extensions) + aniq qatorlar
#      soni (rows.tsv) — tiklash sinovi shu bilan solishtiradi;
#   2. Storage fayllari (fayl backend papkasi, faqat o'qish uchun ulangan): storage.tar;
#   3. SHA256SUMS; hammasi bitta arxivga va `age` bilan SHIFRLANADI (ochiq kalit bilan; yopiq kalit serverda YO'Q);
#   4. shifrlangan arxiv serverdan TASHQARIGA yuklanadi (rclone) va hajmi tekshiriladi;
#   5. tashqi joyda saqlash siyosati (retention.sh: 7 kunlik, 4 haftalik, 12 oylik), lokal nusxalar — oxirgi N ta;
#   6. signal: boshlanishi, muvaffaqiyati va xatosi `PILLA_BACKUP_HEALTHCHECK_URL` ga (healthchecks.io uslubi:
#      `<url>/start`, `<url>`, `<url>/fail`). Signal 26 soat kelmasa monitoring xizmatining o'zi ogohlantiradi.
#
# Muhit:
#   PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE      baza (superuser yoki pg_dump uchun yetarli huquqli rol)
#   PILLA_BACKUP_AGE_RECIPIENTS                          age ochiq kalit(lar)i, bo'sh joy bilan; MAJBURIY
#   PILLA_BACKUP_REMOTE                                  rclone manzili (masalan `offsite:pilla-backups`); MAJBURIY,
#                                                        faqat sinovda PILLA_BACKUP_LOCAL_ONLY=1 bilan bo'sh bo'lishi mumkin
#   PILLA_BACKUP_STORAGE_DIR                             Storage fayllari papkasi (ixtiyoriy; bo'lmasa — o'tkaziladi)
#   PILLA_BACKUP_DIR                                     lokal papka (standart /backups)
#   PILLA_BACKUP_KEEP_LOCAL                              lokal saqlanadigan arxivlar soni (standart 2)
#   PILLA_BACKUP_HEALTHCHECK_URL                         signal manzili (ixtiyoriy, serverda tavsiya etiladi)
#   RCLONE_CONFIG_*                                      rclone sozlamasi (kalitlar — server maxfiy sozlamalarida)
#
# Jurnalga kalitlar, parollar va ma'lumot yozilmaydi: faqat qadam nomi, hajm va sonlar.
set -Eeuo pipefail
umask 077

step="boshlash"
ping() {
  local suffix=$1 body=${2:-}
  [[ -n "${PILLA_BACKUP_HEALTHCHECK_URL:-}" ]] || return 0
  curl -fsS -m 10 --retry 3 --data-raw "$body" "${PILLA_BACKUP_HEALTHCHECK_URL%/}${suffix}" > /dev/null || echo "[backup] signal yuborilmadi" >&2
}
fail() {
  local code=$?
  echo "[backup] XATO: '$step' qadamida (kod $code)" >&2
  ping /fail "PILLA zaxira XATO: qadam=$step kod=$code"
  rm -rf "${work:-/nonexistent}"
  exit "$code"
}
trap fail ERR

: "${PILLA_BACKUP_AGE_RECIPIENTS:?PILLA_BACKUP_AGE_RECIPIENTS berilmagan: shifrlanmagan zaxira qilinmaydi}"
if [[ -z "${PILLA_BACKUP_REMOTE:-}" && "${PILLA_BACKUP_LOCAL_ONLY:-}" != 1 ]]; then
  echo "[backup] PILLA_BACKUP_REMOTE berilmagan: serverdan tashqari nusxasiz zaxira to'liq emas" >&2
  exit 2
fi
out_root=${PILLA_BACKUP_DIR:-/backups}
keep_local=${PILLA_BACKUP_KEEP_LOCAL:-2}
schemas=(public private auth storage supabase_migrations extensions)

ping /start
started=$(date +%s)
stamp=$(date -u +%Y%m%dT%H%M%SZ)
name="pilla-$stamp"
work=$(mktemp -d "$out_root/.work-XXXXXX")
mkdir "$work/$name"
dir="$work/$name"

step="pg_dump"
args=()
for s in "${schemas[@]}"; do args+=(-n "$s"); done
pg_dump -Fc --no-owner "${args[@]}" -f "$dir/db.dump"
pg_restore --list "$dir/db.dump" > /dev/null

step="qatorlar soni"
psql -X -v ON_ERROR_STOP=1 -At -c "
  select string_agg(format('select %L as t, count(*) as n from %I.%I', schemaname || '.' || tablename, schemaname, tablename), ' union all ' order by tablename)
  from pg_tables where schemaname in ('public', 'private')" > "$work/count.sql"
psql -X -v ON_ERROR_STOP=1 -At -F $'\t' -f "$work/count.sql" | sort > "$dir/rows.tsv"
tables=$(wc -l < "$dir/rows.tsv" | tr -d ' ')
rows=$(awk -F'\t' '{s+=$2} END {print s+0}' "$dir/rows.tsv")

files=0
if [[ -n "${PILLA_BACKUP_STORAGE_DIR:-}" ]]; then
  step="storage"
  tar -C "$PILLA_BACKUP_STORAGE_DIR" -cf "$dir/storage.tar" .
  files=$(tar -tf "$dir/storage.tar" | grep -vc '/$' || true)
fi

step="nazorat yig'indisi"
( cd "$dir" && sha256sum db.dump rows.tsv $( [[ -f storage.tar ]] && echo storage.tar ) > SHA256SUMS )

step="shifrlash"
recipients=()
for key in $PILLA_BACKUP_AGE_RECIPIENTS; do recipients+=(-r "$key"); done
archive="$out_root/$name.tar.age"
tar -C "$work" -cf - "$name" | gzip -6 | age "${recipients[@]}" -o "$archive.partial"
mv "$archive.partial" "$archive"
rm -rf "$work"
size=$(stat -c %s "$archive")

if [[ -n "${PILLA_BACKUP_REMOTE:-}" ]]; then
  step="tashqariga yuklash"
  remote="${PILLA_BACKUP_REMOTE%/}"
  rclone copyto --retries 3 "$archive" "$remote/$name.tar.age"
  remote_size=$(rclone size --json "$remote/$name.tar.age" | sed -E 's/.*"bytes":([0-9]+).*/\1/')
  if [[ "$remote_size" != "$size" ]]; then
    step="tashqi nusxa hajmi"
    echo "[backup] tashqi nusxa hajmi mos emas: $remote_size != $size" >&2
    false
  fi

  step="tashqi saqlash siyosati"
  rclone lsf --files-only "$remote" | retention.sh | while read -r old; do
    rclone deletefile "$remote/$old"
    echo "[backup] eskirgan tashqi nusxa o'chirildi: $old"
  done
fi

step="lokal saqlash siyosati"
find "$out_root" -maxdepth 1 -name 'pilla-*.tar.age' -printf '%f\n' | sort -r | tail -n +"$((keep_local + 1))" | while read -r old; do
  rm -f "$out_root/$old"
done

seconds=$(( $(date +%s) - started ))
summary="PILLA zaxira OK: $name.tar.age, $size bayt, $tables jadval / $rows qator, storage $files fayl, ${seconds}s"
echo "[backup] $summary"
ping "" "$summary"
