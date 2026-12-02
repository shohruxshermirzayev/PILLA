# CHATGPT-HANDOFF — P moduli (Pedagogik kuzatuv)

**Yangilangan:** 2026-12-02 19:50 (lokal vaqt). 15 soatlik avtonom rejim davom etmoqda.
**Belgilar:** ✅ haqiqiy, tekshirilgan · ⏳ jarayonda · 🔮 taxmin yoki reja.

## 1. Loyihaning joriy holati

- ✅ P moduli toʻliq ishlaydi.
  - Talaba: kutubxona, video, vaqt belgili qaydlar, 13 boʻlimli xarita, avtosaqlash, topshirish, natijalar, tarix.
  - Baholovchi: rubrika, qaytarish.
  - Admin: darslar, video, rozilik, versiyalar, statistika.
  - 4 til.
- ✅ Migratsiyalar faqat alohida sinov stekida (`pilla_iso`) qoʻllangan. Asosiy lokal va production bazaga tegilmagan (Q-1).
- ✅ Pedagogik mazmun — AI qoralamasi. Ekspert koʻrmagan; ekspert xulosasisiz tasdiqlash bazada rad etiladi.
- ✅ B-05 bloki ishlaydi: voyaga yetmaganlar koʻrinishi aniq `false` boʻlmaguncha eʼlon yoʻq.
- ✅ D-68 (video server orqali) — egasi **shartli tasdiqladi** (2026-12-02). Shart: TD-1.
- ⏳ Ikki mustaqil tekshiruv topilmalari tuzatilmoqda (pastda).

## 2. Oxirgi commit va branch

| | |
|---|---|
| Branch | `feat/p-pedagogical-observation` |
| HEAD (lokal = remote) | `f62b1b2` — docs(ai-supervisor): holat fayllari |
| Undan oldingi | `55fc31d` — Q-1 auditi, D-68 auditi, ekspert paketi, D-69 (CI Run 99 ✅) |
| Commit qilinmagan (⏳) | 4 hujjat (D-68 auditi, Q-1 auditi, `tech-debt.md`, `resumable-upload-design.md`); migratsiya, rollback va 2 test fayli (xavfsizlik tuzatishlari, **hali test qilinmagan**) |
| `main`/`develop` merge, deploy | Yoʻq |

## 3. Oxirgi bajarilgan ish (✅)

1. **Repo auditi:** lokal = remote, CI Run 99 yashil.
2. **Holat fayllari:** `docs/ai-supervisor/` (shu papka) yaratildi va push qilindi.
3. **Tajriba 1 (sinov steki):** yuklash 5 MB dan keyin uzilsa:
   - `storage.objects` da 0 qator;
   - diskda fayl yoʻq.
   - Xulosa: TD-1 koʻrish xavfsizligiga taʼsir qilmaydi.
4. **Tajriba 2 (sinov steki, vaqtinchalik `zz-probe` bucket, keyin tozalandi):**
   - oddiy foydalanuvchi tokeni bilan `POST /storage/v1/object/sign` → **10 yillik imzolangan havola berildi**;
   - Storage amal nomlari aniqlandi: yuklab olish `storage.object.get_authenticated`, imzolash `storage.object.sign`.
5. **Hujjatlar:**
   - D-68 auditiga «shartli tasdiqlangan» holati va «yuklash koʻrishga taʼsir qilmaydi» boʻlimi;
   - Q-1 tayyorlik roʻyxati, zaxira, qoʻllash va rollback rejasi (Supabase CLI 3.4 buyruqlari tekshirilgan);
   - texnik qarzlar roʻyxati (TD-1…TD-8);
   - resumable upload texnik loyihasi (kod yozilmagan, egasi koʻrsatmasi boʻyicha).

## 4. Hozirgi vazifa (⏳)

Kod va xavfsizlik tekshiruvi topilmalarini tuzatish. Migratsiya faylining oʻzi oʻzgartiriladi: u hali hech bir asosiy bazaga qoʻllanmagan.

| Kod | Muammo | Tuzatish | Holat |
|---|---|---|---|
| S1 | Talaba oʻz tokeni bilan muddatsiz imzolangan havola oladi; rozilik bekor qilingach yoki B-05 belgilangach ham ishlaydi | Storage siyosati: talabaga faqat yuklab olish amali (`private.po_storage_download()`) | SQL yozildi, test ⏳ |
| S2 | Ikki oyna yoki qurilma: eski nusxa yangi javoblarni oʻchiradi | `answers_revision`; `po_save_observation(..., p_revision)` mos kelmasa PL002 (`hint: stale`) | SQL yozildi; ilova va UI ⏳ |
| S3 | Rozilik yoki B-05 belgisi oʻzgarsa, bir marta eʼlon qilingan dars qoralamaga qaytardi | `first_published_at` boʻlsa — arxiv | SQL yozildi |
| S4 | Qoralamada muqova almashsa rozilik qayta soʻralmasdi | Muqova ham rozilik va B-05 belgisini tozalaydi (qoralamada) | SQL yozildi |
| S5 | Javoblar bazada tekshirilmasdi (toʻgʻridan-toʻgʻri API) | Boʻlim kodlari, shakl, baholar, matn ≤ 5000 | SQL yozildi |
| S7 | `po.lesson_updated` auditida tafsilot yoʻq | Oʻzgargan maydonlar roʻyxati | SQL yozildi |
| S9 | Modul Experti B-05 «koʻrinadi» videosini oʻqiy olardi | Faqat Admin | SQL yozildi |
| S8, L1 | 416 javobi sarlavhalari; 5000 belgidan uzun matn jimgina kesiladi | — | ⏳ |

Undan keyin — UX tekshiruvi topilmalari (A1–D19), toʻliq roʻyxat: `CURRENT-STATE.md`.

## 5. Tugallanmagan ishlar

- ⏳ S1–S9 testlari: PGlite, keyin sinov stekida haqiqiy Supabase.
- ⏳ S2 ilova qismi: server action va UI (`stale` holati).
- ⏳ UX topilmalari:
  - tarmoq xatosida avtosaqlash qotib qoladi;
  - saqlash holati sarlavha ostida qoladi;
  - qayd qoralamasi himoyalanmagan;
  - baholovchi xatoda izohlarini yoʻqotadi;
  - accessibility, 360 px, tarjimalar.
- ⏳ Pedagogik manbalar tadqiqoti (fon agenti ishlamoqda).
- ⏳ Ochiq savollarning 7 maydonli roʻyxati (ekspert uchun), `work-log.md`.
- ⏳ Toʻliq regressiya, commit, push, CI.

## 6. Muammolar

- 🔮 **Rate limiting.** P amallarida soʻrovlar sonini cheklash yoʻq.
  - Qator oʻsishi chegaralangan: 300 qayd, 50 urinish, 200 KB javob.
  - Loyihadagi cheklagich (`lib/auth/rate-limit.ts`, auth moduli) maxfiy kalit va har urinishda bazaga yozish talab qiladi. Shuning uchun avtosaqlashga qoʻllanmadi.
  - Tavsiya: proksi darajasida cheklash (texnik qarz TD-9, yoziladi).
- **TD-1:** katta videoni sekin tarmoqda yuklash (300 s).
- **Imzolangan havola qolgan Editor'larda.** Modul Experti va Admin hali ham imzolangan havola yarata oladi (ishonchli xodimlar).
  - Production tavsiyasi: `/storage/v1/object/sign/observation-media/*` ni gateway'da yopish yoki Supabase API'ni faqat serverga ochish.

## 7. Qabul qilingan qarorlar (bu sessiyada)

| Qaror | Sabab | Rad etilgan alternativa |
|---|---|---|
| S1 — operatsiya boʻyicha ruxsat (`storage.operation`) | Imzolashni yopadi, D-68 dizayni (maxfiy kalitsiz) saqlanadi | Video yoʻlini maxfiy kalit bilan oqimlash (D-68 tamoyilini buzadi); rozilik bekor qilinganda faylni koʻchirish (eʼlon davomida berilgan havolalarni yopmaydi) |
| S2 — reviziya raqami (`answers_revision`) | `updated_at` joy saqlashda ham oʻzgaradi va notoʻgʻri ziddiyat beradi | Faqat oʻzgargan boʻlimlarni birlashtirish (bir boʻlim ichida baribir yoʻqotish) |
| S4 — eʼlondan keyin muqovani Admin almashtirishi saqlandi (ogohlantirish bilan) | Ataylab qilingan imkoniyat; talabalar ishini buzmaydi | Muqovani qotirish; rozilikni tozalab darsni yopish |
| Rate limiting — infratuzilma darajasida | Avtosaqlash yukini ikki baravar oshirmaslik; boshqa modulga tegmaslik | Auth modulidagi cheklagich |
| Migratsiya faylini tahrirlash (yangi migratsiya emas) | Fayl hech bir asosiy bazaga qoʻllanmagan (Q-1) | Qoʻshimcha migratsiya fayli |

## 8. Foydalanuvchi ruxsatini talab qiladiganlar

1. Q-1: migratsiyalarni asosiy lokal bazaga qoʻllash (ekspert koʻrigidan keyin).
2. Production baza va deploy; `main`/`develop` ga merge.
3. B-05 huquqiy qaror.
4. Ekspertni tanlash va paketni yuborish (Claude yubormaydi, ekspert nomini toʻqimaydi).
5. Metodika ochiq savollari O-1…O-9.
6. TD-1: production yuklash usuli va Supabase tarifi (pullik).
7. D-68 ni shartsiz tasdiqlash.
8. Yetim fayllarni avtomatik oʻchirish (TD-7) — fayl oʻchirish amali.

## 9. Oxirgi test natijalari

| Toʻplam | Natija | Qayerda |
|---|---|---|
| CI Run 99 | ✅ muvaffaqiyatli | `55fc31d` |
| Birlik / e2e / PGlite / haqiqiy Supabase / integratsiya / brauzer | ✅ 264 / 49 / 579 (+31 oʻtkazildi) / 610 / 31 / 61 (+1 oʻtkazildi) | `76f3910`, lokal |
| Joriy oʻzgarishlar (S1–S9) | ⏳ **hali ishga tushirilmagan** | — |

## 10. Keyingi 5 ustuvor vazifa

1. S1–S9: PGlite testlari (yangi testlar: imzolash rad etiladi, eski reviziya rad etiladi, notoʻgʻri javoblar, arxiv, muqova), keyin sinov stekiga qayta qoʻllash va haqiqiy Supabase testlari.
2. S2 ilova qismi va UX A1–A6 (maʼlumot yoʻqotmaslik).
3. Accessibility va 360 px (B7–B12, C13), tarjimalar.
4. Ochiq savollar hujjati (7 maydon) va rasmiy manbalar bilan metodika tekshiruvi.
5. Toʻliq regressiya → commit → push → CI → holat fayllari.

## 11. ChatGPT tekshirishi kerak boʻlgan fayllar

- `supabase/migrations/20261202100000_pedagogical_observation.sql`:
  - `private.po_storage_download`, `private.po_media_readable` (S1, S9);
  - `public.po_save_observation` (S2, S5);
  - `po_set_lesson_consent`, `po_set_lesson_minors` (S3);
  - `po_attach_lesson_media` (S4);
  - `po_save_lesson` audit (S7).
- `supabase/tests/pedagogical-observation.test.ts`: `save` va `download` yordamchilari.
- `apps/web/src/lib/observation/storage.ts`, `apps/web/src/app/api/observation/**`.
- `docs/modules/pedagogical-observation/docs/{d68-security-audit,migration-audit,tech-debt,resumable-upload-design}.md`.

## 12. Claude tavsiyasi

- **S1 eng muhim tuzatish:** u B-05 va rozilik kafolatini toʻldiradi. Production'da qoʻshimcha ravishda Storage imzolash yoʻlini gateway'da yopish tavsiya etiladi.
- **Q-1:** ekspert koʻrigi va shu tuzatishlardan keyin qoʻllash maʼqul. Qoʻllashdan oldin `migration-audit.md` §7 dagi xeshlar yangilanadi.
