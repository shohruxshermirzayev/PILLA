# Falokatdan tiklash: zaxira olish, saqlash, to'liq tiklash va tekshirish

* **Kim uchun:** server administratori va loyiha egasi. Tiklash odatda shoshilinch vaziyatda qilinadi — shu sababli
  har qadam buyruq bilan yozilgan.
* **Bog'liq hujjatlar:** zaxirani sozlash — [BACKUP.md](BACKUP.md); serverni noldan o'rnatish —
  [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md); xodimlar TOTP — [ADMIN-MFA.md](ADMIN-MFA.md).
* **Sinalgan:** 2026-12-08, lokal Docker (colima) da `infra/production/compose.yml` bilan: yangi to'plamdan `backup`
  xizmati bilan zaxira olindi, manba to'plam volume'lari bilan o'chirildi va ikkinchi, butunlay bo'sh to'plamga shu
  hujjatdagi buyruqlar bilan tiklandi (natija — 8-bo'lim oxirida). Haqiqiy serverda va haqiqiy tashqi saqlash joyida
  (S3/SFTP) hali sinalmagan.

Barcha buyruqlar serverda, `/opt/pilla` papkasida bajariladi:

```bash
cd /opt/pilla
alias dc='docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production'
```

Compose loyiha nomi `pilla` (compose.yml'dagi `name:`), shuning uchun volume'lar `pilla_db-data`,
`pilla_storage-data` va hokazo deb nomlanadi.

## 1. Nima zaxiralanadi va nima zaxiralanMAYDI

| Zaxirada bor (har kecha, shifrlangan arxiv) | Zaxirada YO'Q — alohida saqlang |
|---|---|
| `db.dump` — PostgreSQL: `public`, `private`, `auth`, `storage`, `supabase_migrations`, `extensions` sxemalari, ob'ekt egalari bilan | `/opt/pilla/.env.production` — barcha sirlar (baza paroli, JWT, kalitlar, Gmail App Password, Gemini kaliti, rclone kaliti) |
| `rows.tsv` — har jadvaldagi qatorlar soni (tekshiruv uchun) | age **yopiq** kaliti (`pilla-backup-identity.txt`) — serverda saqlanmaydi |
| `storage.tar` — yuklangan fayllar (portfolio, chat, video, amaliyot hujjatlari) | Caddy sertifikatlari (qayta olinadi), Docker tasvirlari (qayta yig'iladi), AI kvota hisobi (`ai-data`) |
| `SHA256SUMS` | Server jurnallari |

**Egasi uchun majburiy:** `.env.production` nusxasi va age yopiq kaliti **ikki joyda**, serverdan tashqarida (masalan,
parollar menejeri va seyfdagi shifrlangan USB). Yopiq kalit yo'qolsa, **barcha zaxiralar o'qib bo'lmaydigan** bo'ladi.

## 2. Zaxira olish

* **Avtomatik:** systemd taymeri har kecha 03:15 (Toshkent) — `infra/backup/pilla-backup.{service,timer}`, o'rnatish
  [BACKUP.md](BACKUP.md) «O'rnatish» bo'limida. Natija: tashqi joyda `pilla-YYYYMMDDTHHMMSSZ.tar.age`.
* **Qo'lda** (migratsiya yoki relizdan oldin majburiy):

  ```bash
  dc --profile ops run --rm backup
  # Oxirgi qator: [backup] PILLA zaxira OK: pilla-….tar.age, <hajm> bayt, <N> jadval / <M> qator, storage <K> fayl
  ```

* **Signal:** `PILLA_BACKUP_HEALTHCHECK_URL` — zaxira kelmasa yoki `/fail` kelsa xabar keladi. Signal kelsa, shu kunning
  o'zida jurnalni tekshiring: `journalctl -u pilla-backup --since today`.
* **RPO:** kunlik zaxira — eng yomon holatda **24 soatlik** ma'lumot yo'qoladi. Muhim amaldan (semestr boshi, imtihon)
  oldin qo'lda zaxira oling.

## 3. Saqlash

* Tashqi joy: `PILLA_BACKUP_REMOTE` (rclone). Saqlash siyosati: 7 kunlik, 4 haftalik, 12 oylik (`retention.sh`).
* Arxiv age bilan shifrlangan: serverda faqat ochiq kalit bor. Tashqi joy kaliti buzilsa ham arxivni o'qib bo'lmaydi.
* Provayder versiyalash yoki object lock bersa, yoqing (server buzilganda eski nusxalar o'chirilmasin).
* Oyiga bir marta tiklash sinovi (drill) — [BACKUP.md](BACKUP.md) «Tiklash sinovi». Natijani sanasi bilan yozing.

## 4. Qaysi holatda qaysi yo'l

| Holat | Yo'l |
|---|---|
| Konteyner yoki jarayon to'xtadi | Avtomatik: `restart: unless-stopped`. Tekshirish: `dc ps`, `dc logs --tail 100 <xizmat>` |
| Server qayta yuklandi | Docker xizmatlarni o'zi ko'taradi. 2–3 daqiqadan keyin `curl -fsS https://<domen>/api/health` |
| Bitta yozuv yoki jadval xato o'chirildi | Ishlayotgan bazaga **tegmang**. Vaqtinchalik bazaga tiklang (`restore-drill.sh`, 6-bo'limdagi ochish), kerakli qatorlarni u yerdan o'qing va egasi ruxsati bilan qo'lda qaytaring |
| Yangi reliz buzildi, sxema o'zgarmagan | Eski tasvir yorlig'i: `PILLA_VERSION=<eski> dc up -d web ai` (2–3 s, sinalgan) |
| Yangi reliz buzildi, migratsiya qo'llangan | Migratsiyalar faqat oldinga. Relizdan oldingi zaxiradan to'liq tiklash (5–7) va eski versiya |
| Baza buzildi, disk yo'qoldi, server ishlamaydi | To'liq tiklash: 5–7-bo'limlar, yangi yoki tozalangan serverda |
| Server buzib kirildi | To'liq tiklash **yangi** serverda + 9-bo'lim (barcha sirlarni almashtirish) |

## 5. To'liq tiklash: tayyorgarlik

1. **Server.** [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) 1–3-bo'limlari: Docker, firewall, `/opt/pilla` ga repo.
   Zaxira olingan versiyani yoki undan yangisini oling (eski kodni yangi sxemali bazaga qo'ymang):

   ```bash
   cd /opt/pilla && git fetch --tags && git checkout <reliz yorlig'i yoki commit>
   ```

2. **Sirlar.** Egasining nusxasidan `/opt/pilla/.env.production` ni tiklang: `chmod 600`. Nusxa yo'qolgan bo'lsa:
   `node tools/deploy/generate-secrets.mjs /opt/pilla/.env.production` va qolgan qatorlarni qayta kiriting
   (env.production.example). Bunda barcha seanslar bekor bo'ladi — foydalanuvchilar qayta kiradi; parollar saqlanadi
   (ular bazada xesh ko'rinishida).
3. **Tasvirlar:** `dc build && dc --profile ops build backup`.
4. **Faqat baza:** `dc up -d --wait db`. **Boshqa xizmatlarni hali ishga tushirmang** (Auth va Storage bo'sh bazaga o'z
   jadvallarini yaratib qo'yadi).
5. **Vaqtinchalik papka:** `install -d -m 700 /root/dr`.

## 6. To'liq tiklash: arxivni olish va ochish

```bash
# Ro'yxat va kerakli arxivni ko'chirish (rclone sozlamasi .env.production dagi RCLONE_CONFIG_OFFSITE_* dan)
dc --profile ops run --rm --no-deps -u 0 --entrypoint rclone backup lsf offsite:pilla-backups | sort | tail -5
dc --profile ops run --rm --no-deps -u 0 -v /root/dr:/dr --entrypoint rclone backup \
  copy offsite:pilla-backups/pilla-YYYYMMDDTHHMMSSZ.tar.age /dr/

# Egasi yopiq kalitni vaqtincha beradi (scp yoki USB): /root/dr/identity.txt, chmod 600
dc --profile ops run --rm --no-deps -u 0 -v /root/dr:/dr --entrypoint restore-archive.sh backup \
  /dr/pilla-YYYYMMDDTHHMMSSZ.tar.age /dr/identity.txt /dr/out
# Kutilgan natija: db.dump: OK, rows.tsv: OK, storage.tar: OK
B=/root/dr/out/pilla-YYYYMMDDTHHMMSSZ
```

`offsite:pilla-backups` — `PILLA_BACKUP_REMOTE` qiymati. SHA256 xatosi bo'lsa, oldingi kunning arxivini oling.

## 7. To'liq tiklash: baza, fayllar, ishga tushirish

```bash
# 7.1 Baza. MUHIM: --no-owner ISHLATMANG — Auth va Storage jadvallari o'z rollariga (supabase_auth_admin,
#     supabase_storage_admin) tegishli bo'lishi kerak, aks holda Auth ishga tushmaydi (sinovda ko'rilgan).
dc exec -T db pg_restore -U supabase_admin -d postgres --clean --if-exists < "$B/db.dump" 2> /root/dr/restore.log
grep 'error:' /root/dr/restore.log | grep -v 'extensions\|set_graphql_placeholder\|pgrst_d\|grant_pg_' || echo "faqat kutilgan xatolar"
```

Yangi Supabase tasviri `extensions` sxemasini o'zi yaratadi, shuning uchun **14 ta** `extensions` xatosi
(«already exists», «cannot drop … because other objects depend on it») kutilgan va zararsiz. Boshqa xato chiqsa —
to'xtang va 7.2 ni bajarmang.

```bash
# 7.2 Qatorlar soni zaxira paytidagi son bilan mosmi (har jadval)
bad=0; while IFS=$'\t' read -r t n; do
  c=$(dc exec -T db psql -U postgres -tAc "select count(*) from $t")
  [ "$c" = "$n" ] || { echo "FARQ $t: zaxira=$n tiklangan=$c"; bad=$((bad+1)); }
done < "$B/rows.tsv"; echo "jadvallar: $(wc -l < "$B/rows.tsv"), farq: $bad"
# Kutilgan: farq: 0

# 7.3 Fayllar: Storage volume'ini yaratish (konteynerni ishga tushirmasdan) va arxivni ochish
dc create storage
docker run --rm -u 0 -v pilla_storage-data:/restore -v "$B":/b:ro --entrypoint tar \
  pilla-backup:${PILLA_VERSION:-local} -xf /b/storage.tar -C /restore
echo "arxivda: $(tar -tf "$B/storage.tar" | grep -vc '/$') fayl; bazada: $(dc exec -T db psql -U postgres -tAc 'select count(*) from storage.objects') yozuv"

# 7.4 Hamma xizmatlar
dc up -d --wait
curl -fsS https://<domen>/api/health          # {"status":"ok", … "database":"up"}
dc logs web | grep deploy_check               # [error] bo'lmasligi kerak
```

## 8. Tiklashdan keyin tekshirish

1. `/api/health` → 200, `dc ps` — hamma xizmat `healthy`.
2. Admin brauzerda kiradi (eski paroli bilan), `/uz/admin/overview` dagi jami foydalanuvchilar soni zaxiradan oldingi
   qiymatga mos (zaxira vaqtigacha).
3. Bitta talaba fayli (portfolio yoki chat) ochiladi va yuklab olinadi.
4. **Darhol yangi zaxira:** `dc --profile ops run --rm backup` — `PILLA zaxira OK`.
5. Taymerlar: `systemctl status pilla-backup.timer pilla-log-alert.timer pilla-receipts-purge.timer`.
6. Vaqtinchalik fayllarni o'chiring: `shred -u /root/dr/identity.txt && rm -rf /root/dr`.
7. Yozib qo'ying: qaysi arxiv, qancha ma'lumot yo'qoldi (zaxira vaqtidan nosozlikkacha), tiklash qancha davom etdi.

**2026-12-08 lokal sinov natijasi** (C1 tuzatilgan `backup` tasviri, toza `--no-cache` yig'ilgan; shu hujjat
buyruqlari; 19/19 tekshiruv o'tdi):

* Manba: 57 migratsiya, Admin + Admin nomidan 4 hisob, 10 bucket'ga 20 fayl. `backup` xizmati **yangi** `backup-work`
  volume bilan, qo'lda huquq bermasdan: `PILLA zaxira OK … 90 jadval / 85 qator, storage 20 fayl`; volume egasi
  `backup:backup`. Ikkinchi zaxira ham OK.
* Manba to'plam volume'lari bilan o'chirildi — faqat tashqi nusxa qoldi.
* Tiklash: SHA256SUMS 3/3 OK; `pg_restore` — faqat 14 ta kutilgan `extensions` xatosi; `rows.tsv` 90 jadval, farq 0.
* Yaxlitlik: 95 jadval (`public` va `private` dagi 90 ta, `auth.users`, `auth.identities`, `storage.objects`,
  `storage.buckets`, `supabase_migrations.schema_migrations`) — qatorlar soni va mazmunining md5 yig'indisi zaxiradan
  oldingi holat bilan bir xil; xizmatlar ishga tushgandan keyin ham `public`/`private` o'zgarmadi.
* Fayllar: volume'dagi 20 fayl SHA256 bo'yicha bir xil; 20 faylning hammasi Storage API orqali yuklab olindi va
  yuklangan asl nusxa bilan SHA256 mos.
* `db` ko'tarishdan `dc up -d --wait` gacha 36 s; `/api/health` 200 (Caddy orqali), `deploy_check` xatosiz; Admin eski
  paroli bilan brauzerda kirdi va 4 hisobni ro'yxatda ko'rdi; tiklangan to'plamda yangi zaxira OK.

Batafsil — PRE-PRODUCTION-AUDIT-2026-12-08.md, 11-bo'lim.

## 9. Favqulodda vaziyatlar

| Vaziyat | Darhol | Keyin |
|---|---|---|
| Zaxira signali kelmadi / `/fail` | `journalctl -u pilla-backup -n 100`; disk (`df -h`), tashqi joy kaliti | Qo'lda `dc --profile ops run --rm backup`; ketma-ket 2 kun bo'lmasa — egasiga xabar |
| Disk to'ldi | `docker system df`; eski tasvirlar `docker image prune`; jurnallar | Disk hajmini oshirish; Storage o'sishini kuzatish |
| Server buzib kirilgan bo'lishi mumkin | Serverni tarmoqdan uzing, **o'chirmang** (dalil). Yangi serverda to'liq tiklash | Barcha sirlarni almashtiring: `generate-secrets.mjs` (yangi baza paroli, JWT, kalitlar), Gmail App Password (Google hisobida bekor qilish), Gemini kaliti, rclone kaliti, age kalit juftligi; Admin parollari va TOTP qayta sozlanadi; foydalanuvchilarga xabar (yurist bilan) |
| age yopiq kaliti yo'qoldi | Ikkinchi nusxani toping | Topilmasa: yangi kalit juftligi, darhol yangi zaxira; eski zaxiralar endi o'qilmaydi |
| `.env.production` yo'qoldi | 5-bo'lim, 2-band (yangi sirlar) | Gmail App Password va Gemini kalitini qayta yaratish |
| Tashqi saqlash joyi ishlamaydi | Server ishlayveradi; lokal nusxa `backup-work` volume'ida (oxirgi 2 ta) | Boshqa joyga `rclone copy`; `PILLA_BACKUP_REMOTE` ni almashtirish |

## 10. Ma'lum cheklovlar

* Kunlik zaxira: RPO 24 soat. Soatlik RPO uchun WAL arxivi kerak — hozir yo'q.
* Tiklash vaqti (RTO) hajmga bog'liq: lokal sinovda kichik baza (2,9 MB arxiv) bilan baza va xizmatlar 36 s, arxivni
  olish va ochish bilan birga bir necha daqiqa. Real hajm bilan staging'da o'lchash kerak.
* `server-backup.sh` da `pg_dump -Fc --no-owner` yozilgan, lekin custom formatda `--no-owner` e'tiborsiz qoldiriladi
  (PostgreSQL hujjati: arxiv formatlarida bu parametr faqat `pg_restore` da ishlaydi) — egalar dump'da saqlanadi va
  7.1 shunga tayanadi. Shuning uchun 7.1 da `--no-owner` ishlatilmaydi.
* Zaxira ichida o'chirilgan foydalanuvchi ma'lumotlari 12 oygacha qoladi (saqlash siyosati) — huquqiy jihati
  `docs/legal/README.md`.
