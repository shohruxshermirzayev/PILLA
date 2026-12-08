# PILLA zaxira konteyneri: pg_dump (PostgreSQL 17), age (shifrlash), rclone (serverdan tashqariga yuklash), curl (signal).
# Serverda har kecha ishga tushiriladi (docs/deploy/BACKUP.md): `docker compose run --rm backup`.
# Tasvirda hech qanday kalit yo'q: shifrlashning OCHIQ kaliti va saqlash joyi muhit o'zgaruvchilaridan keladi.
FROM alpine:3.22

RUN apk add --no-cache bash coreutils findutils tar gzip curl tzdata postgresql17-client age rclone \
  && adduser -D -u 10001 backup

COPY tools/backup/server-backup.sh tools/backup/retention.sh tools/backup/restore-archive.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/server-backup.sh /usr/local/bin/retention.sh /usr/local/bin/restore-archive.sh
# /work/out — compose'dagi `backup-work` nomli volume ulanadigan joy. Papka tasvirda `backup` egaligida bo'lishi shart:
# Docker yangi, bo'sh volume'ga shu egalikni ko'chiradi. Aks holda volume root:root bo'lib, zaxira birinchi
# ishga tushishdayoq «Permission denied» bilan to'xtaydi (PRE-PRODUCTION-AUDIT-2026-12-08.md, C1).
RUN mkdir -p /work/out && chown -R backup:backup /work

USER backup
WORKDIR /work
ENTRYPOINT ["/usr/local/bin/server-backup.sh"]
