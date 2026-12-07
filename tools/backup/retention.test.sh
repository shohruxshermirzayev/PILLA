#!/usr/bin/env bash
# retention.sh sinovi (GNU date kerak: zaxira konteynerida yoki Linux CI'da).
#   tools/backup/retention.test.sh  →  "retention: OK"
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
check() {
  local label=$1 expected=$2 actual=$3
  if [[ "$expected" != "$actual" ]]; then
    echo "retention: XATO — $label"; echo "kutilgan:"; echo "$expected"; echo "olingan:"; echo "$actual"; exit 1
  fi
}

# 1) 40 kun, har kuni bitta: 7 kunlik + 4 haftalik + oylik saqlanadi; boshqa fayl hech qachon o'chirilmaydi.
names=$(for i in $(seq 0 39); do date -u -d "2026-12-07 - $i day" +pilla-%Y%m%dT020000Z.tar.age; done; echo "notes.txt"; echo "pilla-bad.tar.age")
deleted=$(echo "$names" | "$here/retention.sh" | sort)
kept=$(comm -23 <(echo "$names" | grep -E '^pilla-[0-9]{8}T' | sort) <(echo "$deleted"))
# Kunlik: 12-01..12-07. Haftalik (oxirgi 4 ISO hafta, har biridan eng yangisi): W50 → 12-07 (dushanba), W49 → 12-06,
# W48 → 11-29, W47 → 11-22.
# Oylik: 2026-12 → 12-07, 2026-11 → 11-30, 2026-10 → 10-31 (40 kun 10-29 gacha).
expected_kept=$(printf '%s\n' 20261201 20261202 20261203 20261204 20261205 20261206 20261207 20261129 20261122 20261130 20261031 \
  | sort -u | sed 's/.*/pilla-&T020000Z.tar.age/' | sort)
check "40 kun" "$expected_kept" "$kept"
if echo "$deleted" | grep -qE 'notes.txt|pilla-bad'; then echo "retention: XATO — qolipga mos kelmagan fayl o'chirildi"; exit 1; fi

# 2) Bir kunda bir nechta nusxa: kunning eng so'nggisi qoladi.
same=$(printf '%s\n' pilla-20261207T010000Z.tar.age pilla-20261207T230000Z.tar.age | "$here/retention.sh")
check "bir kunda ikki nusxa" "pilla-20261207T010000Z.tar.age" "$same"

# 3) Kam nusxa: hech narsa o'chirilmaydi.
few=$(printf '%s\n' pilla-20261205T020000Z.tar.age pilla-20261206T020000Z.tar.age | "$here/retention.sh")
check "kam nusxa" "" "$few"
echo "retention: OK"
