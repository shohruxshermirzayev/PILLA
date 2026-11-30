# Lokalizatsiya va qulaylik

## 1. Tillar (CONFIRMED)

| Kod | Til | Holat |
|---|---|---|
| `uz` | O'zbek, lotin — asosiy | ✅ interfeysda |
| `uz-Cyrl` | O'zbek, kirill | ✅ Bosh sahifa (2026-11-30); manzil `/uz-Cyrl` |
| `ru` | Rus | ✅ |
| `en` | Ingliz | ✅ |

Interfeysning hamma qismi tarjima qilinadi: navigatsiya, formalar, xato va tekshiruv xabarlari, bildirishnomalar, chat, hisobotlar, panellar, bo'sh holatlar, dialoglar, email.

## 2. Qoidalar

| Qoida | Tavsif |
|---|---|
| Kodda qattiq matn yo'q | Har bir matn `messages/*.json` da; yig'ish tarjima tekshiruvidan boshlanadi |
| Bir vaqtda | Yangi matn barcha tillarga birga qo'shiladi |
| O'zbek kirill | Lotin matnidan transliteratsiya skripti bilan yaratiladi; istisnolar lug'ati; inson ko'rib chiqadi (D-33) |
| Server xatolari | Server kod qaytaradi, matnni interfeys tanlangan tilda ko'rsatadi |
| ICU formati | Rus tilidagi ko'plik shakllari |
| Apostroflar | `oʻ`/`gʻ` (U+02BB), tutuq (U+02BC); kiritishda barcha variantlar qabul qilinadi |
| Ta'lim materiallari | Tilga xos variantlari bo'lishi mumkin; mashina tarjimasi avtomatik tasdiqlangan manba bo'lmaydi |
| Manzil | Til prefiksi bilan; til almashganda foydalanuvchi o'sha sahifada qoladi |

### Transliteratsiya eslatmalari

Lotindan kirillga o'tkazishda kontekstga bog'liq holatlar bor: `e` so'z boshida `э`, `ye` → `е`, `yo` → `ё`, `yu` → `ю`, `ya` → `я`, `ts` → `ц` (faqat o'zlashma so'zlarda), `sh`, `ch`, `oʻ` → `ў`, `gʻ` → `ғ`, tutuq → `ъ`. Shu sababli skript qoidalar + istisnolar lug'ati bilan ishlaydi va natija ko'rib chiqiladi.

Amalga oshirilgan (2026-11-30):

| Qism | Qayerda |
|---|---|
| Qoidalar va istisno o'zaklar (`ssenariy` → `сценарий`, `stansiya` → `станция` va boshqalar), testlari bilan | [packages/shared/src/text/transliterate.ts](../packages/shared/src/text/transliterate.ts) |
| O'zlashma so'z qoidalari: unlidan keyingi `ts` + `i`+unli yoki `e` → `ц` (`innovatsion` → `инновацион`, `litsey` → `лицей`); `-ksiya` → `-кция`. O'zbekcha so'zlardagi `t`+`s` o'zgarmaydi (`oʻtsa` → `ўтса`) | o'sha fayl |
| Lotincha qoladigan so'zlar: `PILLA`, `AI`; o'zgarmas kalitlar (brend, shior, tillarning o'z nomlari) | [apps/web/scripts/uz-cyrl.mjs](../apps/web/scripts/uz-cyrl.mjs) |
| Inson ko'rib chiqib tuzatgan qiymatlar (avtomatik natijadan ustun) | [apps/web/messages/uz-Cyrl.overrides.json](../apps/web/messages/uz-Cyrl.overrides.json) |
| `uz-Cyrl.json` qo'lda tahrirlanmaydi: `pnpm i18n:cyrl` yaratadi; yig'ish fayl eskirgan bo'lsa to'xtaydi | [apps/web/scripts/i18n-check.mjs](../apps/web/scripts/i18n-check.mjs) |

Kirill matnini ona tili mutaxassisi ko'rib chiqishi kerak: avtomatik natija faqat Claude tomonidan ko'zdan kechirilgan ([BLOCKERS.md](../BLOCKERS.md) B-14).

## 3. Formatlar

| Narsa | uz / uz-Cyrl / ru | en |
|---|---|---|
| Sana | 29.11.2026 | 29 Nov 2026 |
| Son | 12 345,6 | 12,345.6 |
| Pul | 10 000 soʻm / 10 000 сўм / 10 000 сум | 10,000 UZS |
| Vaqt mintaqasi | Asia/Tashkent | Asia/Tashkent |

## 4. Qulaylik (WCAG 2.2 AA)

| Talab | Tekshiruv |
|---|---|
| Klaviatura bilan to'liq boshqarish, ko'rinadigan fokus | Qo'lda va E2E |
| Ekran o'quvchilar: to'g'ri `lang`, yorliqlar, muqobil matn | axe, VoiceOver |
| Kontrast: matn 4,5:1, yirik matn va belgilar 3:1 | Har bir token juftligi |
| Shrift o'lchamini sozlash; 200% kattalashtirishda buzilmaslik | Qo'lda |
| Yuqori kontrast rejimi | Mavzu sozlamasi |
| Video uchun taglavha va transkript | Kontent talabi |
| Formalar: yorliq, xato matni maydonga bog'langan | axe |
| Telefonda bosiladigan maydon ≥ 44 px (WCAG 2.2: 2.5.8 talabidan ham yuqori) | E2E |
| Harakatni kamaytirish va shaffoflikni kamaytirish sozlamalari | Qo'lda |
| Fokus yashirinmaydi (2.4.11), sudrash uchun muqobil (2.5.7) | Qo'lda |
