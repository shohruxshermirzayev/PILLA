#!/usr/bin/env bash
# Kunlik lokal baza zaxirasi (launchd: uz.pilla.db-backup). Git'dan tashqaridagi ma'lumot — Supabase bazasi va
# foydalanuvchi yuklagan fayllar — ~/PILLA-backups ga (papka faqat egasiga ochiq). GitHub'ga YUBORILMAYDI.
# Saqlash: oxirgi 14 kun. Docker ishlamayotgan bo'lsa — o'tkazib yuboriladi va xabar beriladi.
# Shifrlash: PILLA_BACKUP_GPG_RECIPIENT ~/Library/Application Support/PILLA/db-backup.env da berilsa.
set -uo pipefail
umask 077
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
app="$HOME/Library/Application Support/PILLA"
out="${PILLA_DB_BACKUP_DIR:-$HOME/PILLA-backups}"
db="${PILLA_DB_CONTAINER:-supabase_db_pilla}"
storage="${PILLA_STORAGE_CONTAINER:-supabase_storage_pilla}"
log="$HOME/Library/Logs/pilla-db-backup.log"
[ -f "$app/db-backup.env" ] && . "$app/db-backup.env"
notify() { /usr/bin/osascript -e "display notification \"$1\" with title \"PILLA baza zaxirasi\"" >/dev/null 2>&1 || true; }
stamp() { date '+%Y-%m-%d %H:%M:%S'; }
mkdir -p "$out" && chmod 700 "$out"

if ! docker inspect -f '{{.State.Running}}' "$db" 2>/dev/null | grep -q true; then
  echo "$(stamp) o'tkazildi: $db ishlamayapti" >> "$log"; notify "O'tkazildi: lokal baza ($db) ishlamayapti"; exit 0
fi
if bash "$app/backup.sh" "$db" "$storage" "$out" >> "$log" 2>&1; then
  echo "$(stamp) OK: $(ls -1t "$out" | head -1)" >> "$log"
  find "$out" -maxdepth 1 -name 'pilla-20*' -mtime +14 -exec rm -rf {} + 2>/dev/null
else
  echo "$(stamp) XATO (batafsil yuqorida)" >> "$log"; notify "Baza zaxirasi muvaffaqiyatsiz — $log"
  exit 1
fi
