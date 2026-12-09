# PILLA — avtomatik qayta ishga tushish va xizmat uzilganda tizim xatti-harakati

Bu hujjat ikki savolga javob beradi:

1. Server yoki konteyner to'xtasa, nima o'zi tiklanadi va nimaga odam kerak.
2. Bitta xizmat (baza, Gmail, Gemini, antivirus, Internet) ishlamay qolsa, foydalanuvchi nimani ko'radi.

Joylash: [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md). Signal va jurnallar: [MONITORING.md](MONITORING.md).
Falokatdan tiklash: [DISASTER-RECOVERY.md](DISASTER-RECOVERY.md).

## 1. Avtomatik qayta ishga tushish

| Holat | Kim tiklaydi | Qayerda |
|---|---|---|
| Konteyner jarayoni yiqildi (chiqib ketdi) | Docker: `restart: unless-stopped` (barcha xizmatlar) | `infra/production/compose.yml`, `x-restart` |
| Server qayta yuklandi | `docker.service` yoqilgan bo'lsa, konteynerlar o'zi ko'tariladi. `systemctl is-enabled docker` → `enabled` bo'lishi shart | Server sozlamasi |
| Konteyner ishlayapti, lekin osilib qoldi (healthcheck `unhealthy`) | `pilla-watchdog.timer` (har daqiqada): web, ai, gateway, auth, rest, storage, caddy, clamav qayta ishga tushiriladi — **faqat baza sog' bo'lsa** | `tools/deploy/restart-unhealthy.sh` |
| Baza ishlamayapti, shu sabab web va rest ham `unhealthy` | Hech narsa qayta ishga tushirilmaydi: web (`/api/health`) va rest (`postgrest --ready`) tekshiruvi bazaga bog'liq, ular oqibat. Jurnal `watchdog.db_not_healthy` va signal | `restart-unhealthy.sh` |
| Baza (`db`) `unhealthy` | **Avtomatik emas.** Watchdog uni qayta ishga tushirmaydi: avariyadan tiklanish (WAL replay) paytida qayta ishga tushirish uni yomonlashtiradi. Faqat jurnal (`watchdog.unhealthy_manual`) va signal | [DISASTER-RECOVERY.md](DISASTER-RECOVERY.md) §9 |
| Rejali ishlar o'tkazib yuborildi (server o'chiq edi) | systemd `Persistent=true`: zaxira (03:15) va chek fayllarini tozalash (04:30) server yoqilgach bajariladi | `infra/backup/pilla-backup.timer`, `infra/production/pilla-receipts-purge.timer`* |
| Xizmatlar ketma-ketligi | `depends_on: condition: service_healthy`: auth/rest/storage bazadan keyin, gateway ulardan keyin, web gateway'dan keyin, caddy web'dan keyin ko'tariladi | `compose.yml` |

\* Chek fayllarini tozalash taymeri `feat/pilla-payment-system` shoxchasida.

Healthcheck'lar: db (`pg_isready`), auth, rest, storage, gateway (compose'da); web va ai (Dockerfile `HEALTHCHECK`,
30 s oraliq, 3 urinish); clamav (`clamdcheck.sh`). Caddy'da healthcheck yo'q: u faqat jarayon yiqilganda (Docker siyosati
bilan) qayta ishga tushadi.

### Watchdog'ni o'rnatish (server tayyor bo'lgach)

```bash
sudo cp infra/production/pilla-watchdog.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now pilla-watchdog.timer
systemctl list-timers 'pilla-*'          # pilla-watchdog, pilla-log-alert, pilla-backup, pilla-receipts-purge
journalctl -u pilla-watchdog --since today
```

`PILLA_ALERT_URL` berilgan bo'lsa (`log-alert` bilan bir xil healthchecks.io «check»), qayta ishga tushirishda `/fail`
signali yuboriladi. Signalga faqat xizmat nomlari tushadi: `restarted=web skipped=db`.

**Sinov.**

* `tools/deploy/restart-unhealthy.test.sh` (CI'da): soxta `docker` bilan 4 holat.
* 2026-12-08, lokal Docker: alohida `pilla-wdtest` loyihasida ataylab nosog' konteynerlar.
  * Baza sog', web nosog': `web` qayta ishga tushdi.
  * Baza ham nosog': hech narsa qayta ishga tushmadi, `restarted=none skipped=web,db db=not_healthy`.

**Server'da hali sinalmagan.**

## 2. Xizmat uzilganda foydalanuvchi nimani ko'radi

| Uzilgan xizmat | Foydalanuvchi ko'radi | Ma'lumot yo'qoladimi | Tekshirilgan |
|---|---|---|---|
| **Baza** (to'xtagan yoki javob bermaydi) | Sahifa osilmaydi: Supabase so'roviga 10 s chegara, keyin 5 s davomida so'rovlar darhol rad etiladi. Bo'lim xato sahifasini ko'rsatadi («Sahifani ochib bo'lmadi», «Qayta urinish»). Baza qaytgach, sahifa yangilansa ishlaydi | Yo'q: yozilmagan forma yuborilmaydi, foydalanuvchi qayta yuboradi | `tests/browser/db-outage.spec.ts` (lokal, `docker pause`): birinchi sahifa 10,1 s, keyingilari ~0,1 s |
| **Gmail SMTP** | Ro'yxatdan o'tishda email kodi yuborilmaydi: «Xizmat vaqtincha ishlamayapti». **Yangi ro'yxatdan o'tish to'xtaydi.** Email orqali parol tiklash ham ishlamaydi. Admin email'siz hisob ochishi yoki tiklash kodini berishi mumkin | Yo'q | Unit testlar (`signup-email`, `email-recovery`); jurnalda `signup.mail_failed` |
| **AI xizmati yoki Gemini** (kvota tugagan) | AI mentor: «AI mentor hozir javob bera olmadi». Karta to'lovi cheki AI tekshiruvisiz Administratorga «AI tekshiruvi ishlamadi — chekni qo'lda tekshiring» belgisi bilan boradi. To'lov jarayoni to'xtamaydi | Yo'q | Brauzer testi `card-payments.spec.ts` (AI'siz rejim; `feat/pilla-payment-system` shoxchasida) |
| **Antivirus** (yoqilgan, lekin javob bermaydi) | Fayl yuklash rad etiladi: tekshirilmagan fayl jim o'tmaydi. Watchdog clamav'ni qayta ishga tushiradi | Yo'q, fayl saqlanmaydi | `upload-security.test.ts`, lokal sinov ([UPLOAD-SECURITY.md](UPLOAD-SECURITY.md)) |
| **Storage** | Fayl yuklash/yuklab olish xato beradi. Matnli bo'limlar ishlaydi | Yo'q | Kod yo'li; alohida uzilish sinovi yo'q |
| **Serverning Internet'i** | Sayt ham ochilmaydi (bitta server). Ichki ishlar davom etadi. Gmail, Gemini, tashqi zaxira va antivirus imzolari to'xtaydi | Mahalliy zaxira qoladi, tashqi nusxa keyingi kun | — |
| **HTTPS sertifikati** | Caddy Let's Encrypt sertifikatini muddati tugashidan ancha oldin avtomatik yangilaydi. Internet uzoq vaqt bo'lmasa yangilay olmaydi | — | Server va domen bo'lgach tekshiriladi ([DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §4) |

## 3. Cheklovlar (ochiq qolgan)

* **Bitta server.** Server yoki uning diski ishdan chiqsa, sayt ishlamaydi, to tiklanguncha
  ([DISASTER-RECOVERY.md](DISASTER-RECOVERY.md)). Zaxira serveri yoki klaster rejada yo'q: bu egasining qarori
  (narx).
* **Watchdog `docker` daemon'ining o'ziga yordam bermaydi.** Daemon osilsa, uni systemd qayta ishga tushiradi (`docker.service`
  `Restart=always`, Ubuntu paketi standarti). Bu serverda tekshiriladi.
* **Tashqi uptime kuzatuvi** (sayt butunlay ochilmasa signal) alohida xizmat: [MONITORING.md](MONITORING.md) §2.
