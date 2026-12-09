#!/usr/bin/env bash
# PILLA — nosog' konteynerlarni qayta ishga tushirish (docs/deploy/RESILIENCE.md). systemd taymeri bilan har daqiqada.
#
# Docker'ning `restart: unless-stopped` siyosati faqat TO'XTAGAN (chiqib ketgan) konteynerni qayta ishga tushiradi.
# Ishlab turgan, lekin osilib qolgan (healthcheck «unhealthy») konteyner o'z holicha qoladi. Bu skript shuni to'ldiradi:
#   * holatsiz xizmatlar (web, ai, gateway, auth, rest, storage, caddy, clamav) — qayta ishga tushiriladi;
#   * baza (db) va boshqalar — qayta ishga tushirilMAYDI (avariyadan tiklanish paytida qayta ishga tushirish uni
#     yomonlashtiradi), faqat signal: odam qaraydi (docs/deploy/DISASTER-RECOVERY.md);
#   * baza sog' bo'lmasa — HECH NARSA qayta ishga tushirilmaydi: web (`/api/health`) va rest (`postgrest --ready`)
#     healthcheck'i bazaga bog'liq, ular oqibat; ularni har daqiqada qayta ishga tushirish foyda bermaydi.
# Har bir amal jurnalga bir qator JSON; PILLA_ALERT_URL berilsa — healthchecks.io'ga `/fail` (faqat xizmat nomlari).
#
# Muhit:
#   PILLA_ALERT_URL      healthchecks.io «check» URL'i (ixtiyoriy; log-alert bilan bir xil)
#   PILLA_PROJECT        compose loyiha nomi (standart: pilla — infra/production/compose.yml `name:`)
#   PILLA_RESTARTABLE    qayta ishga tushiriladigan xizmatlar (standart: "web ai gateway auth rest storage caddy clamav")
set -euo pipefail

project="${PILLA_PROJECT:-pilla}"
read -r -a restartable <<<"${PILLA_RESTARTABLE:-web ai gateway auth rest storage caddy clamav}"

unhealthy="$(docker ps --filter "label=com.docker.compose.project=${project}" --filter health=unhealthy \
  --format '{{.Label "com.docker.compose.service"}} {{.ID}}' || true)"
[[ -n "$unhealthy" ]] || exit 0
db_healthy="$(docker ps --filter "label=com.docker.compose.project=${project}" \
  --filter "label=com.docker.compose.service=db" --filter health=healthy -q || true)"
note=""
if [[ -z "$db_healthy" ]]; then
  note=" db=not_healthy"
  printf '{"level":"error","event":"watchdog.db_not_healthy"}\n'
fi

restarted=(); skipped=()
while read -r service id; do
  [[ -n "${service:-}" && -n "${id:-}" ]] || continue
  if [[ -n "$db_healthy" && " ${restartable[*]} " == *" ${service} "* ]]; then
    docker restart "$id" >/dev/null
    restarted+=("$service")
    printf '{"level":"warn","event":"watchdog.restart","service":"%s"}\n' "$service"
  else
    skipped+=("$service")
    printf '{"level":"error","event":"watchdog.unhealthy_manual","service":"%s"}\n' "$service"
  fi
done <<<"$unhealthy"

if (( ${#restarted[@]} + ${#skipped[@]} == 0 )); then
  exit 0
fi
summary="restarted=$(IFS=,; echo "${restarted[*]:-none}") skipped=$(IFS=,; echo "${skipped[*]:-none}")${note}"
if [[ -n "${PILLA_ALERT_URL:-}" ]]; then
  curl -fsS -m 10 --retry 3 --data-raw "$summary" "${PILLA_ALERT_URL}/fail" >/dev/null || true
fi
echo "WATCHDOG: $summary"
