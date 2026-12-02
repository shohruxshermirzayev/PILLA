# CHATGPT-HANDOFF — P moduli (Pedagogik kuzatuv)

**Yangilangan:** 2026-12-02 ~22:45. 15 soatlik avtonom rejim yakunlanish bosqichida.
**Belgilar:** ✅ haqiqiy, tekshirilgan · ⏳ jarayonda · 🔮 taxmin yoki reja.

## 1. Loyihaning joriy holati

- ✅ **Modul toʻliq ishlaydi:** talaba, baholovchi va Admin interfeyslari, 4 til.
- ✅ **Xavfsizlik:** ikki mustaqil tekshiruv topilmalari tuzatildi.
  - S1: talaba Storage'dan imzolangan havola ololmaydi.
  - S2: eski oyna yangi javoblarni oʻchirmaydi.
  - Shuningdek S3–S9.
- ✅ **UX:** tarmoq xatosida maʼlumot yoʻqolmaydi, accessibility yaxshilandi.
- ✅ **Migratsiyalar** faqat alohida sinov stekida (`pilla_iso`). Asosiy lokal va production bazaga tegilmagan (Q-1).
- ✅ **Pedagogik mazmun** — AI qoralamasi. Ekspert paketi yuborishga tayyor, lekin **yuborilmagan** (egasi yuboradi).
- ✅ **B-05 bloki** ishlaydi va kuchaytirilgan.
- ✅ **D-68** — shartli tasdiqlangan (egasi). Shart: TD-1.

## 2. Oxirgi commit va branch

| | |
|---|---|
| Branch | `feat/p-pedagogical-observation` |
| HEAD (lokal = remote) | `e745342` — uchinchi koʻrib chiqish (U-1…U-5) |
| Boshlangʻich (bu sessiya) | `55fc31d` |
| CI | Run 108 (`bfad441`) ✅; Run 105 ❌ (infratuzilma — `supabase start`, migratsiya Run 102 bilan bir xil); Run 109 (`e745342`) ✅ |
| `main`/`develop` merge, deploy, migratsiya qoʻllash | Yoʻq |

## 3. Oxirgi bajarilgan ish (✅)

1. **Xavfsizlik (migratsiya faylining oʻzi, chunki u hech qayerda qoʻllanmagan):**
   - `po_storage_download()` + `po_media_readable`: talabaga faqat `storage.object.get_authenticated`;
   - `answers_revision` + `po_save_observation(p_id, p_answers, p_position, p_revision)` (`hint: stale`), javoblar bazada tekshiriladi;
   - rozilik yoki B-05 belgisi eʼlon qilingan darsni arxivga oʻtkazadi;
   - qoralamada muqova rozilikni tozalaydi;
   - audit tafsiloti; B-05 videosi faqat Admin; 416 tuzatildi.
2. **UX:**
   - `resilient.ts` (server amali tashlansa forma yoʻqolmaydi);
   - `workspace.tsx`: reviziya, brauzer zaxirasi, try/finally, fokus, jim ekran oʻquvchi xabarlari;
   - sticky panel `top-16`; scroll-margin;
   - eʼlon tugmasi tayyor boʻlmaguncha faol emas;
   - tarjimalar.
3. **Ekspert paketi:**
   - `expert-review/open-questions.md` (26 savol × 7 band);
   - `docs/sources-review.md` (normativ hujjatlarning amaldagi holati: VMQ №187 eskirgan; amaldagi boshlangʻich ona tili DTS matni topilmadi);
   - README'da yuborish roʻyxati va xat qoralamasi.
4. **Hujjatlar:**
   - D-68 auditiga qayta tekshiruv;
   - testlar hisobotiga CI Run 99–102 va CI–lokal farqlari;
   - TD-1…TD-10, ish jurnali, Q-1 yangi xeshlar.

5. **Qayta audit (`fd6a138`):**
   - saqlash navbati (bir oynada soxta «stale» yoʻq);
   - bir martalik tiklash;
   - redirect qayta tashlanadi (`unstable_rethrow`);
   - yoʻqolgan javob serverda solishtiriladi;
   - zaxira `sessionStorage` da.
   - Mutatsion tekshiruv halol natijasi: «Orqaga» + Activity holati brauzerda takrorlanmadi.
6. **TD-2 (`dc74ab2`):** baholovchi navbati kursor bilan sahifalanadi, sarlavhada toʻliq son.
7. **Validatsiya (`dc74ab2`):** `po_map_valid` va `po_rubric_valid` Zod bilan tenglashtirildi (`po_text_ok`).

8. **Xato sahifasi va sarlavha (`bfad441`):** `observation/error.tsx` (Next 16 `retry`), baho bloki `h2`. Ekspert uchun `proposed-v2-changes.md`.
9. **Uchinchi koʻrib chiqish (`e745342`):**
   - U-1 — javobi yoʻqolgan saqlashdan keyin yozish. Brauzer testi soʻrovni serverga yetkazib javobni uzadi; mutatsion tekshiruvda tuzatishsiz yiqiladi.
   - U-2 — navbat unumdorligi.
   - U-3 — qatʼiy kursor.
   - U-4, U-5.

## 4. Hozirgi vazifa

Yakuniy CI va yakuniy hisobot. Qolgan ishlar egasining qaroriga bogʻliq (8-boʻlim).

## 5. Tugallanmagan ishlar

Claude mustaqil bajara oladigan ishlar tugadi. Qolganlari egasining qarori yoki tashqi maʼlumot talab qiladi:
- ekspert koʻrigi (paket tayyor) → mazmun tuzatishlari → Q-1;
- B-05 huquqiy qaror;
- TD-1, TD-9, TD-10 (infratuzilma, tarif);
- TD-4 (sinov davri maʼlumoti);
- O-1…O-9.

## 6. Muammolar

- **TD-1:** katta videoni sekin tarmoqda yuklash (300 s). Faqat Admin yuklashi; koʻrish xavfsizligiga taʼsir qilmaydi (tajriba bilan tekshirilgan).
- **TD-9:** P amallarida rate limiting yoʻq. Proksi darajasida tavsiya etiladi.
- **TD-10:** Admin va modul Experti hali imzolangan havola yarata oladi. Production'da gateway'da yopish tavsiya etiladi.
- **Normativ asos:** amaldagi boshlangʻich «Ona tili va oʻqish savodxonligi» DTS va dastur matni ochiq manbada topilmadi (E-13).

## 7. Qabul qilingan qarorlar (bu sessiyada)

| Qaror | Sabab | Rad etilgan alternativa |
|---|---|---|
| S1 — Storage amal nomi boʻyicha ruxsat | Imzolashni yopadi, D-68 (maxfiy kalitsiz) saqlanadi | Maxfiy kalit bilan oqim; faylni koʻchirish |
| S2 — `answers_revision` | `updated_at` joy saqlashda ham oʻzgaradi | Boʻlimlarni birlashtirish |
| Migratsiya faylining oʻzi tahrirlandi | Hech qayerda qoʻllanmagan; yaxlit audit | Qoʻshimcha migratsiya |
| Eʼlondan keyin muqovani Admin almashtirishi saqlandi | Ataylab qilingan imkoniyat; UI va qoʻllanmada ogohlantirish | Muqovani qotirish |
| Rate limiting — infratuzilma (TD-9) | Auth cheklagichi maxfiy kalit va har urinishda bazaga yozish talab qiladi | Auth cheklagichini ulash |
| Rubrika tavsiflaridagi ziddiyat tuzatildi | Ilova xatti-harakatiga moslash; ekspertga oʻzgarishlar jadvali | Ekspertgacha qoldirish |

## 8. Foydalanuvchi ruxsatini talab qiladiganlar

1. **Q-1:** migratsiyalarni asosiy lokal bazaga qoʻllash (ekspert koʻrigidan keyin; reja `migration-audit.md` §7).
2. Production baza va deploy; `main`/`develop` ga merge.
3. **B-05:** huquqiy qaror.
4. Ekspertni tanlash va paketni yuborish.
5. O-1…O-9 (`open-questions.md`, B guruhi).
6. **TD-1:** production yuklash usuli va tarif (pullik).
7. TD-9, TD-10: infratuzilma sozlamalari.
8. D-68 shartsiz tasdiq.
9. Yetim fayllarni avtomatik oʻchirish (TD-7).

## 9. Oxirgi test natijalari (✅ haqiqiy)

| Toʻplam | Natija | Qayerda |
|---|---|---|
| TypeScript, ESLint | 0 xato | lokal |
| i18n | 791 kalit × 4 til | lokal |
| Build | ✅ | lokal |
| Veb birlik | 269/269 | lokal |
| e2e | 49/49 | lokal |
| PGlite | 584 (+31 oʻtkazildi) | lokal |
| Haqiqiy Supabase | 615/615 | sinov steki |
| Integratsiya | 31/31 | sinov steki |
| Brauzer | 61 (+1 oʻtkazildi) | sinov steki |
| CI | Run 109 (`e745342`) ✅ | GitHub Actions |

## 10. Keyingi 5 ustuvor vazifa

1. Egasi: ekspert paketini yuborish (`docs/modules/pedagogical-observation/expert-review/`).
2. Egasi: B-05 huquqiy qaror; O-1…O-9.
3. Ekspert xulosasidan keyin: tuzatishlar (v1 seed yoki ilovada v2), testlar, Q-1 xeshlari, keyin Q-1 ruxsati.
4. Production oldidan: TD-1 (imzolangan TUS yuklash), TD-9 (gateway rate limiting), TD-10 (imzolash yoʻlini yopish).
5. Sinov davri: TD-4 zaruratini telefon ulushi boʻyicha baholash; baholovchilararo kelishuv (E-3, E-10).

## 11. ChatGPT tekshirishi kerak boʻlgan fayllar

- `supabase/migrations/20261202100000_pedagogical_observation.sql`:
  - `private.po_storage_download`, `private.po_media_readable`;
  - `public.po_save_observation`;
  - `po_set_lesson_consent`, `po_set_lesson_minors`, `po_attach_lesson_media`, `po_save_lesson`.
- `apps/web/src/components/observation/workspace.tsx`: reviziya, zaxira, `flush`, `submit`.
- `apps/web/src/components/observation/resilient.ts`, `review-form.tsx`, `manage-forms.tsx`.
- `apps/web/src/app/api/observation/lessons/[id]/[kind]/route.ts`, `apps/web/src/lib/observation/storage.ts`.
- `docs/modules/pedagogical-observation/expert-review/open-questions.md`, `docs/sources-review.md`.

## 12. Claude tavsiyasi

- **Ekspert paketini yuborish.** Egasi yuborishi uchun hammasi tayyor. Ekspert xulosasigacha Q-1 ni qoʻllamaslik maʼqul: tuzatishlar v1 seed'ga kiritiladi.
- **Production oldidan uchta infratuzilma qarori:**
  - TD-1 — imzolangan TUS yuklash;
  - TD-9 — gateway rate limiting;
  - TD-10 — Storage imzolash yoʻlini yopish.
- **Normativ asos:** amaldagi DTS matnini Taʼlim va ilm-fan vazirligi yoki RTM dan olish (E-13).
