# P moduli — bajarilgan ishlar hisoboti

Sana: 2026-12-02. Tarmoq: `feat/p-pedagogical-observation` (`main` dan emas, `feat/portfolio-launch` ning `30a84ba` commitidan boshlangan). `main` va `develop` ga birlashtirilmagan, production'ga qoʻllanmagan.

## 1. Nima qurildi

| Talab (topshiriq) | Holat | Qayerda |
|---|---|---|
| Modul bosh sahifasi: holat, davom ettirish, soʻnggi natijalar | Tayyor | `observation/page.tsx` |
| Darslar kutubxonasi: qidiruv, sinf/tur/holat filtri, nom, fan, sinf, mavzu, tur, maqsad, tavsif, davomiylik, muqova | Tayyor | `lesson-library.tsx` |
| Video pleyer: ijro/pauza, vaqt chizigʻi, ovoz, toʻliq ekran, tezlik, ±10 s, klaviatura, oxirgi joyni eslab qolish | Tayyor | `video-player.tsx`, `workspace.tsx` |
| Vaqt belgili qaydlar: qoʻshish, tahrirlash, oʻchirish, videoga oʻtish, boʻlimga dalil | Tayyor | `notes-panel.tsx` |
| Diagnostik xarita (13 boʻlim, 37 koʻrsatkich), avtosaqlash | Tayyor (mazmun — qoralama) | `map-form.tsx`, `supabase/content/…` |
| Topshirish: majburiy maydonlar tekshiruvi (brauzer va baza) | Tayyor | `po_submit_observation`, `sectionGaps` |
| Natijalar: mezonlar, foiz, daraja, kuchli tomonlar, yaxshilash, tavsiyalar, tarix | Tayyor | `results/[id]/page.tsx` |
| Baholash (Admin yoki biriktirilgan ekspert): rubrika, qaytarish, qayta topshirish | Tayyor | `review/…`, `po_review_submission` |
| Boshqaruv: dars CRUD, video yuklash, eʼlon/arxiv, xarita va rubrika versiyalari, statistika | Tayyor | `manage/…` |
| Yopiq video, RLS, mavjud rollar | Tayyor | migratsiya, `api/observation/…` |
| 4 til (xabarlar va tekshiruv matnlari), moslashuvchan dizayn | Tayyor | `messages/*.json`, 360 px testi |
| Testlar va regressiya | Tayyor | [testlar hisoboti](testing-report.md) |
| Hujjatlar | Tayyor | shu papka, D-68 |

Dars **oʻchirish** interfeysda yoʻq: eʼlon qilingan dars arxivga oʻtkaziladi (talabalar ishi va tarixi saqlanadi). Bu ataylab qilingan — topshirilgan ishlar dars, xarita va rubrikaning aniq versiyasiga bogʻlangan.

## 2. Avtonom rejimda qabul qilingan qarorlar

1. **Video server orqali oqim** (D-66 dagi imzolangan havola oʻrniga): CSP sababli brauzer Supabase'ga murojaat qilmaydi; har soʻrov RLS bilan tekshiriladi. D-68 da yozilgan.
2. **Rozilik bosqichi.** Eʼlon uchun Admin yozma rozilikni tasdiqlaydi; rozilik bekor qilinsa dars darhol yopiladi. Voyaga yetmaganlar koʻringan videolar boʻyicha D-66 cheklovi oʻz kuchida (interfeysda ogohlantirish).
3. **Versiyalangan xarita va rubrika.** Tasdiqlangan versiya oʻzgarmaydi; topshirish oʻz versiyasini saqlaydi; birinchi eʼlondan keyin darsning xarita, rubrika va videosi qotadi.
4. **Pedagogik mazmun — qoralama.** Sunʼiy intellekt yordamida tayyorlangan, mustaqil pedagogik tekshiruvdan oʻtgan va tuzatilgan; loyiha egasi yoki ekspert koʻrib chiqib, Admin tasdiqlamaguncha dars eʼlon qilinmaydi.
5. **«Bosqich darsda boʻlmadi».** Dars turiga tegishli boʻlmagan boʻlim talabani dalil toʻqishga undamasligi uchun (pedagogik tekshiruv tavsiyasi).
6. **Bitta qayd — bitta boʻlim.** Koʻp boʻlimli bogʻlash jadval va interfeysni murakkablashtiradi; sintez boʻlimlari yangi qayd talab qilmaydi. Egasi uchun ochiq savol sifatida metodika hujjatida.
7. **Baholovchi izohi — uchta umumiy maydon** (mezon boʻyicha alohida izoh emas). Ochiq savol sifatida qoldirilgan.

## 3. Mustaqil tekshiruvlar

Ikki agent kodni mustaqil koʻrib chiqdi (faqat oʻqish, fayllarni oʻzgartirmasdan):

- **Kod va xavfsizlik:** avtorizatsiyani chetlab oʻtish, IDOR, CSRF, SSRF va Storage yoʻli inyeksiyasi topilmadi. 11 ta toʻgʻrilik va maʼlumot yoʻqolishi kamchiligi topildi. 10 tasi tuzatildi, bittasi (juda katta videoni yuklashda 300 soniyalik chegara) maʼlum cheklov sifatida hujjatlashtirildi.
- **Pedagogika, UX, tarjima:** 20 ta topilma. Asosiylari tuzatildi: baholash formasi maʼlumot yoʻqotmaydi, baholovchi dalilni videoda tekshiradi, mos boʻlmagan bosqich, kuchli tomonlar mezoni, yangi koʻrsatkichlar, kuzatib boʻlmaydigan matnlar, metodika hujjatidagi notoʻgʻri jumlalar, ru/en grammatikasi. Qisman qoldirilganlari: koʻp boʻlimli qayd (ochiq savol), mobil ekranda ichki qayd yozish maydoni (saqlangach boʻlimga qaytish bilan yumshatildi).

Batafsil roʻyxat — [testlar hisoboti](testing-report.md), «Testlar topgan va tuzatilgan kamchiliklar».

## 4. Fayllar

- Baza: `supabase/migrations/20261202100000_pedagogical_observation.sql`, `20261202100100_po_seed_content.sql`; orqaga qaytarish: `supabase/rollback/20261202100000_pedagogical_observation.down.sql`; mazmun: `supabase/content/pedagogical-observation/` (JSON + `build-seed.mjs`).
- Veb: `apps/web/src/lib/observation/`, `apps/web/src/app/api/observation/`, `apps/web/src/app/[locale]/(app)/observation/`, `apps/web/src/components/observation/`.
- Umumiy fayllardagi kichik oʻzgarishlar: `components/account/account-sections.tsx` (modul kartasidagi havola), `lib/security-headers.ts` (`media-src`), `messages/*.json`, `.github/workflows/ci.yml` (test chegaralari), `supabase/tests/support/api.ts` (sinov hisoblarini tozalash).
- Testlar: `supabase/tests/pedagogical-observation.test.ts`, `test-account-cleanup.test.ts`, `rls-defaults.test.ts`; `apps/web/tests/unit/observation.test.ts`; `apps/web/tests/browser/observation.spec.ts` (+ `fixtures/`).
- Hujjatlar: shu papka; `docs/DECISIONS.md` D-68.

Boshqa toʻrt modul va Portfolio kodiga tegilmagan.

## 5. Egasining 2026-12-02 qarorlari boʻyicha bajarilgan ishlar (D-69)

| Qaror | Bajarildi |
|---|---|
| Q-1: migratsiyalar asosiy bazaga qoʻllanmaydi, audit va rollback hujjatlashtiriladi | [migration-audit.md](migration-audit.md). Mavjud maʼlumotga taʼsir yoʻq. 55 ms, bitta tranzaksiya. Rollback va qayta qoʻllash sinov stekida sinab koʻrildi. Asosiy bazaga ulanilmagan |
| Pedagogik mazmun ekspert koʻrigiga tayyor; AI mazmuni tasdiqlangan deb koʻrsatilmaydi; tasdiqgacha eʼlon bloklangan | [expert-review/](../expert-review/README.md) (uz/ru, kodli bandlar, izoh shabloni). Ochiq savollar guruhlangan (metodika, 7-boʻlim). Tasdiqlash uchun ekspert xulosasi bazada majburiy |
| B-05: voyaga yetmaganlar koʻringan video eʼlon qilinmaydi; fayllar oʻchirilmaydi; rozilik taxmin qilinmaydi | `minors_visible`: aniq `false` boʻlmaguncha eʼlon yoʻq, video talabaga berilmaydi. «Koʻrinadi» → dars yopiladi, fayl saqlanadi (testlar bilan) |
| D-68: xavfsizlik auditi sharti bilan | [d68-security-audit.md](d68-security-audit.md): 8/8 tekshirildi. Sarlavhalar kuchaytirildi (`no-store`, CORP, tur yoʻldan); mijoz uzilsa Storage soʻrovi bekor qilinadi; CSP'dagi Zod buzilishi yopildi. Holat PROPOSED, yakuniy tasdiq egasida |
| `username-available` testining muhitga bogʻliqligi | Sabab aniqlandi va tuzatildi (`.env.local` oʻqilmagan); [testlar hisoboti](testing-report.md) |

## 6. Egasidan kutilayotgan qarorlar

1. **Q-1:** ikki migratsiyani asosiy lokal bazaga qoʻllash vaqti (qoʻllanmagan; audit tayyor).
2. **Pedagogik mazmun:** xarita va rubrikani ekspert koʻrib chiqishi va Admin tasdiqlashi ([metodika](pedagogical-methodology.md), 6–7-boʻlimlar: ochiq savollar).
3. **B-05:** voyaga yetmaganlar koʻringan videolar boʻyicha huquqiy talab.
4. **D-68** ni yakuniy tasdiqlash (audit natijasi: 8/8, bitta shart bilan).
5. **Video hajmi va yuklash usuli** production uchun (davom ettiriladigan yuklash yoki vaqt chegaralari).

## 7. Qolgan ishlar (keyingi bosqich)

- Production uchun davom ettiriladigan video yuklash (TUS) va katta fayllarni haqiqiy tarmoqda sinash.
- Qaydni bir nechta boʻlimga bogʻlash (egasi qaroriga koʻra).
- Baholovchi navbatida sahifalash (500 dan ortiq ish).
- Telefonda boʻlim ichida qayd yozish maydoni.
