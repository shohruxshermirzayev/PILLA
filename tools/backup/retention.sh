#!/usr/bin/env bash
# Saqlash siyosati: stdin dan zaxira nomlari (`pilla-YYYYMMDDTHHMMSSZ.tar.age`, har qatorda bittadan), stdout ga
# O'CHIRILADIGANLARI. Saqlanadi: eng yangi 7 kunning har biridan eng so'nggi nusxa, oxirgi 4 ISO haftaning har biridan
# eng so'nggisi va oxirgi 12 oyning har biridan eng so'nggisi. Nomi qolipga mos kelmagan fayl hech qachon o'chirilmaydi.
#
#   KEEP_DAILY=7 KEEP_WEEKLY=4 KEEP_MONTHLY=12 retention.sh < names.txt
# GNU date kerak (zaxira konteynerida bor).
set -euo pipefail

daily=${KEEP_DAILY:-7}
weekly=${KEEP_WEEKLY:-4}
monthly=${KEEP_MONTHLY:-12}

mapfile -t names < <(grep -E '^pilla-[0-9]{8}T[0-9]{6}Z\.tar\.age$' | sort -r)
declare -A keep=() seen_day=() seen_week=() seen_month=()
days=0 weeks=0 months=0
for name in "${names[@]}"; do
  stamp=${name#pilla-}
  ymd=${stamp:0:8}
  day="$ymd"
  week=$(date -u -d "${ymd:0:4}-${ymd:4:2}-${ymd:6:2}" +%G-W%V)
  month=${ymd:0:6}
  if [[ -z ${seen_day[$day]:-} && $days -lt $daily ]]; then seen_day[$day]=1; days=$((days + 1)); keep[$name]=1; fi
  if [[ -z ${seen_week[$week]:-} && $weeks -lt $weekly ]]; then seen_week[$week]=1; weeks=$((weeks + 1)); keep[$name]=1; fi
  if [[ -z ${seen_month[$month]:-} && $months -lt $monthly ]]; then seen_month[$month]=1; months=$((months + 1)); keep[$name]=1; fi
done
for name in "${names[@]}"; do
  [[ -n ${keep[$name]:-} ]] || echo "$name"
done
