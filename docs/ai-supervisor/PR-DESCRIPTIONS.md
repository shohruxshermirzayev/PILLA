# PR tavsiflari — nusxalab qo'yish uchun

**Tayyorlangan:** 2026-12-04, Claude Code. **Kim uchun:** egasi (GitHub'da PR ochadi) va ko'rib chiquvchilar.
**Qanday ishlatiladi:** har PR uchun «Base» va «Compare» ni tanlang, sarlavhani va tavsifni (````markdown bloki ichidagi matnni) qo'ying. Tartib muhim — keyingisini oldingisi `develop` ga birlashtirilgach oching.
**Amaliy mashq:** hammasi `preview/p-i-local` branchida birlashtirib sinalgan (CI Run 172 ✅) — konflikt yechimlarini shu yerdan olish mumkin.
**Umumiy qoida:** birlashtirish hech qaysi bazaga migratsiya qo'llamaydi. Har birlashtirishdan keyin `develop` da CI. Konfliktlar va yechimlar — COORDINATOR-AUDIT 12.4.5.

| № | Compare → Base | Mazmun | Migratsiya | CI |
|---|---|---|---|---|
| 1 | `feat/portfolio-launch` → `develop` | Portfolio, ixtiyoriy TOTP | 2 ta | Run 91 ✅ |
| 2 | `fix/scroll-behavior` → `develop` | `<html data-scroll-behavior>` | — | Run 165 ✅ |
| 3 | `fix/form-message-contrast` → `develop` | FormMessage kontrasti | — | Run 136 ✅ |
| 4 | `feat/admin-expert-assignments` → `develop` | Ekspertni modulga biriktirish | — | Run 142 ✅ |
| 5 | `feat/p-pedagogical-observation` → `develop` | P moduli | 2 ta | Run 168 ✅ |
| 6 | `fix/p-functional-audit` → `develop` | J-22 + P auditi (`fix/p-upload-cancel` shu ichida) | — | Run 170 ✅ |
| 7 | `fix/auth-session-isolation` → `develop` | Seans holati, muhitlarni ajratish, test himoyasi | — | Run 129 ✅ |
| 8 | `feat/i-integration` → `develop` | I moduli | 2 ta | Run 164 ✅ |
| 9 | `docs/coordinator-audit` → `develop` | Koordinator auditi (faqat hujjat) | — | Run 167 ✅ |

---

## 1. `feat/portfolio-launch` → `develop`

**Sarlavha:** `feat(portfolio): Admin portfoliosi va ochiq sahifa; TOTP Admin va Expert uchun ixtiyoriy`

````markdown
## Summary

Portfolio: Admin bo'limida yutuqlarni boshqarish (bo'limlar, hujjat sahifalari, rasm burish/qayta yaratish) va ochiq portfolio sahifasi (4 til). Hisob sahifasida parolni almashtirish. TOTP Admin va Expert uchun ixtiyoriy (D-67, `feat(auth)!`).

    supabase/migrations/
    ├── 20261201140000_portfolio_sections.sql
    └── 20261202090000_optional_mfa.sql

## Evidence

- CI Run 91 ✅; Admin portfolio oqimi haqiqiy brauzer va haqiqiy Supabase bilan (8 test); ochiq sahifa yig'ilgan server bilan (bo'sh, baza xatosi, 4 til).

## Merge Danger

**Door:** two-way (kod); migratsiyalar deploy paytida qo'llanadi — ular uchun orqaga qaytarish skripti bor.

**Blast Radius:** auth

`feat(auth)!`: TOTP majburiy emas — Admin/Expert kirish oqimi o'zgaradi (D-67 qarori).
````

---

## 2. `fix/scroll-behavior` → `develop` (1 dan keyin)

**Sarlavha:** `fix(web): <html> da data-scroll-behavior="smooth" (Next.js 16)`

````markdown
## Summary

```diff
- <html lang={locale} className={...} suppressHydrationWarning>
+ <html lang={locale} className={...} data-scroll-behavior="smooth" suppressHydrationWarning>
```

globals.css dagi `scroll-behavior: smooth` saqlanadi (sahifa ichidagi havolalar); Next.js 16 sahifalar orasidagi o'tishda uni o'zi `auto` ga almashtiradi — o'tish tez. Manba: Next.js 16 upgrading guide, «Scroll Behavior Override».

## Evidence

- **Before:** dev serverda har sahifada «Detected `scroll-behavior: smooth`…» ogohlantirishi; o'tishlar silliq aylantirish bilan sekin.
  **After:** ogohlantirish yo'q; brauzer testi 4 tilda atributni va sahifa ichidagi silliq aylantirishni tekshiradi. CI Run 165 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** navigation

`prefers-reduced-motion` qoidasi o'zgarmagan.
````

---

## 3. `fix/form-message-contrast` → `develop`

**Sarlavha:** `fix(a11y): umumiy FormMessage muvaffaqiyat xabari kontrasti (WCAG 1.4.3)`

````markdown
## Summary

```diff
  FormMessage tone="success"
-   text-success   (kontrast yetarli emas)
+   text-ink       (AA)
```

## Evidence

- **Before:** axe — «color-contrast» xatosi muvaffaqiyat xabarida.
  **After:** yangi a11y testlari: kirish sahifasi `?registered=1` / `?recovered=1`, `admin/portfolio?deleted=1` — axe toza. CI Run 136 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** forms
````

---

## 4. `feat/admin-expert-assignments` → `develop`

**Sarlavha:** `feat(admin): ekspertni modullarga biriktirish interfeysi (Admin → Foydalanuvchilar, D-64)`

````markdown
## Summary

```diff
 <AdminUsersPage>
   <UserRow status="active" roles={[..., "expert"]}>
     <RoleForms />
+    <ExpertAssignments>        # ro'yxat + «Bekor qilish» + biriktirish formasi
+      assignExpertAction       → public.assign_expert (mavjud)
+      revokeExpertAssignmentAction → public.revoke_expert_assignment (mavjud)
```

Migratsiyasiz. Guruh nomi ≤ 40 belgi (baza cheklovi bilan bir xil). Takroriy faol biriktirish → `assignmentFailed`. P va I ekspert oqimi shu interfeysga tayanadi (oldin faqat SQL orqali).

## Evidence

- Brauzer testi: biriktirish, takror rad etiladi, bekor qilish (yozuv o'chirilmaydi), axe, 360 px. Lokal: birlik 252, e2e 49, brauzer 53. CI Run 142 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** admin
````

---

## 5. `feat/p-pedagogical-observation` → `develop`

**Sarlavha:** `feat(observation): P moduli — Pedagogik kuzatuv (dars, video, diagnostik xarita, rubrika bo'yicha baholash)`

````markdown
## Summary

```mermaid
sequenceDiagram
    participant Admin
    participant Talaba
    participant Expert
    Admin->>Admin: xarita va rubrika (ekspert xulosasi bilan tasdiq), dars + video, rozilik, e'lon
    Talaba->>Talaba: videoni ko'radi, vaqt belgili qaydlar, xaritani to'ldiradi (avtosaqlash)
    Talaba->>Expert: topshiradi
    Expert-->>Talaba: rubrika bo'yicha baho yoki izoh bilan qaytarish
```

    supabase/migrations/
    ├── 20261202100000_pedagogical_observation.sql   # 7 jadval (RLS), 26 funksiya, bucket
    └── 20261202100100_po_seed_content.sql           # xarita v1, rubrika v1 — draft

Tasdiqlanmagan mazmun bazada e'lon qilinmaydi (D-69). Hujjatlar: `docs/modules/pedagogical-observation/`, `docs/ai-supervisor/`.

## Evidence

- Brauzer: Admin, talaba, ma'lumot yo'qolmasligi (Orqaga, internet uzilishi, seans tugashi), D-68 xavfsizlik, 360 px, 4 til. PGlite 586, haqiqiy Supabase 617. CI Run 168 ✅.
- Migratsiyalar asosiy lokal bazaga egasi tasdig'i bilan qo'llangan (Q-1); asosiy baza nusxasida orqaga qaytarish — sxema farqi 0.

## Merge Danger

**Door:** one-way (deploy'da migratsiyalar): foydalanish boshlangach orqaga qaytarish P ma'lumotini o'chiradi — zaxiradan.

**Blast Radius:** database

Production'ga chiqishdan oldin: ekspert ko'rigi, B-05, infratuzilma (TD-1, G-1) — `launch-readiness.md`.
````

---

## 6. `fix/p-functional-audit` → `develop` (5 dan keyin)

**Sarlavha:** `fix(observation): J-22 va P funksional auditi — biriktirilmagan Expert tushuntirishi, Expert baholashi va Admin boshqaruvi brauzerda`

````markdown
## Summary

```diff
 media route
+  request.signal bekor qilinsa → fayl o'chiriladi, 499 (J-22)
 /observation/review
-  biriktirilmagan Expert: bo'sh navbat
+  biriktirilmagan Expert: sababi va keyingi qadam
 loadCapabilities
-  biriktirishlarni o'qish xatosi = «biriktirilmagan»
+  xato yashirilmaydi
```

`fix/p-upload-cancel` (J-22) shu branch tarixida — alohida PR kerak emas.

## Evidence

- Audit testi: 4 rol × 11 sahifa — brauzer xatosi, bo'sh sahifa, singan havola yo'q; ruxsatlar matritsasi. Mutatsiya: tuzatish o'chirilsa test yiqiladi.
- Yangi testlar: biriktirilgan Expert baholaydi (75 %), biriktirilmagani PL001; Admin boshqaruvi (tahrir, rozilik, arxiv, versiya nusxasi, JSON tekshiruvi, foydalanishdan chiqarish); «topilmadi» sahifasida `noindex`.
- CI Run 147, 151, 169, 170 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** observation
````

---

## 7. `fix/auth-session-isolation` → `develop`

**Sarlavha:** `fix(auth): «seans eskirgan» holati, muhitlar seansini ajratish, test bazasi himoyasi (fail-closed)`

````markdown
## Summary

```text
resolveMissingProfile(auth)
  getUser → missing_profile | stale_session | unavailable
SESSION_COOKIE_SCOPE → cookie nomi pilla-<scope>-session
target-guard (testlar): asosiy stek portlari va tashqi manzillar → to'xtaydi (istisno faqat GITHUB_ACTIONS)
```

## Evidence

- **Before:** sayt boshqa stekka ulanganda «Hisob ma'lumotlari topilmadi»; 2026-11-30 da testlar asosiy bazada 26 ta hisob qoldirgan.
  **After:** «Seans eskirgan» + qayta kirish tugmasi; tokenlar steklar orasida rad etiladi; port tuzog'i ostida asosiy bazaga 0 ulanish. CI Run 129 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** auth

Konflikt: `docs/CHANGELOG.md` — ikkala qatorni saqlash.
````

---

## 8. `feat/i-integration` → `develop` (oxirida)

**Sarlavha:** `feat(integration): I moduli — Fanlararo integratsiya (integratsiyalashgan darslar), AI'siz MVP`

````markdown
## Summary

```text
/integration            Mening rejalarim (talaba)
/integration/new        reja muharriri: 2–5 fan, maqsad, kompetensiyalar, bosqichlar va metodlar, materiallar
/integration/[id]       tahrir yoki ko'rish + «Versiyalar tarixi»
/integration/review     Admin / biriktirilgan Expert: navbat, qarorlar (filtr, sahifalash)
/integration/review/[id] tasdiqlash yoki izoh bilan qaytarish
```

    supabase/migrations/
    ├── 20261204100000_innovative_lessons.sql   # il_lessons (RLS), 4 funksiya
    └── 20261204110000_il_lesson_versions.sql   # har topshirish — o'zgarmas versiya (trigger)

## Evidence

- Brauzer: to'liq oqim, versiyalar tarixi, audit (5 rol × 7 sahifa), qarorlar filtri/sahifalash (360 px, 4 til), saqlanmagan o'zgarishlar himoyasi (mutatsiya isboti), biriktirilgan Expert talaba ismini ko'radi. PGlite 575. CI Run 164 ✅.
- Asosiy lokal bazada amaliy sinov (3001-port, Admin + talaba): barcha asosiy oqimlar ishladi.

## Merge Danger

**Door:** one-way (deploy'da migratsiyalar)

**Blast Radius:** database

Konfliktlar: `apps/web/messages/*.json` (Observation va Integration — ikkalasini saqlash, keyin `pnpm i18n:cyrl`, `pnpm i18n:check`), `account-sections.tsx` (`MODULE_ROUTES = { pedagogy: "/observation", integration: "/integration" }` va har havolaga `aria-label` «Ochish: <modul>»; I testi shu nom bo'yicha), `docs/CHANGELOG.md`. Tayyor yechim — `preview/p-i-local` (`cbef18d`, `c38f517`; CI Run 172 ✅). Batafsil — COORDINATOR-AUDIT 12.4.5, 12.4.7.
````

---

## 9. `docs/coordinator-audit` → `develop` (ixtiyoriy, istalgan vaqtda)

**Sarlavha:** `docs(ai-supervisor): COORDINATOR-AUDIT — koordinator auditi, qarorlar, PR tartibi, birlashtirish mashqi`

````markdown
## Summary

Faqat hujjat: `docs/ai-supervisor/COORDINATOR-AUDIT.md` (12.1–12.4: qarorlar T-1…T-8, Q-6 regex'lari, branchlar va CI, PR tartibi, birlashtirish mashqi, asosiy baza holati).

## Evidence

- CI Run 167 ✅.

## Merge Danger

**Door:** two-way

**Blast Radius:** docs
````
