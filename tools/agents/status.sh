#!/bin/bash
# Koordinator monitoringi (reja 10.5): agentlar, navbatlar, xotira, develop va worktree'lar holati.
set -u
wt_root=/Users/macbook/Dev/PILLA-wt
cd "$(git rev-parse --show-toplevel)" || exit 2
now=$(date +%s)
for agent in db web ai; do
  wt=$wt_root/$agent
  if [ ! -d "$wt" ]; then echo "== $agent: worktree yo'q"; continue; fi
  echo "== $agent ($(git -C "$wt" branch --show-current)): $(git -C "$wt" log -1 --format='%h %cr — %s')"
  echo "   develop'ga nisbatan: $(git rev-list --left-right --count "develop...agent/$agent" | awk '{print "orqada "$1", oldinda "$2}')"
  echo "   commit qilinmagan: $(git -C "$wt" status --porcelain | wc -l | tr -d ' ') ta fayl"
  status_file=$wt_root/_status/$agent.md
  if [ -f "$status_file" ]; then
    age=$(( (now - $(stat -f %m "$status_file")) / 60 ))
    grep -E '^(task|ready_for_review|blockers):' "$status_file" | sed 's/^/   /'
    [ "$age" -gt 60 ] && echo "   OGOHLANTIRISH: holat fayli $age daqiqadan beri yangilanmagan" || echo "   holat fayli: $age daqiqa oldin"
  else
    echo "   holat fayli hali yo'q"
  fi
done
echo "== navbatlar:"; for l in heavy supabase; do
  if [ -d "$wt_root/_locks/$l" ]; then
    m=$(( (now - $(stat -f %m "$wt_root/_locks/$l")) / 60 ))
    echo "   $l: band ($m daqiqa) — $(cat "$wt_root/_locks/$l/owner" 2> /dev/null)"; [ "$m" -gt 45 ] && echo "   OGOHLANTIRISH: $l navbati 45 daqiqadan uzoq band"
  else echo "   $l: bo'sh"; fi
done
echo "== xotira: $("$wt_root/_config/bin/pilla-sysmon" 2> /dev/null || tail -1 "$wt_root/_status/system.log")"
echo "== develop reflog (faqat koordinator merge'lari bo'lishi kerak):"; git reflog -5 --format='   %h %gs' develop
echo "== worktree'lar:"; git worktree list | sed 's/^/   /'
echo "== oxirgi hodisalar:"; tail -5 "$wt_root/_status/events.log" 2> /dev/null | sed 's/^/   /'
