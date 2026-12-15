# Egasi bajaradigan amallar (tayyor buyruqlar)

**Yangilangan:** 2026-12-04 (Q-1: repetitsiya, xavflar, tartib). Claude bu amallarni bajarishga urindi (egasi ruxsat bergan), lekin Claude Code'ning avtomatik xavfsizlik tekshiruvi asosiy bazani o'zgartiradigan buyruqlarni rad etdi. Zaxira tayyor va tekshirilgan — quyidagi buyruqlarni terminalda o'zingiz bajaring (yoki Claude Code sozlamalarida shu buyruqlarga ruxsat qoidasi qo'shing).

## Serverga tayyorlash: yangi amallar (2026-12-09)

1. **Birlashtirish:** `feat/pilla-payment-system` va `feat/production-blockers` preview'ga merge qilindi.
   * 2026-12-09, `cdfba6c`, egasi ruxsati bilan.
   * Asosiy lokal baza (60 migratsiya) va `~/Dev/PILLA` (cdfba6c) yangilandi. Zaxira: `~/Dev/PILLA-backups/2026-12-09-before-payment-merge/`.
   * Reja: [../deploy/INTEGRATION-PLAN-2026-12-09.md](../deploy/INTEGRATION-PLAN-2026-12-09.md).
2. **Watchdog** (server bo'lgach, bir marta): nosog' konteynerlarni qayta ishga tushiradi, bazaga tegmaydi.
   ```bash
   sudo cp infra/production/pilla-watchdog.{service,timer} /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now pilla-watchdog.timer
   ```
   Batafsil: [../deploy/RESILIENCE.md](../deploy/RESILIENCE.md).
3. **Qo'llanma videolari** (foydalanuvchi 3:19, Administrator 3:28) `~/Dev/PILLA-media/guides-2026-12-08/` da, repoda
   emas.
   * Ovoz mashina nutqi: e'londan oldin tinglab chiqing.
   * GitHub Release'ga yuklash buyrug'i shu papkadagi `RELEASE-NOTES.md` da. Ochiq repo: nashr qilish egasining qarori.
4. **Hisobni o'chirish** endi Admin → Foydalanuvchilar → «Hisobni o'chirish» orqali. Qaytarib bo'lmaydi.
   Saqlash muddatlari (boshqa modullar fayllari, tasdiqlangan chekni darhol o'chirish) — yurist va buxgalter qarori.
5. Production bazaga migratsiyalar soni birlashmadan keyin **60 ta** (preview'da 57 + to'lovning 3 tasi).

## Karta orqali to'lovni yoqish (2026-12-08, `feat/manual-card-payments`, hali preview'da emas)

Faqat egasi, preview/production'ga merge va migratsiyadan keyin:

1. Server `.env` (repoga EMAS): `PAYMENT_CARD_NUMBER=<Administrator kartasi>`, `PAYMENT_CARD_HOLDER=<ism>`,
   `PAYMENT_ADMIN_PHONE=+998...`, `PAYMENT_ADMIN_TELEGRAM=@...`; web konteynerini qayta ishga tushirish.
2. Bazada ikkinchi qulf (service_role): `select public.pj_set_card_payments(true);` — o'chirish: `false`.
3. Kamida bitta boshqa Administrator bo'lishi tavsiya etiladi (o'z to'lovini o'zi tasdiqlay olmaydi).
4. Chek fayllarini 180 kundan keyin o'chirish — systemd taymerini o'rnatish (bir marta):
   `sudo cp infra/production/pilla-receipts-purge.{service,timer} /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now pilla-receipts-purge.timer`.
   Tekshirish: `systemctl list-timers pilla-receipts-purge.timer`. Batafsil: payments/CARD-RECEIPT-PAYMENTS.md §6.

## Production bloklovchilari (2026-12-07, `feat/production-readiness`)

Kod tomoni staging uchun tayyorlangan; quyidagilar faqat egasi (yoki egasi ruxsati) bilan bajariladi. Maxfiy qiymatlar
faqat serverdagi `/opt/pilla/.env.production` ga yoziladi — chatga, repoga, tiketga emas.

| # | Bloklovchi | Kim / nima | Hujjat |
|---|---|---|---|
| 1 | Server (O'zbekiston, D-26), domen, DNS | Egasi sotib oladi; ≥4 vCPU, 8 GB RAM, 160 GB+ disk, kanal ≥100 Mbit/s | DEPLOY-RUNBOOK.md, CAPACITY-2000.md |
| 2 | Gmail App Password (`SMTP_*`) | Egasi serverga kiritadi; real Gmail bilan sinov qilinmagan (faqat Mailpit) | EMAIL-GMAIL.md |
| 3 | Gemini API kaliti, billing'siz loyiha, `AI_GLOBAL_*` limitlari | Egasi; real Gemini bilan sinov qilinmagan | AI-GEMINI-FREE.md |
| 4 | Tashqi zaxira joyi, `age` kaliti, healthchecks (zaxira + jurnal ogohlantirishi) | Egasi; real tashqi provayder bilan sinalmagan | BACKUP.md, MONITORING.md |
| 5 | Birinchi Admin TOTP, keyin `staff_mfa_required` ni yoqish | Egasi | ADMIN-MFA.md |
| 6 | Production bazaga 60 migratsiya (birlashmadan keyin; `migrate.sh --apply`; avval `--dry-run`) | Faqat egasi ruxsati bilan | DEPLOY-RUNBOOK.md |
| 7 | Yurist: Maxfiylik siyosati, Shartlar, rozilik, saqlash muddatlari, Gmail/Gemini transchegaraviy uzatish, video va biometrik savol | Egasi yuristga beradi | ../legal/README.md, ../legal/AI-PRIVACY-AND-PERSONAL-DATA.md |
| 8 | ClamAV profili (+1.5 GB RAM) yoqiladimi | Egasi qarori | UPLOAD-SECURITY.md |
| 9 | `feat/production-readiness` → preview ✅ (`b025422`); main merge va deploy | Faqat egasi ruxsati bilan | — |
| 10 | Staging'da yuklama o'lchovi (hozircha faqat hisob-kitob) | Server bo'lgach | CAPACITY-2000.md §5 |
| 11 | `~/Dev/PILLA/apps/api/.env` ruxsati 644 → `chmod 600` | Egasi (lokal) | SECURITY-REVIEW-2026-12-07.md |
| 12 | ~~CI'ga `pip-audit` qo'shish~~ — bajarildi (2026-12-07, `feat/production-readiness`; ma'lum zaiflik yo'q) | Yopilgan | SECURITY-REVIEW-2026-12-07.md |

## 0. Zaxira (bajarilgan, 2026-12-03)

`/Users/macbook/Dev/PILLA-backups/2026-12-03-before-q1/` — `postgres.dump` (butun asosiy lokal baza, `pg_dump -Fc`), `globals.sql` (rollar), `storage.tgz` (Storage fayllari, 29 ta), `SHA256SUMS`.
Tekshiruv: vaqtinchalik bazaga tiklandi — `auth.users` 28, `profiles` 27, `user_roles` 3, `portfolio_achievements` 13, `storage.objects` 29, `audit_logs` 72 (jonli baza bilan bir xil); vaqtinchalik baza o'chirildi.

## 1. 26 ta test qoldig'ini o'chirish

Faqat 2026-11-30 integratsiya testlaridan qolgan sun'iy hisoblar (`web_…`, `rc_…`). Haqiqiy 2 ta hisob (Admin; ekspert+talaba) tegilmaydi. Skript avval tekshiradi (aynan 26 ta, andozaga mos, faol rol yo'q, Storage fayli yo'q), keyin o'chiradi va boshqa yozuvlar o'zgarmaganini tekshiradi; shart bajarilmasa — hech narsa o'zgarmaydi.

```bash
R=~/Dev/PILLA-backups/2026-12-03-test-residue
# 1) Quruq ishga tushirish (hech narsa o'chmaydi, natijani ko'rsatadi):
docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 < "$R/delete-test-residue.sql"
# 2) Haqiqiy o'chirish:
docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 -v confirm=DELETE < "$R/delete-test-residue.sql"
# Tekshirish: 2 ta hisob qolishi kerak
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from auth.users"
```

Orqaga qaytarish: `docker exec -i supabase_db_pilla psql -U postgres -X -v ON_ERROR_STOP=1 -1 < "$R/restore.sql"`.

## 2. Q-1 — P migratsiyalarini asosiy lokal bazaga qo'llash — ✅ BAJARILDI (2026-12-04 08:3x, egasi tasdiqladi)

**Natija:** yangi zaxira `~/Dev/PILLA-backups/2026-12-04-0832-before-q1/` (`postgres.dump`, `globals.sql`, `SHA256SUMS` — tekshirildi, 74 jadval ma'lumoti); xeshlar `49a25f26…`, `39e22ee5…` mos; `supabase migration list` — faqat shu 2 ta kutilgan; `supabase migration up` (`127.0.0.1:54322`) — ikkalasi qo'llandi. Tekshiruv: 7 jadval (hammasida RLS), 7 siyosat, 26 funksiya, `search_path` qat'iy, `observation-media` yopiq, xarita/rubrika v1 `draft`; mavjud jadvallar qator sonlari o'zgarmagan; PostgREST endi `PGRST205` emas, anonimga `42501` qaytaradi. Kirgan foydalanuvchi bilan brauzerdagi tekshiruv — egasi (haqiqiy hisob parollari Claude'da yo'q va bo'lmasligi kerak). Quyidagi reja tarix sifatida saqlanadi.


**Nega kerak:** brauzerdagi «Pedagogik kuzatuv bu serverda hali ishga tushirilmagan: maʼlumotlar bazasi tayyor emas» xabari to'g'ri. Dev server (3000) asosiy lokal stekka ulangan (`127.0.0.1:54321`); u yerda P migratsiyalari (`20261202100000`, `20261202100100`) qo'llanmagan — `po_` jadvallari 0 ta. Sinov stekida ikkalasi qo'llangan va P to'liq ishlaydi (brauzer testlari). Kodda xato yo'q; yetishmayotgani — sxema. Xabarni yashirish yoki soxta ma'lumot ko'rsatish to'g'ri yechim emas.

### 2.1 Repetitsiya — asosiy bazaning aniq nusxasida (2026-12-04, ✅)

Asosiy baza faqat o'qildi (`pg_dump`); nusxa sinov stekida vaqtinchalik `q1_rehearsal` bazasiga tiklandi (58 jadval, qator sonlari asosiy bilan bir xil), keyin o'chirildi.

| Qadam | Natija |
|---|---|
| Migratsiyalar (`49a25f26…`, `39e22ee5…`), har biri bitta tranzaksiyada | Xatosiz, < 1 s |
| Yangi obyektlar | 7 ta `po_` jadval (hammasida RLS), 7 siyosat, 26 ta `public.po_*` funksiya; barcha SECURITY DEFINER funksiyalarda `search_path` qat'iy; `observation-media` bucket (yopiq) |
| Mavjud ma'lumot | O'zgarmadi: 58 jadvaldan faqat yangi 7 ta va `storage.buckets` (+1) farq qildi |
| Kontent | Xarita v1 va rubrika v1 — `draft` (e'lon qilinmaydi, D-69) |
| Ruxsatlar | `anon` — `po_` jadvallariga huquq yo'q («permission denied»); API rollarida yozish huquqi yo'q; talaba qoralama xaritani ko'rmaydi; talaba `po_create_map_version` chaqirsa — `PL001` |
| Orqaga qaytarish (`down.sql`, `e80674a5…`) | Xatosiz; qator sonlari migratsiyadan oldingi bilan bir xil; `po_` obyekt qolmadi; `public` va `private` sxemasi asosiy baza bilan **bir xil** (`pg_dump -s` farqi 0 qator) |

Cheklov: nusxani tiklashda Supabase ichki rollarining standart huquqlari (33 ta ogohlantirish) ko'chmadi — bu `public`/`private` sxemasi va ma'lumotlarga ta'sir qilmaydi.

### 2.2 Xavflar

| Xavf | Daraja | Chora |
|---|---|---|
| `supabase migration up` joriy branchdagi **barcha** qo'llanmagan migratsiyalarni qo'llaydi | O'rta | Faqat P branchida (`fix/p-upload-cancel`, `fix/p-functional-audit` yoki `feat/p-pedagogical-observation`) — ularda aynan 2 ta. I branchida (`feat/i-integration`) **bajarmang**: I migratsiyasi ham qo'llanadi |
| Mavjud obyektlarga ta'sir | Past | Mavjud jadval o'zgarmaydi. Faqat `storage.objects` ga 3 ta siyosat qo'shiladi — ular faqat `observation-media` bucket'iga taalluqli |
| Tasdiqlanmagan mazmun e'lon qilinishi | Past | Bazada majburiy: ekspert xulosasisiz tasdiqlash `22023`; e'lon uchun tasdiqlangan xarita, rubrika, rozilik va `minors_visible = false` |
| Orqaga qaytarish ma'lumotni yo'qotadi | Yuqori (foydalanish boshlangach) | `down.sql` barcha P ma'lumotini o'chiradi va bucket'da fayl bo'lsa to'xtaydi. Foydalanish boshlangach orqaga qaytarish — faqat zaxiradan |
| Eski zaxira | O'rta | 2026-12-03 zaxirasidan keyin baza o'zgargan bo'lishi mumkin — qo'llashdan oldin **yangi** zaxira (2.3, 1-qadam) |

### 2.3 Tartib (egasi tasdiqlagach)

```bash
cd ~/Dev/PILLA
git branch --show-current          # P branchi (yuqoriga qarang)
# 1) Yangi zaxira (faqat o'qiydi)
B=~/Dev/PILLA-backups/$(date +%Y-%m-%d-%H%M)-before-q1 && mkdir -p "$B" && chmod 700 "$B"
docker exec supabase_db_pilla pg_dump -U postgres -Fc postgres > "$B/postgres.dump"
docker exec supabase_db_pilla pg_dumpall -U postgres --globals-only > "$B/globals.sql"
shasum -a 256 "$B"/* > "$B/SHA256SUMS"
# 2) Migratsiya fayllari o'zgarmaganini tekshirish
shasum -a 256 supabase/migrations/20261202100000_pedagogical_observation.sql supabase/migrations/20261202100100_po_seed_content.sql
#   49a25f26203b17b4…  va  39e22ee5d030571b…
# 3) Faqat shu ikkitasi qo'llanmaganini ko'rish, keyin qo'llash (db reset EMAS)
supabase migration list
supabase migration up
# 4) Tekshirish
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from pg_tables where schemaname='public' and tablename like 'po\_%' and rowsecurity"   # 7
docker exec supabase_db_pilla psql -U postgres -tAc "select code, version, status from public.po_maps union all select code, version, status from public.po_rubrics"   # 2 qator, draft
docker exec supabase_db_pilla psql -U postgres -tAc "select count(*) from auth.users"   # o'zgarmagan
```

Keyin brauzerda (dev server qayta ishga tushirish shart emas): `http://localhost:3000/uz/observation` — «ishga tushirilmagan» paneli o'rniga bosh sahifa; Admin bilan `/uz/observation/manage` va `/manage/versions` (xarita v1, rubrika v1 «Qoralama»). Qabul ssenariylari — `launch-readiness.md` 6-bo'lim.

### 2.4 Orqaga qaytarish

- **P ishlatilmagan bo'lsa** (bucket'da fayl yo'q): `docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261202100000_pedagogical_observation.down.sql`, keyin `docker exec supabase_db_pilla psql -U postgres -c "delete from supabase_migrations.schema_migrations where version in ('20261202100000','20261202100100')"`. Repetitsiyada sxema asl holiga qaytgani isbotlangan.
- **Ishlatilgan bo'lsa**: butun bazani 2.3-1 dagi zaxiradan `pg_restore` (P ma'lumoti yo'qoladi — shuning uchun avval egasi qaror qiladi).

## 3. Pull request'lar (GitHub veb-interfeysi; Claude'da GitHub avtorizatsiyasi yo'q)

Tartib (har biri `develop` ga; avvalgisi merge bo'lgach keyingisi):

| № | Branch | Mazmun | CI |
|---|---|---|---|
| 1 | `feat/portfolio-launch` | Portfolio, ixtiyoriy TOTP (D-67), parol almashtirish, 2 migratsiya | Run 91 ✅ |
| 2 | `fix/p-upload-cancel` (P + J-22) | P moduli to'liq (`feat/p-pedagogical-observation` ning hamma commitlari + J-22). Hujjatlar `feat/p` da — undan keyin yoki birga | Run 130 ✅ |
| 3 | `fix/auth-session-isolation` | «Seans eskirgan», cookie doirasi, test bazasi himoyasi | Run 129 ✅ |
| 4 | `feat/i-integration` | I moduli MVP (PL ustida) | Run 132 ✅ |
| — | `docs/coordinator-audit` | Koordinator auditi (faqat hujjat) | Run 125 ✅ |

PR havolasi: `https://github.com/shohruxshermirzayev/PILLA/compare/develop...<branch>`. PR tavsifida: mazmun, migratsiyalar `develop` ga merge bilan bazaga qo'llanmasligi, CI run raqami; PR №1 da PL-1 (TOTP'siz Admin) va optional_mfa rollback ogohlantirishi (COORDINATOR-AUDIT 3.8).

**Konflikt kutiladigan umumiy fayllar** (2–4 PR'lar): `apps/web/messages/*.json`, `components/account/account-sections.tsx`, `supabase/tests/rls-defaults.test.ts`, `supabase/tests/support/{api,database}.ts`, `.github/workflows/ci.yml` (test chegaralari). Hal qilish: ikkala tomonning qo'shimchalarini saqlash; `pnpm i18n:cyrl`, `pnpm i18n:check`.

## 4. Sinov steki (doimiy joy)

`/Users/macbook/Dev/PILLA-sinov-steki/` — `supabase/` (konfiguratsiya, o'z JWT kaliti `signing_keys.json`), `env.sh`, `test-env.sh` (testlar uchun muhit), `env.local.iso` (dev serverni sinov stekiga ulash uchun `.env.local` nusxasi), `sinov-admin.txt` (sun'iy test Admin paroli). Hammasi 600/700 huquqli, repozitoriyga tushmaydi.
Ishga tushirish: `supabase start --workdir ~/Dev/PILLA-sinov-steki` (ma'lumot Docker hajmida saqlanadi).
