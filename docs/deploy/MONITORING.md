# PILLA — kuzatuv: salomatlik, jurnallar, xatolar va signal

Kim uchun: server administratori. Hamma vositalar bepul tarifda ishlaydi. Pullik monitoring xizmati, Sentry yoki
shunga o'xshash tashqi SDK ulanmagan: xatolar o'z jurnalimizda qoladi, tashqariga faqat sonlar chiqadi.

## 1. Salomatlik tekshiruvlari

| Qayerda | Nima tekshiriladi | Natija |
|---|---|---|
| `web` | `GET /api/health`: baza javob beradimi | 200 `ok`, 503 `degraded`. Docker healthcheck har 30 s |
| `ai` | `GET /ai/health` | Docker healthcheck har 30 s (faqat ichki tarmoqda) |
| `db`, `auth`, `rest`, `storage`, `gateway` | O'z tekshiruvlari (`pg_isready`, `/health`, `postgrest --ready`, `/status`) | `docker compose ps` |

Konteynerlar `restart: unless-stopped` bilan ishlaydi: jarayon yiqilsa Docker uni qayta ishga tushiradi.

**Diqqat:** Docker `unhealthy` konteynerni o'zi qayta ishga tushirmaydi. Buni `pilla-watchdog.timer` bajaradi: baza
sog' bo'lsa holatsiz xizmatlarni qayta ishga tushiradi, bazaga tegmaydi va signal beradi
([RESILIENCE.md](RESILIENCE.md)). Sayt butunlay ochilmasa, bu tashqi uptime signali orqali bilinadi (2-bo'lim).

## 2. Uptime (tashqi) kuzatuv

1. UptimeRobot, Better Stack yoki healthchecks.io'ning bepul tarifida HTTP monitor yarating:
   * manzil: `https://<domen>/api/health`;
   * har 1–5 daqiqada;
   * kutilgan javob: 200 va matnda `"status":"ok"`.
2. Signalni egasi va administratorga email yoki Telegram orqali yuboring.
3. TLS sertifikati muddatini ham kuzating (ko'p monitorlarda alohida belgi). Caddy sertifikatni o'zi yangilaydi. Signal
   yangilash buzilganini bildiradi.

## 3. Jurnallar (tuzilgan, JSON)

* `web` va `ai` konteynerlarda `LOG_FORMAT=json` yoqilgan (Dockerfile). Har yozuv bitta qatorli JSON:
  ```json
  {"ts":"…","level":"error","service":"web","msg":"[pilla-web] auth.email_recovery.mail_failed code=EAUTH"}
  ```
* Caddy kirish jurnali ham JSON. Undan quyidagilar olib tashlanadi:
  * `Cookie`, `Authorization` va `Set-Cookie` sarlavhalari;
  * IP manzilning oxirgi qismi (IPv4 /24, IPv6 /48).

  Parol tiklash tokeni URL'ning `#` qismida bo'ladi, shuning uchun serverga umuman kelmaydi.
* **Nima yozilmaydi** (kod qoidasi):
  * parol, kalit, token;
  * xat matni, AI savoli va javobi;
  * foydalanuvchining shaxsiy ma'lumoti.

  Xatoliklarda faqat qisqa kod yoziladi.
* **Saqlash:** Docker `json-file`, har konteynerga 5 × 20 MB (compose.yml `x-logging`). Undan eskisi o'chadi. Uzoqroq
  saqlash kerak bo'lsa, yig'uvchi (Loki, Vector) alohida qo'shiladi. Uning saqlash muddati maxfiylik siyosatidagi
  muddatdan oshmasligi kerak.

Qidirish:

```bash
dc logs --since 1h web | grep '"level":"error"'
dc logs --since 24h web | grep request_error
dc logs web | grep deploy_check            # ishga tushishdagi sozlama tekshiruvi
```

## 4. Xatolarni kuzatish

* **Serverdagi kutilmagan xato** (sahifa, server amali, API) — `src/instrumentation.ts` dagi `onRequestError`. U bitta
  `request_error` yozuvini yozadi:
  * marshrut shabloni (`/[locale]/admin`, haqiqiy manzil emas);
  * turi;
  * xato nomi;
  * `digest`. Bu foydalanuvchiga xato sahifasida ko'rsatiladigan raqam bilan bir xil. Murojaat kelganda yozuvni shu
    raqam bo'yicha topasiz.

  Xato matni yozilmaydi.
* **Signal** — [`tools/deploy/log-alert.sh`](../../tools/deploy/log-alert.sh), har 5 daqiqada systemd taymeri bilan
  ([`infra/production/pilla-log-alert.{service,timer}`](../../infra/production/)):
  * Oynadagi xato yozuvlari `PILLA_ALERT_THRESHOLD` dan oshsa → healthchecks.io «check»iga `/fail`. Xizmat
    email/Telegram yuboradi.
  * Aks holda OK signali. Signal butunlay kelmay qolsa (server o'chgan bo'lsa), bu ham xabar beradi.
  * Signalga faqat sonlar va eng ko'p uchragan kod nomlari ketadi.
  * Sinov: `bash tools/deploy/log-alert.test.sh`, CI'da ham.
* **Chek fayllarini o'chirish** (`pilla-receipts-purge.timer`, har kuni) — `log-alert` faqat `web`/`ai` jurnalini o'qiydi,
  shuning uchun bu vazifa xatosi signalga kirmaydi. O'chmagan fayl yoki xato bo'lsa xizmat systemd'da «failed» holatida
  qoladi: `systemctl --failed`, `journalctl -u pilla-receipts-purge -n 20` (faqat sonlar va xato kodi). Avtomatik
  ogohlantirish (healthchecks `OnFailure=`) hali ulanmagan.
* **Sentry kabi xizmat** ulanmagan. Ulanadigan bo'lsa:
  * PII yuborishni o'chirish (`sendDefaultPii: false`, so'rov tanasi va cookie'siz);
  * ma'lumot qayerda saqlanishini maxfiylik hujjatiga qo'shish ([../legal/AI-PRIVACY-AND-PERSONAL-DATA.md](../legal/AI-PRIVACY-AND-PERSONAL-DATA.md)).

  Bu — egasining qarori.

## 5. Boshqa signallar

* **Zaxira:** `PILLA_BACKUP_HEALTHCHECK_URL`, alohida «check» ([BACKUP.md](BACKUP.md)).
* **AI kvotasi:** Gemini Free kunlik chegarasi tugasa, foydalanuvchiga aniq xabar chiqadi. Jurnalda AI xizmatining kodi
  yoziladi ([AI-GEMINI-FREE.md](AI-GEMINI-FREE.md)).
* **Disk:** `df -h` va `docker system df`. 80% dan oshsa, eski tasvirlarni tozalang (`docker image prune`). Storage va
  zaxiralar o'sishini oyiga bir marta yozib boring.
* **Sozlama:** web ishga tushganda `deploy_check [warning] STAFF_MFA_NOT_REQUIRED` — xodimlar uchun TOTP hali majburiy
  emas ([ADMIN-MFA.md](ADMIN-MFA.md)).
