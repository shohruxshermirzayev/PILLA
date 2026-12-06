# L moduli — uch yozuvdagi o'quv mazmuni (lotin, kirill, yangi lotin)

Branch: `feat/linguistics-scripts`. Migratsiya: `supabase/migrations/20261211100000_linguistic_scripts.sql`
(rollback: `supabase/rollback/20261211100000_linguistic_scripts.down.sql`).

## Tamoyil

- Har bir yozuv — **alohida o'quv materiallari** (alohida qatorlar), harfma-harf almashtirish emas. Lotin asl nusxa
  hech qachon o'zgartirilmaydi; variant unga `variant_of` orqali bog'lanadi.
- `script`: `latn` (amaldagi o'zbek lotin), `cyrl` (o'zbek kirill), `latn2027` (yangi lotin alifbosi).
- `origin`: `original` (lotin asl), `manual` (mutaxassis moslashtirgan), `auto` (avtomatik qoralama — talabaga ham,
  muharrirga ham ochiq aytiladi; muharrir ko'rib chiqib «moslashtirildi» deb belgilaydi).
- Aralashmaslik bazada ta'minlanadi: yozuv o'zgarmaydi; variant faqat lotin asl nusxaga bog'lanadi; mashq, test va yozma
  topshiriq faqat o'sha yozuvdagi mavzuga biriktiriladi; test savollari test yozuvida bo'ladi; kod har bir yozuvda alohida noyob.
- Talaba tanlovi cookie'da (`pilla_lg_script`); standart — interfeys tilidan (kirill interfeys → kirill, aks holda lotin).
  Taraqqiyot, urinishlar va xatolar yozuv bo'yicha alohida hisoblanadi; mavjud lotin taraqqiyoti o'zgarmaydi.
- AI mentor javobi (uz / uz-Cyrl interfeysida) tanlangan yozuvga o'giriladi va bu ochiq belgilanadi. Pullik provayder yoqilmagan.

## Admin imkoniyatlari

- Boshqaruv ro'yxati yozuv bo'yicha (`/linguistics/manage?script=cyrl|latn2027`); yangi mavzu, mashq, test va topshiriq
  tanlangan yozuvda yaratiladi; muharrirda yozuv, lotin asl nusxa havolasi va yangi alifbo maqomi ko'rsatiladi.
- Qamrov sahifasi (`/linguistics/manage/scripts`): har bir lotin mavzu uchun kirill va yangi lotin varianti bor-yo'qligi,
  holati (qoralama/nashr) va kelib chiqishi; yo'q bo'lsa — bir tugma bilan avtomatik qoralama (mavzu + mashqlar kaliti va izohi
  bilan + savolsiz test + yozma topshiriqlar). Nashr qilish — odatdagi Admin jarayoni.
- Import: `node scripts/linguistics-import.mts` — `content/linguistics/scripts/*.json`, `content/linguistics/variants/<script>/*.json`;
  `--auto cyrl|latn2027` — qolgan mavzular uchun avtomatik qoralama (yozuvga sezgir mavzular va L-01 bundan mustasno).

## Moslashtirilgan materiallar

| Yozuv | Alohida dastur | Qo'lda moslashtirilgan mavzular | Avtomatik qoralama (`--auto`) |
|---|---|---|---|
| Kirill | L-01K «Alifbo va yozuv» — 5 mavzu, 45 mashq | L-02-01, 02, 05; L-03-01, 02, 05; L-11-02, 04 — 8 mavzu, 58 mashq | 42 mavzu, 319 mashq |
| Yangi lotin | L-01Y «Yangi alifbo» — 6 mavzu, 54 mashq | xuddi shu 8 mavzu, 58 mashq | 42 mavzu, 319 mashq |
| Lotin | — (asl nusxa: 55 mavzu, 417 mashq; L-01 faqat lotinda) | — | — |

## Yangi alifbo maqomi

Qonun 2026-10-21 da imzolangan, 2027-04-22 dan kuchga kiradi. Harflar: oʻ→ö, gʻ→ğ, sh→ş, ch→ç. **Rasmiy imlo
qoidalari va harf nomlari hali e'lon qilinmagan** — L-01Y har bir mavzusi shu ogohlantirish bilan boshlanadi, interfeysda ham
ko'rsatiladi. Manbalar: gazeta.uz (2026-11-05, alifbo suhbati), uzdaily.uz, uzbektype.uz blogi.

## Mutaxassis tekshiruvi kerak (Claude tasdiqlamaydi)

Kirill harf nomlari; нг/ng qoidalari; ъ bo'g'inda; husnixat tavsiyalari; yangi alifboda ng maqomi, s+h dan keyingi tutuq
belgisi, ğarb va şahar/sahar juftliklari; IPA o'qilishlari. Barcha avtomatik qoralamalar — nashrdan oldin ko'rib chiqilishi kerak.

## Testlar

- PGlite: `supabase/tests/linguistic-scripts.test.ts` (8), `rls-defaults`, `linguistic-essays` (rollback tartibi).
- Unit: `apps/web/tests/unit/linguistics-scripts.test.ts` (12).
- Brauzer: `apps/web/tests/browser/linguistics-scripts.spec.ts` — uch yozuv alohida, kirill mavzuda lotin harfi yo'qligi,
  mashq javobi, alifbo dasturlari, yangi alifbo maqomi, axe, 390/360 px, urinishlar yozuv bo'yicha, kirill interfeys
  standarti, Admin qamrovi va avtomatik qoralama.

## Ziddiyat ogohlantirishi

`feat/l1-admin-content` `lg_save_lecture` (11 arg) va `lg_topics` ni qayta yaratadi. U birinchi merge qilinsa, bu migratsiya
o'sha imzolarga moslab qayta asoslanishi (rebase) kerak.
