# A moduli — Amaliyotga joriy qilish (pedagogik amaliyot va elektron portfolio)

**Holat (2026-12-05):** baza, server, talaba / rahbar / Admin interfeysi, baholash, tarjimalar va testlar tayyor.
Branch `feat/a-practice-portfolio`. Migratsiya PGlite va sinov stekida (`pilla_iso`) tekshirilgan. Production'ga hech narsa
qo'llanmagan. Ish jurnali: [../../A-MODULE-PROGRESS.md](../../A-MODULE-PROGRESS.md). Spetsifikatsiya: [SPEC.md](SPEC.md).

Sun'iy intellekt (AI) ulanmagan, modul usiz to'liq ishlaydi. Rasmiy baho faqat inson qarori: rahbar baholaydi, Admin tasdiqlaydi.

## Nima qiladi

| Kim | Imkoniyat |
|---|---|
| Talaba (biriktirilgan amaliyoti bor) | **Mening amaliyotlarim** (`/practice`). Ish maydoni (`/practice/[id]`) 9 bo'limdan iborat: umumiy ko'rinish, kundalik, darslar, topshiriqlar, fayllar, portfolio, yakuniy hisobot, baho, tarix. **Kundalik**: har bir kun uchun bitta yozuv (sana, joy, bajarilgan ishlar, kuzatishlar, natijalar, refleksiya). **Darslar**: kuzatilgan va o'tilgan darslar; o'tilgan darsga I modulidagi o'z rejasini bog'lash mumkin. **Topshiriqlar**: javob matni va fayllar. Qaytarilgan javob tarixda qoladi, tuzatish yangi urinish bo'lib yuboriladi. **Fayllar**: PDF, DOCX, PPTX, XLSX, PNG, JPEG; MP4 faqat Admin yoqsa. «O'quvchilar yuzi yoki ismi yo'q» belgisisiz fayl rahbarga ko'rinmaydi. **Portfolio**: o'z ishlari va boshqa modullarning tugallangan ishlari (P, I, L-1, L-2); tartibini o'zi belgilaydi. **Yakuniy hisobot**: 7 bo'lim, 3 tasi majburiy; har yuborishda o'zgarmas versiya saqlanadi. **Baho** faqat Admin tasdiqlagandan keyin ko'rinadi. **Tarix**, ma'lumotlarini JSON qilib yuklab olish, hisobotni chop etish yoki PDF qilish |
| Rahbar (Expert, `practice_portfolio` bo'yicha talabaga biriktirilgan) | **Tekshiruv navbati** (`/practice/review`): yuborilgan ishlar, eng eskisi birinchi. Har bir ishni tasdiqlaydi yoki sabab bilan qaytaradi; sabab majburiy va talabaga ko'rinadi. Izoh va tavsiya yozadi. O'quvchilar shaxsini oshkor qiladigan faylni yopadi; uni qayta ochish faqat Admin qo'lida. **Baholash**: 9 mezon, har biri 1–4 daraja; foiz vazn bo'yicha hisoblanadi. Har bir mezonga izoh, umumiy xulosa va tavsiya yoziladi; baho Admin tasdig'iga yuboriladi. **Statistika**: faqat o'z talabalari bo'yicha |
| Admin | **Boshqaruv** (`/practice/manage`): amaliyot davrlari, amaliyot joylari va fayl sozlamalari. Fayl sozlamalari: yuklashni yoqish, videoni yoqish, o'lcham va soni. Baholash mezonlari to'plamlari ham shu yerda: yangi versiya qoralamasi va ekspert xulosasi (kamida 40 belgi) bilan tasdiqlash; tasdiqlangan to'plam o'zgarmaydi. **Davr sahifasi**: holat o'tishlari (qoralama → ochiq → yopiq ⇄ ochiq → arxiv), topshiriqlar, biriktirish. Biriktirish bitta talaba (login) yoki butun guruh bo'yicha bo'ladi; joy, sinf, maktabdagi murabbiy va rahbar belgilanadi. **Bahoni tasdiqlash** yoki sabab bilan rahbarga qaytarish. Tasdiqlash sharti: yakuniy hisobot qabul qilingan bo'lishi; o'zi qo'ygan bahoni tasdiqlay olmaydi. Tasdiqdan keyin amaliyot «yakunlangan» bo'ladi. **Statistika** (`/practice/stats`): davr kesimida guruh va talaba bo'yicha; CSV eksport auditga yoziladi |

UI holatlari: qoralama, yuborilgan (tekshirilmoqda), qaytarilgan (sababi bilan), tasdiqlangan; baho uchun qo'shimcha «tasdiq kutilmoqda» va «yakunlangan». Har bir ro'yxatda bo'sh holat matni, har bir formada yuklanish, xato va muvaffaqiyat xabari bor. Barcha sahifalar 4 tilda (uz, uz-Cyrl, ru, en; `Practice` bo'limi, 614 kalit). 360 px kenglikda gorizontal aylanish yo'q. Dizayn tizimi P, I va L modullari bilan umumiy.

## Baholash

- Mezonlar (`practice-core`, 9 ta, vaznlar yig'indisi 100):

  | Mezon | Vazn |
  |---|---|
  | Amaliy ko'nikmalar | 15 |
  | Darsni rejalashtirish | 15 |
  | Sinfni boshqarish | 12 |
  | Pedagogik metodika | 15 |
  | O'quvchilar bilan ishlash | 12 |
  | Refleksiya | 10 |
  | Hujjatlar | 8 |
  | Topshiriqlarni o'z vaqtida bajarish | 5 |
  | Rahbarning yakuniy bahosi | 8 |

  Har bir mezonda 4 darajaning tavsifi bor (uz, ru, en).
- Boshlang'ich to'plam **AI qoralamasi** sifatida keladi. Kafedra ekspertlari ko'rib chiqib, xulosa yozib tasdiqlamaguncha ishlatilmaydi.
- Foiz = Σ(vazn × daraja / 4), ikki xona aniqlikda (bazada `pp_assessment_percent`, interfeysda xuddi shu formula). Biror mezon baholanmagan bo'lsa natija yo'q.
- Oqim: rahbar qoralama → yuboradi → Admin tasdiqlaydi yoki sabab bilan qaytaradi. Talaba bahoni, uning izohlarini va baho yozuvlarini tarixda ham, eksportda ham faqat tasdiqdan keyin ko'radi.

## AI tayyorgarligi

- `pp_ai_feedback` jadvali: AI fikri ish bilan bog'lanadi (kundalik, dars, javob, portfolio, hisobot). Yozish faqat server kaliti bilan, `official = false` (CHECK), yozuv o'zgarmaydi. Ish egasiga, rahbarga va Admin'ga ko'rinadi, qoralama ishga — faqat egasiga.
- AI hech qachon rasmiy baho bermaydi. Mezonlar to'plamida `source = 'ai_draft'` belgisi bor va ekspert xulosasisiz u ishlatilmaydi.
- Pulli AI xizmati yoqilmagan, kalitlar yo'q. Ulash uchun egasining qarori kerak: provayder, kalit, ma'lumotlarni yuborish shartlari.

## Xavfsizlik

- **RLS** barcha 17 `pp_` jadvalda. API rollariga faqat `SELECT`. Yozish 40 dan ortiq `SECURITY DEFINER` funksiya orqali (`search_path = ''`); xatolar kod bilan qaytadi, hamma yozuvda `revision` (optimistik qulf). Muhim amallar `audit_logs` ga, ish tarixi `pp_events` ga (faqat qo'shiladi) yoziladi.
- **Ko'rinish**:
  - talaba — faqat o'zi; qoralama davrlar yashirin;
  - rahbar — biriktirishda belgilangan va `practice_portfolio` bo'yicha biriktirilgan Expert; biriktirish bekor bo'lsa, kirish darhol yo'qoladi; qoralamalarni ko'rmaydi;
  - Admin — hammasini ko'radi;
  - begona foydalanuvchiga hamma sahifa «topilmadi», fayl — 404.
- **Fayllar** (L-2 bilan bir xil ishonch chegarasi):
  1. ruxsat oldindan tekshiriladi (`pp_can_upload`);
  2. server fayl imzosini (magic bytes), aniq o'lchamni va SHA-256 ni oqim davomida tekshiradi;
  3. Storage'ga faqat server yozadi;
  4. `pp_register_upload` faqat service_role uchun va yo'l talabaning o'ziga tegishliligini tekshiradi;
  5. `pp_add_file` talaba nomidan bajariladi.

  Xato bo'lsa yozilgan obyekt o'chiriladi. Yopilgan fayl qayta yuklanmaydi. Yuborilgan ishga biriktirilgan fayl o'chirilmaydi.
- **Mustaqil xavfsizlik ko'rigi**: topilmalar tuzatilgan va regressiya testlari bilan mustahkamlangan ([../../A-MODULE-PROGRESS.md](../../A-MODULE-PROGRESS.md)).
- **So'rovlar chegarasi**: saqlash 120/daq, ish oqimi 40/daq, yuklash 60/10 daq, yuklab olish 120/daq, eksport 10/daq.
- **CSV**: formula in'ektsiyasidan himoyalangan; eksport auditga yoziladi.

## Integratsiya

- **Hisob sahifasi**: modul kartochkasi `/practice` ga olib boradi.
- **Portfolio manbalari**: P (pedagogik kuzatish), I (innovatsion darslar), L-1 (lingvistik bilimlar), L-2 (loyihalar) — talabaning tugallangan ishlari; o'tilgan darsga I modulidagi reja bog'lanadi.
- **Rahbarlar**: umumiy `expert_assignments` jadvali orqali biriktiriladi (module `practice_portfolio`). Admin ularni mavjud «Expert biriktirish» sahifasida tayinlaydi.

## Testlar

| To'plam | Soni |
|---|---|
| `supabase/tests/practice-portfolio.test.ts` (PGlite va haqiqiy Supabase) | 54 |
| `apps/web/tests/unit/practice.test.ts` | 21 |
| `apps/web/tests/browser/practice.spec.ts` | 1 to'liq oqim: Admin → talaba → rahbar → Admin, begona foydalanuvchi, CSV, axe, 360 px × 4 til |

## Kutilayotgan (egasi qarori yoki tashqi)

- Boshlang'ich mezonlar to'plamini kafedra ekspertlari ko'rib chiqishi va tasdiqlashi.
- Fayl chegaralari va video siyosatini tasdiqlash. Hozir vaqtincha: hujjat 20 MB, video 50 MB va o'chiq, talabaga 100 ta fayl.
- AI provayderini ulash, agar kerak bo'lsa: kalit, shartnoma, ma'lumot siyosati.
- Production migratsiyasi va deploy — faqat egasi ruxsati bilan.
