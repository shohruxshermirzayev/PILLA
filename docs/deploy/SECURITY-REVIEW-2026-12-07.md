# PILLA — xavfsizlik qayta tekshiruvi (2026-12-07)

* **Kim uchun:** loyiha egasi va server administratori.
* **Doirasi:** CSP va sarlavhalar, RLS/Storage/rollar, sirlar va bog'liqliklar. Fayl yuklash alohida hujjatda:
  [UPLOAD-SECURITY.md](UPLOAD-SECURITY.md).
* **Tashqi pentest emas.** Bu kod va lokal sinov bazasi bo'yicha tekshiruv. Ishchi server hali yo'q.

## 1. CSP va javob sarlavhalari

Joriy siyosat ([`security-headers.ts`](../../apps/web/src/lib/security-headers.ts)):

```text
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';
frame-ancestors 'none'
```

Qo'shimcha sarlavhalar:

* `X-Frame-Options: DENY`;
* `X-Content-Type-Options: nosniff`;
* `Referrer-Policy`;
* `Permissions-Policy` (kamera, mikrofon, geolokatsiya va boshqalar o'chiq);
* `COOP: same-origin`;
* HSTS: 2 yil, web va Caddy'da bir xil qiymat.

Caddy javobdan `Server` va `Via` sarlavhalarini olib tashlaydi.

### `'unsafe-inline'` bahosi

**Nima uchun bor.** Sahifalar Partial Prerendering bilan oldindan tayyorlanadi. Next.js oqim ma'lumotini ichki
`<script>` bloklari bilan yuboradi. Nonce asosidagi CSP har so'rovda sahifani qayta chizishni talab qiladi. Bu PPR va
statik keshni o'chiradi: tezlik va server yuklamasi uchun katta narx. Hash usuli ham ishlamaydi, chunki bu skriptlar
mazmuni har sahifada boshqacha.

**Xavfni nima kamaytiradi:**

* `script-src` da tashqi manba yo'q: faqat `'self'`, `unsafe-eval` yo'q. XSS bo'lsa ham begona serverdan skript
  yuklanmaydi.
* `connect-src 'self'`: ma'lumot begona serverga `fetch` bilan yuborilmaydi.
* `form-action 'self'` va `base-uri 'self'` qo'yilgan.
* `object-src 'none'` va `frame-ancestors 'none'` qo'yilgan.
* React matnni avtomatik ekranlaydi. `dangerouslySetInnerHTML` faqat bitta joyda bor: mavzu skripti, statik satr,
  foydalanuvchi ma'lumoti emas (`app/[locale]/layout.tsx`).
* Foydalanuvchi fayllari `nosniff` va `Content-Disposition` bilan beriladi. SVG va HTML yuklash ro'yxatda yo'q.

**Xulosa:** hozircha qabul qilinadi.

**Qayta ko'rib chiqish sharti:** sahifalarda foydalanuvchi HTML'i ko'rsatiladigan bo'lsa, masalan boy matn tahrirlovchi
qo'shilsa. O'shanda nonce CSP yoki HTML sanitizer majburiy bo'ladi.

**`upgrade-insecure-requests` qo'shilmadi.** Sarlavhalar yig'ish paytida yoziladi. Bu direktiva lokal HTTP sinov
serverini buzadi. HTTPS'ni HSTS va Caddy'ning HTTP→HTTPS yo'naltirishi ta'minlaydi.

## 2. RLS, Storage va rollar

**Avtomatik testlar:**

* `supabase/tests` (PGlite): 851 ta test.
* Haqiqiy Supabase'da: 809 ta test.
* `rls-defaults.test.ts` quyidagilarni tekshiradi:
  * har bir yangi jadvalda RLS yoqilgani;
  * `anon` va `authenticated` uchun funksiya huquqlari aniq ro'yxatda ekani.

**Lokal sinov bazasidagi so'rovlar** (`supabase_db_pilla_iso`, barcha 56 migratsiya qo'llangan):

| Tekshiruv | Natija |
|---|---|
| `public` va `private` sxemalarida RLS o'chiq jadval | **0** |
| Ochiq (public) Storage bucket | **0** (10 bucket — hammasi yopiq, hajm chegarasi bilan) |
| `storage.objects` siyosatlari | 31 |
| `search_path` o'rnatilmagan SECURITY DEFINER funksiya | **0** |
| `private` sxemasida `authenticated` jadval huquqi | **0** |
| `anon` jadval huquqi | 1 — `public.institutions` SELECT (ro'yxatdan o'tish formasi uchun muassasalar ro'yxati) |
| `anon` bajara oladigan `public` funksiyalar | 2 — `health`, `published_portfolio_achievements` (ochiq portfolio) |

**Self-hosted to'plamda** ([DEPLOY-RUNBOOK.md](DEPLOY-RUNBOOK.md)):

* PostgREST, Auth va Storage tashqariga ochilmaydi.
* Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi.
* `service_role` kaliti faqat web va backup konteynerlarida.

**Xodimlar uchun majburiy TOTP:** [ADMIN-MFA.md](ADMIN-MFA.md).

## 3. Sirlar

**Ishchi daraxt.** `tools/ci/scan-secrets.mjs` 907 fayldan kalit topmadi. U CI'da har yuklashda ishlaydi.

**Git tarixi** (barcha tarmoqlar). Qidirilgan namunalar:

* Google API kaliti;
* Anthropic va OpenAI kaliti;
* Supabase `sb_secret_`;
* shaxsiy kalit (PEM);
* Slack, GitHub va AWS kalitlari;
* HS256 JWT.

Topilganlarning hammasi testlardagi soxta qiymatlar: `AIza-FAQAT-SINOV…`, `sb_secret_example_…`, `sb_secret_namuna_…`.
Haqiqiy kalit topilmadi.

**Repoda kuzatiladigan `.env` fayli.** Faqat `.env.example`, unda haqiqiy qiymat yo'q.

**Egasi uchun (kod o'zgarishi emas):**

* Asosiy ish papkasidagi lokal `apps/api/.env` hamma o'qiy oladigan huquqda (`644`). Unda lokal baza paroli bo'lishi
  mumkin. Tavsiya: `chmod 600 apps/api/.env`.
* Shu papkadagi `apps/web/.env.local.*` zaxira nusxalari kerak bo'lmasa, o'chiring.
* Ishchi serverda barcha sirlar `/opt/pilla/.env.production` (0600) faylida. Ular `tools/deploy/generate-secrets.mjs`
  bilan yaratiladi va ekranga chiqmaydi.
* Gmail App Password va Gemini kaliti faqat shu faylga kiritiladi: repoga ham, chatga ham yozilmaydi.

## 4. Bog'liqliklar auditi (`pnpm audit`, 2026-12-07)

* **Ishchi (production) bog'liqliklar** (`--prod`). Web ilovada zaiflik yo'q. Topilgan 2 ta o'rtacha zaiflik faqat
  `tools/content-templates` da (`exceljs` → `uuid`, `glob`). Bu lokal shablon generatori, serverga chiqmaydi.
* **Ishlab chiqish vositalari:**
  * `cross-spawn` <7.1.1 (`eslint` orqali): 1 kritik va 2 yuqori. Faqat Windows'da buyruq kiritish.
    `pnpm-workspace.yaml` dagi `overrides` bilan 7.1.2 ga ko'tarildi (5-bo'lim).
  * `minimatch` 11.0.6–11.0.9 (`eslint-config-next`): past. `overrides` bilan 11.0.10 ga ko'tarildi.
  * `esbuild` ≤0.24.2 (`apps/api` → `drizzle-kit`): o'rtacha, faqat dev-server. `apps/api` ishchi serverga
    chiqmaydi.
* **Python (`apps/ai`).** Barcha versiyalar qotirilgan (`requirements-lock.txt`). 2026-12-07 da `pip-audit 2.10.1`
  bilan tekshirildi (`-r requirements-lock.txt --no-deps`, alohida venv): qotirilgan paketlarda **ma'lum zaiflik
  topilmadi**. Bu natija faqat shu sanadagi PyPI/OSV bazasiga tegishli; shu sababli tekshiruv CI'ning `ai` ishiga
  qo'shildi — yangi zaiflik e'lon qilinsa, CI qizaradi.

## 5. Shu tekshiruvda o'zgartirilgan

* Office hujjatlari metama'lumotini tozalash va makrosli hujjatni rad etish.
* Antivirus (ClamAV) ulanishi.
* Kuzatuv videosi uchun Caddy va Storage chegaralari 2 GB ga moslandi. Caddy'da 2 GB faqat video yo'liga; qolgan
  yo'llar 60 MB (kirishsiz katta so'rov bilan xotirani to'ldirishning oldi olinadi; sinovda 70 MB → 413).
* Admin portfolio yuklash yo'llari tanani Admin seansi tekshirilgandan keyin o'qiydi.
* HSTS bir xil qiymatga keltirildi.
* `Via` sarlavhasi olib tashlandi.
* Dev bog'liqliklar `overrides` bilan yangilandi. Qayta tekshiruv (`pnpm audit`): kritik va yuqori zaiflik yo'q; 3 ta
  o'rtacha qoldi (`esbuild` — `apps/api` dev vositasi; `uuid` va `glob` — `tools/content-templates`). Ularning
  hech biri production obraziga kirmaydi.
