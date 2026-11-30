#!/bin/bash
# Agent branchi faqat o'z hududidagi fayllarni o'zgartirganini tekshiradi (reja 9-bo'lim, 3-qadam).
# Ishlatish: tools/agents/check-boundaries.sh [db|web|ai ...]   (standart: hammasi)
# Chiqish kodi 0 — chegara buzilmagan; 1 — buzilgan (branch birlashtirilmaydi).
set -u
cd "$(git rev-parse --show-toplevel)" || exit 2
manifest=tools/agents/ownership.txt
agents=("$@"); [ ${#agents[@]} -gt 0 ] || agents=(db web ai)
failed=0
for agent in "${agents[@]}"; do
  branch="agent/$agent"
  if ! git show-ref --verify -q "refs/heads/$branch"; then echo "$agent: branch yo'q ($branch)"; continue; fi
  pattern=$(awk -v a="$agent" -F'\t' '$1 == a { print $2 }' "$manifest")
  [ -n "$pattern" ] || { echo "$agent: ownership.txt da qoida yo'q"; failed=1; continue; }
  outside=$(git diff --name-only "develop...$branch" | grep -vE "$pattern" || true)
  if [ -n "$outside" ]; then
    echo "XATO  $agent: hududdan tashqari fayllar:"; echo "$outside" | sed 's/^/        /'; failed=1
  else
    echo "OK    $agent: $(git diff --name-only "develop...$branch" | wc -l | tr -d ' ') ta fayl, hammasi o'z hududida"
  fi
  if [ "$agent" = db ]; then
    changed=$(git diff --name-status "develop...$branch" -- supabase/migrations | grep -v '^A' || true)
    if [ -n "$changed" ]; then echo "XATO  db: mavjud migratsiya o'zgargan yoki o'chirilgan:"; echo "$changed" | sed 's/^/        /'; failed=1; fi
  elif git diff --name-only "develop...$branch" | grep -q '^supabase/migrations/'; then
    echo "XATO  $agent: migratsiya faqat DB agentiniki"; failed=1
  fi
  if git merge-tree --write-tree --name-only develop "$branch" > /dev/null 2>&1; then
    echo "      $agent: develop bilan konflikt yo'q"
  else
    echo "XATO  $agent: develop bilan konflikt bor"; failed=1
  fi
done
exit $failed
