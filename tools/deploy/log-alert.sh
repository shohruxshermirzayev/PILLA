#!/usr/bin/env bash
# PILLA — xatolar signali (docs/deploy/MONITORING.md). Har 5 daqiqada systemd taymeri bilan ishga tushadi.
#
# Oxirgi oynadagi (standart 5 daqiqa) web va ai jurnallaridan xato yozuvlarini sanaydi:
#   * `request_error` — serverdagi kutilmagan xato (src/instrumentation.ts);
#   * `"level":"error"` — boshqa xato yozuvlari (pochta, AI provayder, chegara hisoblagichi va h.k.).
# Son chegaradan oshsa — signal xizmatiga `/fail` (healthchecks.io bepul tarifi email/Telegram yuboradi), aks holda OK.
# Signalga faqat sonlar va eng ko'p uchragan kodlar ketadi — jurnal matni, foydalanuvchi ma'lumoti yoki IP emas.
#
# Muhit:
#   PILLA_ALERT_URL           healthchecks.io «check» URL'i (majburiy)
#   PILLA_ALERT_WINDOW        oyna (standart 5m)
#   PILLA_ALERT_THRESHOLD     shu songacha xato — normal (standart 5)
#   PILLA_COMPOSE             compose buyrug'i (standart: docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production)
#   PILLA_LOG_SOURCE          sinov uchun: compose o'rniga shu fayldan o'qish
set -euo pipefail

url="${PILLA_ALERT_URL:?PILLA_ALERT_URL berilmagan}"
window="${PILLA_ALERT_WINDOW:-5m}"
threshold="${PILLA_ALERT_THRESHOLD:-5}"

if [[ -n "${PILLA_LOG_SOURCE:-}" ]]; then
  logs="$(cat "$PILLA_LOG_SOURCE")"
else
  read -r -a compose <<<"${PILLA_COMPOSE:-docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production}"
  logs="$("${compose[@]}" logs --no-color --no-log-prefix --since "$window" web ai 2>/dev/null || true)"
fi

request_errors="$(grep -c 'request_error' <<<"$logs" || true)"
errors="$(grep -c '"level": *"error"' <<<"$logs" || true)"
# Eng ko'p uchragan 3 ta kod (masalan `request_error`, `auth.email_recovery.mail_failed`): faqat nom, qiymatsiz.
top="$(grep '"level": *"error"' <<<"$logs" | grep -oE '\[pilla-(web|ai)\] [a-z_.]+' | sort | uniq -c | sort -rn | head -3 | awk '{print $3"="$1}' | paste -sd, - || true)"
summary="window=${window} errors=${errors} request_errors=${request_errors} top=${top:-none}"

if (( errors > threshold )); then
  curl -fsS -m 10 --retry 3 --data-raw "$summary" "${url}/fail" >/dev/null || true
  echo "SIGNAL: $summary"
  exit 1
fi
curl -fsS -m 10 --retry 3 --data-raw "$summary" "$url" >/dev/null || true
echo "OK: $summary"
