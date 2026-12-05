# L moduli (2-qism) — Loyiha asosida mustaqil ta'lim (L-2, «Loyihalar»)

**Holat (2026-12-05):** talaba va Admin oqimlari, katalog, to'lov arxitekturasi va **sinov rejimidagi** to'lov tayyor. Branch `feat/project-learning`. Migratsiya sinov stekiga (`pilla_iso`) va egasining so'rovi bilan asosiy lokal bazaga qo'llangan ([migration-plan.md](migration-plan.md)); L-2 lokal `preview/p-i-local` ga birlashtirilgan (`localhost:3000`). Production'ga hech narsa qo'llanmagan.

**Haqiqiy to'lov ulanmagan.** Click va Payme kalitlari va merchant shartnomasi yo'q (B-09). Shuning uchun:
- haqiqiy pul operatsiyasi yo'q;
- sinov to'lovi faqat lokal muhitda ishlaydi va hamma joyda «SINOV REJIMI» deb belgilanadi;
- statistikada sinov to'lovi haqiqiy daromadga qo'shilmaydi.

## Nima qiladi

| Kim | Imkoniyat |
|---|---|
| Talaba (faol, `student` roli; Expert va Admin ham) | **Loyiha yaratadi** (`/projects/new`). Maydonlar: nom, yo'nalish (7 tur: metodik qo'llanma, elektron modul, dars ssenariysi, interaktiv material, o'quv resursi, tadqiqot loyihasi, tanlov ishi), qisqacha mazmun, tavsif va maqsad, katalogdan yuklab olishga ruxsat. **Fayl yuklaydi**: PDF, DOCX, PPTX, XLSX, PNG, JPEG; standart chegaralar — 20 MB va 20 ta fayl. **Hammualliflarni** foydalanuvchi nomi bilan taklif qiladi; har bir muallif o'z hissasini yozadi. **Litsenziya roziligi**: har bir faol muallif beradi. **Saqlaydi, tahrirlaydi va topshiradi.** Topshirish sharti: qisqacha mazmun, kamida bitta fayl va hamma mualliflarning roziligi. Ko'rib chiqilayotgan loyihani qaytarib oladi. **Admin izohini** ko'radi; izoh holat yonida, «O'zgartirish so'radi» ogohlantirishi bilan chiqadi. **Tuzatib qayta topshiradi**: o'zgarishlar izohini yozadi, yangi versiya yaratiladi. **Holatni kuzatadi**: qoralama → ko'rib chiqilmoqda → o'zgartirish so'raldi / tasdiqlandi / rad etildi. Versiyalar va tarix ko'rinadi. Hech qachon topshirilmagan loyihani o'chiradi. O'z loyihasini katalogdan olib tashlaydi |
| Hammuallif | Taklifni qabul qiladi yoki rad etadi. Qabul qilsa ishchi nusxani tahrirlaydi, fayl yuklaydi va rozilik beradi. Loyihadan chiqadi. Topshirishni faqat egasi bajaradi |
| Har qanday faol foydalanuvchi | **Katalog** (`/projects/catalog`): Admin tasdiqlagan loyihalar, nom yoki mazmun bo'yicha qidiruv va yo'nalish filtri. Ko'rish bepul. **Yuklab olish**: muallif ruxsat bergan loyiha — 10 000 so'm (buyurtma ochilgan paytdagi narx yoziladi). To'lovdan keyin shu loyihaning fayllari doimiy ochiq. **To'lovlar tarixi** (`/projects/payments`): faqat o'z buyurtmalari |
| Admin | **Moderatsiya** (`/projects/manage`): topshirilgan hamma loyihalar. Qidiruv nom yoki muallif bo'yicha; holat filtri; saralash — navbat, so'nggi topshirilgan, so'nggi o'zgargan, nom. Loyiha sahifasida topshirilgan versiya, fayllari (yuklab olish bilan), mualliflar, versiyalar va tarix bor. **Qaror**: tasdiqlash (katalogga chiqadi), o'zgartirishga qaytarish yoki rad etish. Qaytarish va rad etishda izoh majburiy. O'zi muallif bo'lgan loyihaga qaror chiqara olmaydi. Katalogdan olib tashlaydi yoki qaytaradi. **Statistika** (`/projects/stats`): loyihalar (jami, holat va yo'nalish kesimida), mualliflar, katalogdagi loyiha mualliflari, yuklab olishlar, qarorlar. To'lovlar haqiqiy va sinov bo'yicha alohida: daromad, qaytarilgan, xaridorlar, huquqlar, rad etilgan urinishlar, so'nggi buyurtmalar |

Barcha sahifalar 4 tilda (uz, uz-Cyrl, ru, en; `Projects` bo'limi, kalitlar to'liq), kompyuter va telefonda ishlaydi. 360 px kenglikda gorizontal aylanish yo'q (brauzer testida tekshiriladi). Mavjud dizayn tizimi ishlatilgan: I moduli komponentlari va tokenlar.

## To'lov tizimi — holat

| Qism | Holat |
|---|---|
| Holatlar | `pending → paid / failed / cancelled`; `paid → refunded`. `paid` ga faqat server o'tkazadi |
| Buyurtma | `pj_create_order`. Takrorlanishdan himoya kaliti forma bilan keladi: ikki marta bosish ikki buyurtma ochmaydi. Bir loyihaga bir vaqtda bitta ochiq buyurtma. Bepul huquq bo'lsa (muallif, Admin) yoki huquq allaqachon bor bo'lsa, buyurtma ochilmaydi |
| Tasdiqlash | `private.pj_apply_payment`, chaqiruvchilari faqat `service_role`: `pj_payment_confirm` (Click, Payme), `pj_test_payment_complete` (sinov). Provayder, summa va holat tekshiriladi. `(provider, provider_txn_id)` yagona: bitta to'lovni ikkinchi buyurtmaga ishlatib bo'lmaydi. Rad etilgan urinish `pj_payment_events` ga yoziladi |
| Huquq | `pj_entitlements`: buyurtmaga bitta, foydalanuvchi + loyiha juftligiga bitta faol huquq. Qaytarishda (`pj_payment_refund`) huquq bekor qilinadi |
| Yuklab olish | `pj_file_for_download` huquqni tekshiradi (muallif / Admin / biriktirilgan Expert / to'lov) va har bir yuklab olishni yozadi. To'lov kerak bo'lsa javob 402. Fayl foydalanuvchi tokeni bilan Storage'dan oqim sifatida beriladi (Storage RLS — ikkinchi tekshiruv) |
| Sinov rejimi | **Uch qulf**: (1) muhitda `PAYMENTS_TEST_MODE=on`; (2) `SUPABASE_URL` lokal manzil (`127.0.0.1`/`localhost`); (3) bazada `payments_test_mode` — uni faqat `service_role` yoqadi (`pj_set_payment_test_mode`), standart holatda o'chiq. Sinov buyurtmasi `is_test` deb belgilanadi. Sinov huquqi faqat sinov rejimi yoqilgan paytda kuchda. To'lov sahifasida «SINOV REJIMI — haqiqiy pul yechilmaydi» banneri chiqadi |
| Click, Payme | Arxitektura tayyor: `src/lib/projects/payments.ts` (provayder ro'yxati, `configured: false`) va bazada `pj_payment_confirm`. Hisob-faktura, imzo tekshiruvi (webhook) va holat so'rash adapterlari **yozilmagan**: kalitlar va hujjatlar yo'q. Baza ular uchun buyurtma ochmaydi (BR-26) |
| Admin vositalari | To'lov statistikasi va so'nggi buyurtmalar bor. `/projects/payments` da Admin barcha buyurtmalarni ko'radi va **faqat sinov** buyurtmasini qaytaradi: «Qaytarish (sinov)» → `pj_refund_test_order` (migratsiya `20261207140000_project_refund_admin.sql`; `payments.read` + `projects.moderate`; faqat `is_test` va `paid`, aks holda `PL002` `real`/`status`; hodisa va auditda bajaruvchi, `is_test: true`; veb qulfi — `testPaymentsAllowed()`). Haqiqiy to'lovni qaytarish faqat provayder orqali (`pj_payment_refund`, `service_role`); provayder ulanmagan — interfeysda faqat izoh, amal yo'q. Tungi solishtirish yo'q (provayder kerak) |

Haqiqiy to'lovni yoqish uchun egasidan kerak (PAYMENT_ARCHITECTURE §6):
1. Click va/yoki Payme merchant shartnomasi va kalitlari (B-09).
2. Fiskal chek talablari.
3. Ommaviy oferta va qaytarish shartlari (huquqshunos).
4. Mualliflar bilan litsenziya shartlari: hozirgi rozilik matni qoralama `draft-1`.
5. Sinov muhitida haqiqiy kichik to'lov.

Undan keyin adapterlar, webhook manzili, tungi solishtirish va qaytarish interfeysi yoziladi.

## Xavfsizlik

- **RLS** barcha 15 `pj_` jadvalda yoqilgan. API rollarida jadvalga yozish huquqi yo'q. Yozish faqat `SECURITY DEFINER` funksiyalar orqali (`search_path = ''`), har biri auditda (`projects.*`). `anon` uchun bitta ham funksiya yo'q.
- **Ko'rinish**:
  - loyihani ko'radi: muallif, Admin (faqat topshirilgan loyiha), biriktirilgan Expert (o'sha loyiha);
  - katalog: faqat tasdiqlangan va e'lon qilingan versiya;
  - begona foydalanuvchi ish maydonini va moderatsiya sahifalarini ochganda «topilmadi» chiqadi.
- **Avvalgi qoralamadagi 3 topilma tuzatilgan va testlangan**:
  - chiqarilgan hammuallif boshqa ko'rmaydi;
  - Admin hech qachon topshirilmagan qoralamani ko'rmaydi;
  - taklif qilingan, lekin roli yo'q foydalanuvchi ko'rmaydi.
- **Fayl yuklash.** Ishonch chegarasi — server:
  1. ruxsat yuklashdan oldin so'raladi (`pj_can_upload`);
  2. oqim davomida birinchi baytlar (fayl imzosi), aniq o'lcham va SHA-256 tekshiriladi;
  3. fayl Storage'ga **faqat server nomidan** yoziladi — foydalanuvchi nomidan yozish siyosati yo'q;
  4. tekshirilgan xesh, tur va o'lcham `pj_register_upload` (`service_role`) bilan qayd etiladi;
  5. `pj_add_file` ularni mijozdan emas, shu yozuvdan oladi.

  Fayl nomining kengaytmasi turga mos bo'lishi shart: server, funksiya va jadval cheklovi uchalasi tekshiradi — `virus.exe` PDF sifatida o'tmaydi. Boshqa sayt so'rovlari, HTML, SVG va bajariluvchi turlar rad etiladi. Bucket yopiq va MIME ro'yxati bilan cheklangan. Bu chegara avtomatik xavfsizlik ko'rigidan keyin qayta qurilgan.
- **Yuklab olish.** Huquq bazada tekshiriladi, keyin Storage RLS ham tekshiradi. Javobda `Content-Disposition: attachment`, `nosniff`, `no-store`, `Cross-Origin-Resource-Policy: same-origin` bor.
- **To'lov holatini soxtalashtirib bo'lmaydi.** Brauzerdan kelgan «to'landi» ma'lumotiga ishonilmaydi. Natijani faqat maxfiy kalitli server yozadi, buyurtma egasi seansdan olinadi va bazada solishtiriladi. So'rovlar soni cheklangan: tahrirlash, yuklash, yuklab olish va to'lov uchun alohida chegaralar.
- **Maxfiy kalitlar.** Maxfiy kalit faqat serverda (`server-only`), brauzerga chiqmaydi. `.env.example` da faqat nomlar bor.

## Arxitektura

**Migratsiya:** `supabase/migrations/20261205130000_project_learning.sql`. Orqaga qaytarish: `supabase/rollback/20261205130000_project_learning.down.sql`. Bucket'da fayl bo'lsa rollback to'xtaydi.

| Qism | Tarkibi |
|---|---|
| Jadvallar (`public`, RLS) | `pj_projects`, `pj_members`, `pj_license_consents`, `pj_files`, `pj_versions`, `pj_version_files`, `pj_version_authors`, `pj_events`, `pj_downloads`, `pj_evaluations`, `pj_competitions`, `pj_competition_entries`, `pj_orders`, `pj_payment_events`, `pj_entitlements` |
| `private` | `pj_settings` (bitta qator: yuklash, chegaralar, shartlar versiyasi, narx 10 000, sinov rejimi), `pj_uploads` (server qayd etgan yuklashlar) |
| Funksiyalar | 43 ta `public.pj_*` (shu jumladan `20261207140000` dagi `pj_refund_test_order`), ulardan 5 tasi faqat `service_role` uchun: to'lovni tasdiqlash, sinov to'lovi, qaytarish, sinov rejimi, yuklashni qayd etish. 22 ta `private.pj_*` yordamchi. Xato kodlari: `PL001` (topilmadi yoki ruxsat yo'q), `PL002` + hint (holat), `PL003` (o'z loyihasi), `22023` + hint (maydon) |
| Storage | `project-files` yopiq bucket. Yo'l: `<loyiha>/<fayl>.<kengaytma>`. Siyosatlar faqat o'qish va o'chirish uchun (foydalanuvchi nomidan) |
| Veb | `/projects`, `/projects/new`, `/projects/[id]`, `/projects/catalog`, `/projects/catalog/[id]`, `/projects/checkout/[orderId]`, `/projects/payments`, `/projects/manage`, `/projects/manage/[id]` (Admin va biriktirilgan Expert: baholash va himoya), `/projects/competitions`, `/projects/competitions/[id]`, `/projects/stats`. API: `POST /api/projects/[id]/files`, `GET /api/projects/files/[fileId]`. Kod: `apps/web/src/lib/projects/`, `src/components/projects/`, `src/app/[locale]/(app)/projects/` |

Tanlovlar: Admin `/projects/competitions` da yaratadi, tahrirlaydi, holatini o'zgartiradi (qoralama → qabul ochiq → yopiq → natijalar e'lon qilingan; qatnashchisiz ochiq tanlov qoralamaga qaytadi), yopiq tanlovda o'rin (1–3) va mukofot belgilaydi. Talaba katalogdagi o'z loyihasini qabul ochiq va muddat ichida qatnashtiradi, voz kechadi; natija e'lon qilingach tanlov va katalog sahifasida ko'rinadi. Baholash va himoya: `/projects/manage/[id]` da Admin yoki biriktirilgan Expert (Expert uchun `/projects` da «Ko'rib chiqish uchun» ro'yxati) xulosa (o'tdi / qayta ishlash kerak), izoh va ixtiyoriy himoya sanasini kiritadi; o'z loyihasi — `PL003`. Xulosa inson tomonidan beriladi, sun'iy intellekt baholamaydi; mualliflar xulosani ish maydonida ko'radi.

## Testlar

| To'plam | Fayl | Natija (lokal, 2026-12-05) |
|---|---|---|
| Baza (PGlite) | `supabase/tests/project-learning.test.ts` (L-2: 31) + butun to'plam | 677 o'tdi, 31 o'tkazildi (faqat haqiqiy Supabase'da), 0 yiqildi |
| RLS va huquqlar | `supabase/tests/rls-defaults.test.ts` | aniq ro'yxat bilan solishtirish (yangi funksiya va jadvallar kiritilgan) |
| Veb birlik | `apps/web/tests/unit/projects.test.ts` (28), `env.test.ts` | butun to'plam: 398 o'tdi |
| Veb e2e (yig'ilgan server) | `apps/web/tests/e2e/projects-files.e2e.test.ts` (5) | butun to'plam: 61 o'tdi |
| Brauzer (haqiqiy Supabase, Chrome) | `apps/web/tests/browser/projects.spec.ts` | o'tdi (lokal va CI). Qamrov: talaba → hammuallif → Admin (qaytarish, tasdiqlash) → katalog → muvaffaqiyatsiz va muvaffaqiyatli sinov to'lovi → yuklab olish (402/401/200, baytma-bayt mos) → to'lovlar tarixi → statistika; begona foydalanuvchiga «topilmadi»; axe; 360 px × 4 til |
| Haqiqiy Supabase (CI) | baza testlari butun to'plam | 708 o'tdi (CI run 189); CI chegarasi 708 |
| Brauzer, butun to'plam | `apps/web/tests/browser/*` | lokal va CI (run 189): 95 o'tdi, 1 o'tkazildi (oldindan bor katta video testi); CI chegarasi 95 |
| Migratsiya repetitsiyasi | asosiy baza nusxasida | qo'llash, rollback (sxema va qatorlar farqi 0), qayta qo'llash — xatosiz |

### Matn maydonlari va gidratatsiya (2026-12-05)

Sahifa ochilishi bilan (React gidratatsiyasi tugamasdan) `textarea` ga yozilgan matn yo'qolardi yoki eski matn bilan qo'shilib ketardi: React gidratatsiyada `textarea` qiymatini qayta o'rnatadi. Protsessor 8 marta sekinlashtirilganda 5 urinishdan 5 tasida takrorlandi. `input` maydonlarida bu muammo yo'q (10 dan 0). Tuzatish: L-2 ning hamma matn maydonlari gidratatsiya tugaguncha faqat o'qiladi (`components/projects/forms.tsx`, `Textarea`). Brauzer testi «sekin qurilmada sahifa ochilishi bilan yozilgan matn buzilmaydi» tuzatishsiz yiqiladi (CI dagi belgining aynan o'zi), tuzatish bilan o'tadi.

Xuddi shu muammo P, I, L-1, Admin va portfolio formalaridagi `textarea` larda ham bor. CI dagi `observation.spec.ts:994` yiqilishi (run 188 va 192) shundan. Ular boshqa modullar kodi — egasining ruxsatisiz tuzatilmagan.

## Ochiq masalalar

Egasining qarori yoki tashqi ma'lumot kerak:
- Click va Payme kalitlari, merchant shartnomasi, fiskal chek, oferta va qaytarish shartlari.
- Litsenziya roziligi matni: hozir qoralama (`draft-1`), huquqshunos tasdig'i kerak.
- Narxni o'zgartirish interfeysi yo'q: narx bazadagi sozlama, standart 10 000.

Keyingi bosqich (PJ-2):
- haqiqiy to'lovni qaytarish (provayder adapteri ulangach);
- tungi solishtirish.
