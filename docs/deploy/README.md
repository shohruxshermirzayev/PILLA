# PILLA — serverga joylash: hujjatlar xaritasi va tartib

Kim uchun: serverni o'rnatadigan IT mutaxassis va loyiha egasi. Har bir qadamning batafsil buyrug'i tegishli hujjatda;
bu sahifa faqat tartibni va kim nima berishini ko'rsatadi.

**Holat (2026-12-08):** server, domen va production bazasi hali yo'q. Production'ga joylash va production bazasiga
migratsiya faqat egasining alohida ruxsati bilan. Yakuniy baho: [PRE-PRODUCTION-AUDIT-2026-12-08.md](PRE-PRODUCTION-AUDIT-2026-12-08.md).

## 1. Hujjatlar xaritasi

| Mavzu | Hujjat |
|---|---|
| Server talablari (CPU, RAM, disk, OS) | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §2, 2000 foydalanuvchi hisobi — [CAPACITY-2000.md](CAPACITY-2000.md) |
| Serverni tayyorlash: SSH, firewall, DNS | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §3 |
| Muhit fayli (`.env.production`) va sirlar | [`infra/production/env.production.example`](../../infra/production/env.production.example), `tools/deploy/generate-secrets.mjs` — [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §4 |
| Birinchi ishga tushirish, birinchi Admin, majburiy TOTP | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §4, [ADMIN-MFA.md](ADMIN-MFA.md) |
| Migratsiyalar (ro'yxat → zaxira → ruxsat → qo'llash) | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §4–5, `tools/deploy/migrate.sh` |
| HTTPS va domen (Caddy, Let's Encrypt avtomatik) | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §3–4, [`infra/production/Caddyfile`](../../infra/production/Caddyfile) |
| Zaxira (kunlik, shifrlangan, serverdan tashqarida) | [BACKUP.md](BACKUP.md) |
| Tiklash va falokatdan tiklash | [DISASTER-RECOVERY.md](DISASTER-RECOVERY.md) |
| Salomatlik tekshiruvi, jurnallar, xato signali | [MONITORING.md](MONITORING.md) |
| Avtomatik qayta ishga tushish, xizmat uzilganda xatti-harakat | [RESILIENCE.md](RESILIENCE.md) |
| Yangilash va qaytarish (rollback) | [DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md) §5 |
| Email (Gmail SMTP), AI (Gemini Free) | [EMAIL-GMAIL.md](EMAIL-GMAIL.md), [AI-GEMINI-FREE.md](AI-GEMINI-FREE.md) |
| Fayl yuklash va antivirus | [UPLOAD-SECURITY.md](UPLOAD-SECURITY.md) |
| Karta orqali to'lov va chek fayllarini tozalash (180 kun) | `docs/payments/CARD-RECEIPT-PAYMENTS.md` (`feat/pilla-payment-system` shoxchasida) |
| Xavfsizlik tekshiruvi (CSP, RLS, sirlar) | [SECURITY-REVIEW-2026-12-07.md](SECURITY-REVIEW-2026-12-07.md) |
| Shoxchalarni birlashtirish tartibi | [INTEGRATION-PLAN-2026-12-09.md](INTEGRATION-PLAN-2026-12-09.md) |
| `main` ga jamlash tartibi, branchlar tekshiruvi, serverni yangilash rejasi (2026-12-11) | [RELEASE-AND-SERVER-PLAN-2026-12-11.md](RELEASE-AND-SERVER-PLAN-2026-12-11.md) |

## 2. Birinchi joylash tartibi (qisqa)

1. Server va domen tayyor, DNS server IP'siga yo'naltirilgan.
2. Server tayyorlangan: SSH kalit bilan, faqat 22/80/443 ochiq, Docker yoqilgan
   (`systemctl is-enabled docker` → `enabled`).
3. Repo tasdiqlangan teg yoki commit'da. `.env.production` yaratilgan (0600) va to'ldirilgan. `dc config -q` xatosiz.
4. `dc build` → baza va Supabase xizmatlari → migratsiyalar ro'yxati.
5. Bo'sh bazaga birinchi migratsiya. Mavjud bazada esa avval zaxira, keyin egasining ruxsati.
6. `dc up -d web ai caddy`. Keyin tekshiruvlar:
   * `dc ps` — hammasi `healthy`;
   * `deploy_check` jurnalida `[error]` yo'q;
   * `https://<domen>/api/health` → `ok`.
7. Birinchi Admin yaratiladi. Admin TOTP'ni yoqadi. Keyin `set_staff_mfa_required(true)`.
8. Taymerlar o'rnatiladi va `systemctl list-timers 'pilla-*'` bilan tekshiriladi:
   * `pilla-backup`;
   * `pilla-log-alert`;
   * `pilla-watchdog`;
   * `pilla-receipts-purge` (to'lov shoxchasi bilan).
9. Tashqi uptime monitor ulanadi ([MONITORING.md](MONITORING.md) §2).
10. Birinchi tiklash sinovi: zaxiradan vaqtinchalik bazaga ([BACKUP.md](BACKUP.md) «Tiklash sinovi»).

## 3. Kim nima berishi kerak (kod bilan hal bo'lmaydi)

| Kerak | Kim | Nima uchun |
|---|---|---|
| Server (talablar: §2) va uning joylashuvi | Egasi + IT; joylashuvni yurist tasdiqlaydi | Shaxsiy ma'lumotlar qayerda saqlanishi qonun talabi bo'lishi mumkin |
| Domen va DNS | Egasi | HTTPS sertifikati domen bilan beriladi |
| Gmail hisobi va App Password | Egasi (serverdagi `.env.production` ga o'zi yozadi) | Ro'yxatdan o'tish kodi va tiklash xatlari |
| Gemini API kaliti (Free) | Egasi | AI mentor va chekni dastlabki tekshirish |
| Tashqi zaxira joyi (rclone) va shifrlash kaliti (age) | Egasi | Server yo'qolsa ham ma'lumot qoladi; yopiq kalit serverda saqlanmaydi |
| healthchecks.io / uptime monitor manzillari | Egasi yoki IT | Signal email yoki Telegram'ga keladi |
| Universitet tarmoqlari IP'lari | Universitet IT | Bir IP ortidagi ko'p foydalanuvchi uchun so'rov chegarasi (audit H2) |
| Maxfiylik siyosati va foydalanish shartlari matni | Yurist | Audit C4 |
| Modul kontenti va rubrikalarni tasdiqlash | Egasi va mutaxassislar | Audit C3: AI qoralamasi tasdiqlangan deb ko'rsatilmaydi |
| Karta rekvizitlari (`PAYMENT_CARD_*`) | Egasi, faqat serverda | Repo ochiq: haqiqiy karta hech qachon repoga yozilmaydi |

Bu ro'yxatdagi birorta ham qiymat repoga yoki chatga yozilmaydi. Hammasi serverdagi `.env.production` da (0600) turadi.
