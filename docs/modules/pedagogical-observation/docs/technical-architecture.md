# P moduli — texnik arxitektura

Modul mavjud stek ichida qurilgan: Next.js 16 (App Router, `cacheComponents`), next-intl (4 til), Supabase (Postgres, Auth, Storage). Yangi xizmat, rol yoki tashqi kutubxona qoʻshilmagan. Boshqa toʻrt modul va Portfolio kodiga tegilmagan; umumiy fayllardan faqat hisob sahifasidagi modul kartasi (havola), CSP (`media-src`) va tarjima fayllari oʻzgargan.

## 1. Asosiy tamoyil: himoya bazada

- Jadvallarda faqat **SELECT** siyosatlari (RLS). Har bir yozish — `SECURITY DEFINER` funksiya (`set search_path = ''`), u ruxsat, holat qoidasi va tuzilmani tekshiradi hamda auditga yozadi (`private.audit`).
- Veb-ilova bazaga **foydalanuvchining oʻz seansi** bilan murojaat qiladi (maxfiy kalit ishlatilmaydi). Server kodidagi tekshiruvlar foydalanuvchiga xatoni oldindan koʻrsatish uchun; himoya ularga tayanmaydi.
- Xato kodlari: `PL001` — topilmadi yoki ruxsat yoʻq (bir xil javob, maʼlumot oshkor qilinmaydi), `PL002` — holat mos emas, `22023` — notoʻgʻri qiymat. Interfeys kodni tarjima qiladi; sabab matni foydalanuvchiga chiqmaydi.

## 2. Rollar va vakolatlar

| Kim | Nima qila oladi | Bazadagi tekshiruv |
|---|---|---|
| Faol foydalanuvchi (talaba) | Eʼlon qilingan darslarni koʻradi, kuzatuv boshlaydi, oʻz ishini tahrirlaydi va topshiradi, oʻz natijasini koʻradi | `private.is_active()`, `student_id = auth.uid()` |
| Modulga biriktirilgan Expert | Dars, xarita va rubrika **qoralamasini** tayyorlaydi; oʻziga biriktirilgan talabalar ishini baholaydi; statistika (faqat oʻz talabalari) | `po_is_module_expert()`, `po_can_review(student)` |
| Admin | Hammasi: tasdiqlash, rozilik, eʼlon, arxiv, barcha ishlarni baholash | `has_permission('content.manage','all')`, `assessments.grade` |
| Hech kim | Oʻz ishini baholash | `po_can_review` oʻzini istisno qiladi |

TOTP ixtiyoriy (D-67): yoqilgan boʻlsa, barcha P sahifalari va baza funksiyalari faqat kod bilan tasdiqlangan seansda ishlaydi (`guard.ts` → `/app` sahifasiga yoʻnaltiradi).

## 3. Maʼlumotlar modeli

| Jadval | Vazifasi | Muhim qoidalar |
|---|---|---|
| `po_maps` | Diagnostik xarita versiyalari (`code`, `version`, `title`, `structure`, `expert_review`) | Holat: `draft → approved → retired`. Tasdiqlash uchun ekspert koʻrigi yozuvi majburiy (10–2000 belgi). Tasdiqlangan versiya oʻzgarmaydi. Tuzilma `private.po_map_valid` bilan tekshiriladi |
| `po_rubrics` | Rubrika versiyalari | Vaznlar butun son, yigʻindisi 100; 4 daraja; natija chegaralari kamayish tartibida, oxirgisi 0 |
| `po_lessons` | Namuna dars: nom, fan, sinf (1–4), mavzu, dars turi, maqsad, tavsif, topshiriq, video davomiyligi va kutilgan dars davomiyligi (daqiqa, TD-5), video va muqova yoʻli, xarita, rubrika, rozilik, `minors_visible` | Eʼlon uchun: tasdiqlangan xarita va rubrika, video, rozilik va `minors_visible = false` (B-05). Video almashtirilsa rozilik va `minors_visible` tozalanadi. Birinchi eʼlondan keyin xarita va rubrika qotadi, video almashtirilmaydi |
| `po_observations` | Talabaning kuzatuvi: javoblar (`jsonb`), videodagi oxirgi joy | Bitta darsga bitta kuzatuv (`unique(lesson_id, student_id)`). Holat: `in_progress → submitted → returned/graded` |
| `po_notes` | Vaqt belgili qaydlar (`at_seconds`, `section_code`, `body` ≤ 1000) | Faqat tahrirlanadigan kuzatuvda |
| `po_submissions` | Topshirish nusxasi: javoblar, qaydlar, xarita va rubrika versiyasi | Oʻzgarmas; urinish raqami oshib boradi (≤ 50) |
| `po_reviews` | Baho: mezonlar boʻyicha daraja, foiz, natija darajasi, uch izoh | Foiz bazada hisoblanadi; faqat oxirgi, baholanmagan urinish baholanadi |

Javob tuzilmasi: `{ "<boʻlim kodi>": { "indicators": { "<koʻrsatkich kodi>": "observed|partial|not_observed|not_applicable" }, "analysis": "…", "skipped": true? } }`. `skipped` — kuzatuv boʻlimidagi bosqich darsda boʻlmagan: koʻrsatkich va dalil talab qilinmaydi, `analysis` kamida 40 belgili asoslash boʻladi (sintez boʻlimlarida eʼtiborga olinmaydi). Server xaritaga moslab tozalaydi (`sanitizeAnswers`), baza esa topshirishda toʻliqlikni tekshiradi (`private.po_missing_sections`; brauzerdagi `sectionGaps` bilan bir xil qoida).

**Hisob:** foiz = Σ (mezon vazni × daraja / 4), 2 xonagacha yaxlitlanadi; natija darajasi — foiz `min` dan katta yoki teng boʻlgan birinchi band. Brauzerdagi jonli hisob (`scorePercent`, `bandIndex`) bazadagi hisob bilan bir xil va birlik testlari bilan qoʻriqlanadi.

**Foydalanishdan chiqarilgan versiyalar:** yangi darsga tanlanmaydi, lekin shu versiya ishlatilgan topshirishni koʻra oladigan foydalanuvchiga koʻrinadi (`po_map_in_readable_submission`, `po_rubric_in_readable_submission`), shunda eski natijalar mezon nomlari bilan ochiladi.

## 4. Video va muqova

- Bucket `observation-media` — **yopiq**, chegara 2 GiB, turlar: MP4, JPEG, PNG, WebP. Yoʻl: `lessons/<lesson_id>/video-<uuid>.mp4`, `poster-<uuid>.(jpg|png|webp)`.
- **Yuklash:** `POST /api/observation/manage/lessons/{id}/media?kind=video|poster`. Tana — faylning oʻzi (multipart emas), Storage'ga **oqim** bilan, foydalanuvchi tokeni orqali uzatiladi (xotiraga yigʻilmaydi). Fayl turi birinchi baytlardan tekshiriladi (`signatureGuard`: MP4 `ftyp`, JPEG, PNG, WebP), eʼlon qilingan hajmdan oshsa oqim toʻxtaydi. Keyin `po_attach_lesson_media` Storage metamaʼlumotini (hajm, tur) tekshirib biriktiradi va eski faylni qaytaradi (u oʻchiriladi). Video almashtirilsa rozilik bekor boʻladi.
- **Koʻrish:** `GET /api/observation/lessons/{id}/video|poster`. Server foydalanuvchi tokeni bilan Storage'dan oqim oladi. `Range` qoʻllab-quvvatlanadi (206, 416) — oldinga-orqaga oʻtish. Mijoz uzilsa Storage soʻrovi ham bekor qilinadi. Kirmagan, ruxsatsiz yoki fayl yoʻq — bir xil `404`. Sarlavhalar: `Content-Type` saqlash yoʻlidan olinadi, `Cache-Control: private, no-store`, `Vary: Cookie`, `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`. Muddati oʻtgan access token refresh token bilan yangilanadi. Batafsil: [D-68 auditi](d68-security-audit.md).
- **Storage amali boʻyicha ruxsat (2026-12-02).** Storage har soʻrovda amal nomini oʻrnatadi (`storage.operation`). `private.po_media_readable` talabaga faylni faqat yuklab olish amalida (`storage.object.get_authenticated` — oddiy, Range va HEAD) koʻrsatadi. Imzolash (`/object/sign`), roʻyxat va boshqa amallarda fayl koʻrinmaydi: talaba oʻz tokeni bilan muddatsiz havola ololmaydi. Amal nomlari CLI 3.4.0 dagi Storage `v1.98.8` da oʻlchangan; sozlama yoʻq boʻlsa talabaga rad etiladi (xavfsiz tomonga). Admin va modul Experti bundan mustasno (TD-10).
- **Nega imzolangan havola emas (D-66 dan farqi):** CSP brauzerning Supabase'ga toʻgʻridan-toʻgʻri murojaatini taqiqlaydi (Portfolio bilan bir xil yondashuv). Server orqali oqimda har bir soʻrov RLS bilan qayta tekshiriladi, havolani boshqaga uzatib boʻlmaydi, rozilik bekor qilinsa video darhol yopiladi. Yoʻl tuzilmasi oʻzgarmagani uchun keyin HLS yoki imzolangan havolaga oʻtish mumkin.
- CSP'ga `media-src 'self' blob:` qoʻshildi (`blob:` — yuklashdan oldin video davomiyligini brauzerda oʻqish uchun). Zod `jitless` rejimda ishlatiladi: aks holda u `new Function` bilan sinov qilib, CSP buzilishiga sabab boʻladi.
- **Voyaga yetmaganlar (B-05):** Admin videoda voyaga yetmaganlar koʻrinadimi-yoʻqligini aniq belgilaydi (`po_set_lesson_minors`). `false` boʻlmaguncha dars eʼlon qilinmaydi; video va muqova talabaga berilmaydi (Storage siyosati). `true` belgilansa eʼlon qilingan dars darhol yopiladi, fayl oʻchirilmaydi.
- **Rozilik:** eʼlon qilish uchun Admin videoda koʻringan shaxslarning yozma roziligini tasdiqlaydi. Rozilik bekor qilinsa dars darhol yopiladi (talabalar ishlagan boʻlsa — arxivga, ish va tarix saqlanadi). Voyaga yetmaganlar koʻringan videolar boʻyicha huquqiy talablar (B-05) hal qilinmaguncha bunday video eʼlon qilinmaydi (D-66; interfeysda ogohlantirish bor).

## 5. Veb qatlam

```
apps/web/src/
  lib/observation/
    shared.ts     — brauzer va server uchun umumiy: Zod sxemalari, tozalash, toʻliqlik, hisob, vaqt formati, maydonlar
    server.ts     — yuklovchilar (foydalanuvchi seansi bilan), vakolatlar, xato kodlari
    storage.ts    — Storage oqimi (oʻqish/yuklash), fayl imzosi tekshiruvi
    guard.ts      — sahifa kirish tekshiruvi (kirmagan, faol emas, TOTP, vakolat)
    http.ts       — kichik HTTP yordamchilari (no-store, Origin tekshiruvi)
  app/api/observation/…            — media yoʻllari (oqim), avtosaqlash (`answers/[id]`)
  lib/observation/save.ts          — javoblarni saqlash (versiya, nomaʼlum yozuvlarni solishtirish)
  lib/observation/rate-limit.ts    — soʻrovlar chegarasi (TD-9; xotirada, foydalanuvchi boʻyicha)
  app/[locale]/(app)/observation/
    actions.ts                      — server amallari (har biri baza funksiyasini chaqiradi)
    page.tsx                        — bosh sahifa va kutubxona
    lessons/[id]/page.tsx           — topshiriq → ish joyi
    results/[id]/page.tsx           — natijalar va tarix
    review/page.tsx, review/[submissionId]/page.tsx
    manage/page.tsx, manage/lessons/new, manage/lessons/[id], manage/versions, manage/versions/[kind]/[id]
  components/observation/
    video-player.tsx  — oʻz boshqaruvli pleyer (klaviatura, tezlik, ±10 s, toʻliq ekran, qaydlar belgisi)
    notes-panel.tsx   — vaqt belgili qaydlar
    map-form.tsx      — diagnostik xarita
    workspace.tsx     — ish joyi: avtosaqlash (1,5 s), joyni eslab qolish, toʻliqlik, topshirish
    review-form.tsx   — rubrika boʻyicha baholash, jonli foiz, yakuniy baho oldidan tasdiqlash
    review-player.tsx — baholovchi sahifasi: video va ishdagi vaqt belgilari (bosilsa video shu soniyaga oʻtadi)
    manage-forms.tsx  — dars formasi, XHR yuklash (jarayon foizi), holat tugmalari, JSON qoralama tahriri
    submission-view.tsx, lesson-library.tsx, ui.tsx, …
```

**Avtosaqlash:** javob oʻzgargach 1,5 soniyadan keyin `POST /api/observation/answers/{id}` (route handler; bir vaqtda bitta soʻrov, kutayotgan saqlash tugagach navbatdagisi). Server amali emas: u joriy sahifa manziliga yuboriladi va ilova ichida chiqish paytida bajarilmay qolardi (J-15, brauzer testida isbotlangan). Sahifadan chiqishda (Next Activity sahifani yashirganda) va oyna yashirilganda `fetch` `keepalive` bilan (≤ 60 KB) — soʻrov sahifa almashgandan yoki yopilgandan keyin ham yetib boradi. Saqlanmagan oʻzgarish yoki yozilayotgan qayd bilan chiqishda brauzer ogohlantiradi. Seans tugagan boʻlsa — `signedOut`: tushuntirish va «Qayta kirish».

Maʼlumot yoʻqolmasligi:
- **Reviziya:** har saqlash `answers_revision` bilan. Boshqa oyna yoki qurilmada yangiroq javob saqlangan boʻlsa, baza `PL002` (`hint: stale`) qaytaradi. Bu oyna yozmaydi, avtosaqlashni toʻxtatadi va foydalanuvchiga tushuntiradi.
  - Server avval bazadagi javoblarni yuborilgani bilan solishtiradi (`canonicalJson`). Ular bir xil boʻlsa, bu ziddiyat emas: oldingi saqlash yozilgan, faqat javobi yoʻqolgan. Versiya qabul qilinadi.
  - Natijasi nomaʼlum yozuvlar (soʻrov yoʻlda, javob yoʻqolgan yoki sahifa yopilgan): brauzer oxirgi 3 tasini eslab qoladi va keyingi soʻrovda yuboradi (`unacknowledged[]`). Bazada shulardan biri tursa, server yangi javoblarni bazadagi versiya bilan bir marta qayta yozadi. Boshqa oyna yoki qurilmaning javobi boʻlsa — `stale`.
- **Navbat:** saqlashlar qatʼiy navbat bilan ketadi (zanjirlangan promise). Har biri javoblar va versiyani oʻz navbatida oladi. Sahifadan chiqishdagi saqlash ham shu navbat orqali. Oʻzgarish boʻlmasa soʻrov yuborilmaydi.
- **Zaxira:** saqlanmagan javoblar shu brauzer oynasida (`sessionStorage`, `po.answers.<id>`) saqlanadi: versiya va natijasi nomaʼlum yozuvlar bilan. Sahifa qayta ochilganda bir marta tiklanadi (Activity qayta koʻrsatganda — yoʻq; guard mutatsiya bilan isbotlangan). Tiklash sharti: zaxira shu sahifa koʻrgan versiya ustida yoki bazadagi yangiroq versiya aynan shu oynaning nomaʼlum yozuvi (seans tugab qayta kirish).
  - Muvaffaqiyatli saqlashdan keyin matn oʻchiriladi, faqat matnsiz belgi «saqlangan versiya N» qoladi. Sahifa yangilanganda yangi sahifa oldingi saqlash bazaga yozilishidan oldin chizilgan boʻlsa (poyga), u bir marta qayta yuklanadi. Topshirishda zaxira oʻchiriladi.
  - `sessionStorage` brauzer yopilganda oʻchadi: umumiy kompyuterda keyingi foydalanuvchiga matn qolmaydi.
  - `localStorage` va chiqishda tozalash (auth moduli) oʻrniga shu tanlandi.
- **Kutilmagan xato:** `observation/error.tsx` — sabab koʻrsatilmaydi; «Qayta urinish» (`retry`) va bosh sahifa; jurnalga faqat `digest`.
- **Maʼlumot yuklanmasa:** yuklovchilar (`server.ts`) xatoni `loadFailed` orqali qaytaradi: jurnalga faqat yuklovchi nomi va texnik kod (`[pilla-web] observation.load.loadLessons code=PGRST205`). Jadval yoki funksiya bazada yoʻq (`PGRST205`, `PGRST202`, `42P01`, `42883` — migratsiyalar shu bazaga qoʻllanmagan) — `notInstalled`: sahifa «bu serverda hali ishga tushirilmagan, administratorga murojaat qiling» deydi; boshqa xato — `failed`: «birozdan keyin yangilang» (J-21).
- **Baholovchi navbati (TD-2):** unumdorlik — Admin huquqi bir marta hisoblanadi, qisman indeks `po_observations_review_idx`; buzilgan kursor qatʼiy ISO tekshiruvida rad etiladi (birinchi sahifa).
- **Navbat sahifalash:** `po_review_queue(p_kind, p_cursor_at, p_cursor_id, p_limit)` — `waiting` (eng eskisi birinchi) va `done` (eng yangisi birinchi), `(submitted_at, id)` kursori bilan, 50 tadan. URL: `?waitingAfter=` / `?doneBefore=`. Kursor vaqti PostgREST bergan mikrosoniyali matn sifatida saqlanadi: JS `Date` ga aylantirilsa sahifalar oʻrtasida qator takrorlanishi yoki tushib qolishi mumkin. Sarlavhadagi son — `po_review_counts()`.
- **Tarmoq xatosi:** server amali tashlansa (`throw`) natija xatoga aylanadi. Avtosaqlash, qaydlar va formalar qotib qolmaydi (`resilient.ts`, try/finally).
  - Next'ning redirect va notFound xatolari `unstable_rethrow` bilan qayta tashlanadi: muvaffaqiyatli amal xato deb koʻrsatilmaydi. Videodagi joy pauzada, tugaganda va ijro davomida ~15 soniyada saqlanadi; qaytib kelganda shu joydan davom etadi.

**Sahifalar oqimi:** seansni oʻqiydigan qism `<Suspense>` ichida va `connection()` dan keyin. `[id]` sahifalari yigʻishda namunaviy parametr bilan tayyorlanadi (`PLACEHOLDER_ID`, mavjud yozuv emas).

## 6. Orqaga qaytarish va tozalash

- `supabase/rollback/20261202100000_pedagogical_observation.down.sql` — barcha P obyektlari; bucket boʻsh boʻlmasa toʻxtaydi. Sinov bazasida tranzaksiya ichida tekshirilgan (oxirida bekor qilingan).
- Sinov hisoblarini tozalash (`supabase/tests/support/api.ts`) P jadvallarini ham qamraydi.

## 7. Maʼlum cheklovlar

- `next start` soʻrov tanasini qabul qilishni 300 soniya bilan cheklaydi: juda katta videoni sekin tarmoqda yuklash uzilishi mumkin (TD-1, [texnik loyiha](resumable-upload-design.md)).
- Toʻliq texnik qarzlar roʻyxati: [tech-debt.md](tech-debt.md).
- Bitta qayd bitta boʻlimga biriktiriladi (koʻp boʻlimli bogʻlash — egasi va ekspert bilan kelishiladigan keyingi qadam).
- Baholovchi navbati 500 ta yozuv bilan cheklangan (sahifalash keyingi qadam); bitta ishni ochish navbatga bogʻliq emas (`po_submission_student`).
