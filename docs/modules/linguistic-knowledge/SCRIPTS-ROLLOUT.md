# L moduli, uch yozuv — preview va asosiy lokal bazaga o'tkazish rejasi

Holat: 2026-12-06. Production'ga tegishli hech narsa yo'q. Har bir qadam egasining alohida ruxsati bilan.

## 1. Branch'lar va tartib

| Branch | Nima | Preview'ga nisbatan |
|---|---|---|
| `feat/admin-analytics` | D-75, migratsiya `20261209100000` | eski preview ustida, 6 commit |
| `feat/l1-admin-content` | D-76 (admin-analytics'ni o'z ichiga oladi), `20261210100000`, `20261210110000` | 14 commit; preview bilan faqat `CURRENT-STATE.md` ziddiyati |
| `feat/linguistics-click-targets` | nom — oddiy matn, ochish — tugma | preview ustida, 1 commit |
| `feat/linguistics-scripts` | uch yozuv (`20261211100000`), click-targets ustida | preview ustida, 2 commit — **l1 bilan mos emas** |
| `feat/linguistics-scripts-on-l1` | **tavsiya etilgan integratsiya:** scripts + l1 birlashtirilgan, migratsiya l1 ga moslashtirilgan | barcha yuqoridagilarni o'z ichiga oladi |

Tavsiya etilgan tartib: **`feat/linguistics-scripts-on-l1` ni bitta merge bilan preview'ga** (u l1, admin-analytics va
click-targets'ni ham olib kiradi). Alternativ — avval `feat/l1-admin-content`, keyin `feat/linguistics-scripts-on-l1`
(natija bir xil). `feat/linguistics-scripts` (asl) preview'ga **merge qilinmaydi** — l1 bilan migratsiyasi ishlamaydi.

## 2. Migratsiya ziddiyatlari va yechim

Fayl nomlari tartibi to'g'ri (`20261209` → `20261210` → `20261211`); l1 migratsiyalari o'zgartirilmadi. Faqat qo'llanmagan
o'z migratsiyam (`20261211100000`, faqat PGlite/iso'da bo'lgan) l1 ga moslashtirildi:

| Ziddiyat | Asl scripts migratsiyasida | Yechim |
|---|---|---|
| `lg_save_lecture` imzosi | 10 argumentli funksiyani ko'chiradi — l1 dan keyin u yo'q, migratsiya **yiqiladi** | 11 argumentli (`p_parent`) funksiya ko'chiriladi; o'ram `p_parent, p_script, p_variant_of, p_origin` |
| `lg_topics` | qayta yaratilganda l1 dagi `parent_id` va kichik mavzu tartibi **yo'qolardi** | `lg_topics(p_script)` l1 ustunlari va tartibi bilan |
| `private.lg_revision_content` | l1 dagi `position` istisnosi **yo'qolardi** (tartib o'zgarishi tarix yozib, ekspert belgisini o'chirardi) | `position` + yozuv ustunlari istisno |
| Kichik mavzu | ota mavzu boshqa yozuvda bo'lishi mumkin edi | trigger: ota mavzu shu yozuvda (`hint = parent`) |
| `lg_reorder` | bitta ro'yxatda turli yozuvlar aralashishi mumkin edi | tekshiruvli matn patch: guruhga `script` qo'shildi |
| `lg_restore_revision` | — | o'zgartirish kerak emas (pozitsion chaqiruv o'ramga mos keladi) |
| Rollback | l1 dan oldingi funksiyalarni tiklardi; test tarixini o'chirardi | l1 holatini tiklaydi; `lg_tests` tarixi saqlanadi; mavzu media'si bo'lsa ochiq xabar bilan to'xtaydi |

26 ta ziddiyatli fayl qo‘lda birlashtirildi (bo'limlar endi bazadan — `loadSectionCatalog`; yozuv filtri; kichik mavzular;
nom — oddiy matn). l1 ning yangi bo'limlar sahifalari ham «nom — oddiy matn, ochish — tugma» qoidasiga keltirildi.

## 3. Preview'ga merge qilishdan oldingi tekshiruvlar

- [x] PGlite: 843 o'tdi / 31 skip (`supabase`), shu jumladan scripts 9 test (yangi: kichik mavzu va tartib aralashmasligi).
- [x] Unit: 550. Lint: xato yo'q (1 eski ogohlantirish). i18n: 3160 kalit × 4 til.
- [x] Haqiqiy Supabase (iso stack, CLI 3.4.0): bo'sh bazaga barcha migratsiyalar `supabase db reset` bilan qo'llandi.
- [x] Haqiqiy Postgres'da scripts down → up: sxema bir xil (funksiyalar, huquqlar, ustunlar, indekslar).
- [ ] To'liq brauzer to'plami (iso) — natija hisobotda.
- [ ] GitHub CI (7 job) — integratsiya branch'i push qilingach.

## 4. Asosiy lokal bazaga o'tkazish (alohida ruxsat bilan)

Hozir asosiy bazada oxirgi migratsiya `20261208130000`. Qo'llanadiganlar: `20261209100000_admin_analytics`,
`20261210100000_linguistic_admin_content`, `20261210110000_linguistic_media`, `20261211100000_linguistic_scripts`.
Mavjud L kontenti (56 mavzu, 421 mashq) va talaba urinishlari `latn` sifatida saqlanadi.

1. **Zaxira** (majburiy): `uz.pilla.db-backup` qo'lda ishga tushiriladi yoki
   `docker exec supabase_db_pilla pg_dump -U postgres -Fc postgres > ~/PILLA-backups/<sana>-before-l1-scripts.dump`;
   zaxira hajmi va `pg_restore --list` bilan tekshiriladi.
2. Dev server (`:3000`) to'xtatiladi; `~/Dev/PILLA` preview'ning yangi commit'iga o'tkaziladi.
3. `cd ~/Dev/PILLA && supabase migration up --local` — to'rt migratsiya ketma-ket.
4. Tekshiruv: `select version from supabase_migrations.schema_migrations order by 1 desc limit 4`;
   `select script, count(*) from lg_lectures group by 1` → faqat `latn`, 56; `lg_sections` → 11.
5. Kontent importi (Admin seansi, `LG_IMPORT_USERNAME/PASSWORD`, avval `--dry-run`):
   `scripts` → `variants/cyrl` → `variants/latn2027` → ixtiyoriy `--auto cyrl`, `--auto latn2027`. Hammasi qoralama.
6. `pnpm install`, `.next` tozalash, dev server qayta ishga tushirish; §5 ro'yxati bo'yicha brauzer tekshiruvi.

**Rollback** (teskari tartibda, faqat kerak bo'lsa):
- `20261211100000_linguistic_scripts.down.sql` — kirill/yangi lotin kontenti va unga oid urinishlar o'chadi, lotin qoladi.
  Lotin bo'lmagan mavzuda rasm/fayl bo'lsa — to'xtaydi (avval Admin orqali o'chirish).
- `20261210110000_linguistic_media.down.sql` — **haqiqiy Supabase'da oxirgi qadamda yiqiladi** (storage bucket'ni SQL
  bilan o'chirish taqiqlangan). Bucket Storage API / Studio orqali o'chiriladi yoki bo'sh qoldiriladi.
- `20261210100000_linguistic_admin_content.down.sql`, `20261209100000_admin_analytics.down.sql`.
- Har bir rollback'dan keyin `schema_migrations` dan tegishli qator o'chiriladi.
- To'liq qaytish: 1-qadamdagi zaxiradan `pg_restore --clean`.

## 5. Preview'dan keyin — uch yozuvni alohida tekshirish ro'yxati

Har bir yozuv uchun talaba (uz va uz-Cyrl interfeysi), Admin, Expert; 1440 / 390 / 360 px.

**Lotin (`latn`)**
- [ ] Bosh sahifa, 11 bo'lim, mavzular ro'yxati, kichik mavzular daraxti — avvalgidek; eski taraqqiyot saqlangan.
- [ ] Mashq javobi, xatolar daftari, test, yozma topshiriq — lotin kontent; L-01 lotin alifbosi.
- [ ] Admin: ro'yxat «Lotin» tabida; tartib tugmalari; tarixdan tiklash; bo'limlar sahifasi.

**Kirill (`cyrl`)**
- [ ] Yozuv tanlash → «Кирилл»; L-01K 5 mavzu; L-02/L-03/L-11 dagi 8 mavzu; boshqalari «hali tayyor emas».
- [ ] Mavzu sarlavhasi, matn, «Ишланган мисол» — lotin harfisiz; `lang="uz-Cyrl"`.
- [ ] Mashq javobi kirillda; urinish faqat kirill natijalarida; lotin taraqqiyoti o'zgarmagan.
- [ ] uz-Cyrl interfeys birinchi kirishda kirillni tanlaydi.
- [ ] Admin: «Кирилл» tabi, qamrov sahifasi, avtomatik qoralama, «moslashtirildi» belgisi, lotin asl nusxa havolasi.

**Yangi lotin (`latn2027`)**
- [ ] Maqom ogohlantirishi (qonun sanalari, rasmiy imlo qoidalari hali yo'q) — yozuv tanlanganda va har bir L-01Y mavzusida.
- [ ] L-01Y 6 mavzu; 8 moslashtirilgan mavzu; ö, ğ, ş, ç to'g'ri ko'rinadi (shrift).
- [ ] Mashq javobi yangi lotinda; natijalar alohida.
- [ ] AI mentor javobi tanlangan yozuvda (pullik provayder yoqilmagan — soxta provayder belgisi bilan).

**Umumiy**
- [ ] Yozuvlar aralashmaydi: bir sahifada ikki yozuvdagi o'quv matni yo'q.
- [ ] axe, klaviatura (Tab/Enter), 360 px gorizontal aylanish yo'q.
- [ ] Admin monitoringi (`lg_admin_overview`) — barcha yozuvlar jamlangan (ma'lum cheklov, §6).

## 6. Hal qilinmagan pedagogik va imloviy masalalar

1. **Yangi alifbo rasmiy imlo qoidalari va harf nomlari e'lon qilinmagan** — L-01Y va 8 variant vaqtinchalik; qoidalar
   chiqqach qayta ko'rib chiqiladi.
2. Yangi alifboda `ng` maqomi (alohida harf yoki birikma), `s+h` dan keyingi tutuq belgisi (`isʼhol`?), `ğarb`,
   `şahar/sahar` kabi juftliklar.
3. Kirill: harf nomlari, `нг` qoidalari, `ъ` ning bo'g'indagi o'rni, husnixat tavsiyalari, IPA o'qilishlari.
4. 42 mavzuning avtomatik qoralamalari (har yozuvda) — mutaxassis ko'rigisiz nashr qilinmaydi.
5. Bo'lim nomlari interfeys tilida (bazadan): o'zbekcha lotin interfeysda kirill kontent tanlansa, bo'lim nomi lotinda
   qoladi. Mavzu ichidagi yorliq yozuvga moslashtirilgan; bo'lim nomlarini ham yozuvga moslash — qaror kerak.
6. Admin monitoringi barcha yozuvlarni jamlaydi (mavzu/mashq soni variantlarni ham sanaydi) — yozuv bo'yicha ajratish kerakmi.
7. Mavzu rasmlari va fayllari har bir yozuvdagi mavzuga alohida (lotin rasm kirill mavzuda ko'rinmaydi) — yozuvli
   jadval/rasm har yozuv uchun alohida yuklanadi.
8. Kichik mavzuning avtomatik qoralamasi ota mavzu qoralamasini ham yaratadi (agar u yo'q bo'lsa).
