#!/usr/bin/env bash
# PILLA avtomatik zaxirasini macOS'ga o'rnatadi (launchd, foydalanuvchi darajasida; root kerak emas).
#
#   tools/backup/install-auto-sync.sh install [papka|branch ...]   — o'rnatish yoki yangilash
#   tools/backup/install-auto-sync.sh uninstall                    — o'chirish (GitHub'dagi zaxira qoladi)
#   tools/backup/install-auto-sync.sh status
#
# Ikki vazifa:
#   uz.pilla.auto-sync  — har 5 daqiqada: ishchi papkalar → backup/auto-sync* branch'lari → GitHub (auto-sync.sh)
#   uz.pilla.db-backup  — har kuni 03:30 da (kompyuter uxlagan bo'lsa — uyg'onganda): lokal Supabase bazasi va
#                         Storage fayllari → ~/PILLA-backups (Git'ga EMAS: ichida shaxsiy ma'lumot bor)
# Skriptlar ~/Library/Application Support/PILLA/ ga nusxalanadi: ishchi papkada branch almashsa ham zaxira to'xtamaydi.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
app="$HOME/Library/Application Support/PILLA"
agents="$HOME/Library/LaunchAgents"
uid=$(id -u)

plist() { # <label> <script> <interval-xml>
  cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$2</string></array>
  $3
  <key>RunAtLoad</key><true/>
  <key>LowPriorityIO</key><true/>
  <key>Nice</key><integer>10</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/$1.out.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/$1.out.log</string>
</dict>
</plist>
PLIST
}

case "${1:-}" in
  install)
    shift
    mkdir -p "$app/auto-sync" "$agents" "$HOME/Library/Logs"
    install -m 0755 "$here/auto-sync.sh" "$app/auto-sync.sh"
    install -m 0755 "$here/db-backup-daily.sh" "$app/db-backup-daily.sh"
    install -m 0755 "$here/backup.sh" "$app/backup.sh"
    conf="$app/auto-sync/worktrees.conf"
    if [ "$#" -gt 0 ]; then
      { echo "# <papka>|<zaxira branch> — faqat backup/auto-sync* branch'lari"; printf '%s\n' "$@"; } > "$conf"
    elif [ ! -f "$conf" ]; then
      { echo "# <papka>|<zaxira branch> — faqat backup/auto-sync* branch'lari"; echo "$repo|backup/auto-sync"; } > "$conf"
    fi
    plist uz.pilla.auto-sync "$app/auto-sync.sh" "<key>StartInterval</key><integer>300</integer>" > "$agents/uz.pilla.auto-sync.plist"
    plist uz.pilla.db-backup "$app/db-backup-daily.sh" "<key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>30</integer></dict>" > "$agents/uz.pilla.db-backup.plist"
    for label in uz.pilla.auto-sync uz.pilla.db-backup; do
      launchctl bootout "gui/$uid/$label" 2>/dev/null || true
      launchctl bootstrap "gui/$uid" "$agents/$label.plist"
    done
    echo "O'rnatildi. Papkalar:"; grep -v '^#' "$conf"
    ;;
  uninstall)
    for label in uz.pilla.auto-sync uz.pilla.db-backup; do
      launchctl bootout "gui/$uid/$label" 2>/dev/null || true
      rm -f "$agents/$label.plist"
    done
    echo "O'chirildi (GitHub'dagi backup/auto-sync* branch'lari va ~/PILLA-backups saqlanib qoldi)."
    ;;
  status)
    for label in uz.pilla.auto-sync uz.pilla.db-backup; do
      launchctl print "gui/$uid/$label" 2>/dev/null | grep -E '^\s*(state|last exit code|runs) =' | sed "s/^/$label: /" || echo "$label: o'rnatilmagan"
    done
    bash "$app/auto-sync.sh" --status 2>/dev/null || true
    ls -1t "$HOME/PILLA-backups" 2>/dev/null | head -3 | sed 's/^/db-backup: /'
    ;;
  *) sed -n '2,12p' "$0"; exit 2 ;;
esac
