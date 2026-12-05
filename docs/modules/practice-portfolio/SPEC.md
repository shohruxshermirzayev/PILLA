# A — «Amaliyotga joriy qilish» (amaliyot portfoliosi): texnik spetsifikatsiya

**Holat (2026-12-05):** spetsifikatsiya. Kod yozilmagan. Bajarish uchun prompt: [CLAUDE-CODE-PROMPT.md](CLAUDE-CODE-PROMPT.md).
**Manbalar:** `docs/MODULE_SPECIFICATIONS.md` (A, 68–76-qatorlar), `GLOSSARY.md` (25–27), `docs/ROLE_PERMISSION_MATRIX.md`, `docs/DECISIONS.md` (D-07, D-26, D-30, D-46, D-63…D-70), `docs/ai-supervisor/TEAM-ARCHITECTURE.md` (4.3, 8, 11, 13), `docs/SECURITY_AND_PRIVACY.md` §4, `docs/AI_MULTI_AGENT_ARCHITECTURE.md` §6–7, `docs/MODULE_DECISIONS_PENDING.md`, `docs/v1/06-modullar-spetsifikatsiyasi.md` (eskirgan, faqat tarix uchun), mavjud migratsiyalar `20261201110000_expert_assignments.sql`, `20261201120000_school_evaluations.sql`, `20261201090000_private_video_storage.sql`, L-2 migratsiyasi (fayl yuklash namunasi).

Belgilar: **[Q]** — hujjat yoki kodda qaror qilingan fakt; **[T]** — ushbu spetsifikatsiya taklifi; **[O]** — ochiq masala, egasi yoki koordinator hal qiladi (13-bo'lim).

---

## 1. Maqsad va chegara

Boshlang'ich ta'lim yo'nalishi talabasining mustaqil pedagogik amaliyotini bir joyda yuritish: amaliyot davri va maktab, kundalik, kuzatilgan va o'tilgan darslar, dars ishlanmalari va materiallar, topshiriqlar, rahbar izohlari, portfolio, yakuniy hisobot va inson tomonidan beriladigan yakuniy baho.

Chegara:
- A boshqa modul jadvallariga to'g'ridan-to'g'ri murojaat qilmaydi **[Q]** (TEAM-ARCHITECTURE: «modul boshqa modul jadvaliga yoki kodiga toʻgʻridan-toʻgʻri murojaat qilmaydi»). P, I, L-1, L-2 bilan bog'lanish — 10-bo'lim.
- `portfolio_achievements` (Admin yutuqlari sahifasi) A emas **[Q]**. Unga tegilmaydi.
- AI rasmiy baho qo'ymaydi **[Q]** (AI §6). Yakuniy bahoni vakolatli inson beradi.
- Ilmiy yoki pedagogik mezonlar o'ylab topilmaydi **[Q]** (D-63, D-69).

## 2. Kodlar va nomlar

| Narsa | Qiymat | Holat |
|---|---|---|
| Rasmiy nomi | «Amaliyotga joriy qilish» («Amaliy yondashuv» deb atalmaydi) | [Q] GLOSSARY |
| Baza kodi | `practice_portfolio` (o'zgartirilmaydi) | [Q] `packages/shared/src/v2/access.ts`, `expert_assignments` CHECK |
| Interfeys kodi | `practice`, harf A | [Q] `packages/shared/src/platform.ts` |
| Marshrut | `/practice` | [T] TEAM-ARCHITECTURE 4.3 taklifi; N-3 ochiq |
| Jadval prefiksi | `pp_` | [T] o'sha taklif; N-3 ochiq |
| Bucket | `practice-files` (yangi, yopiq). Mavjud `practice-documents` faqat `school_evaluations` uchun qoladi | [T] |
| Tarjima bo'limi | `Practice` (4 tilda). `Home.modules.practice` allaqachon bor | [T] / [Q] |
| Audit amallari | `practice.*` | [T] boshqa modullar namunasi |
| Branch | `feat/a-practice-portfolio` | [T] TEAM-ARCHITECTURE |
| Migratsiya | `supabase/migrations/20261206100000_practice_portfolio.sql`, orqaga qaytarish `supabase/rollback/20261206100000_practice_portfolio.down.sql` | [T] |

## 3. Rollar va ko'rinish

Yangi rol qo'shilmaydi **[Q]** (D-07: Mentor → Expert; D-65: «yangi rol qo'shilmaydi»). Rollar: `student`, `expert`, `tech_admin`, `admin`.

| Kim | Kim sifatida | Ko'rinish | Asos |
|---|---|---|---|
| Talaba | `student`, faol profil | Faqat o'z amaliyot yozuvlari | egalik tekshiruvi [Q] (matritsa 89-qator) |
| Amaliyot rahbari | `expert` roli + `practice_portfolio` moduliga faol `expert_assignments` + davrdagi biriktirish (`pp_enrollments.supervisor_id`) | Faqat o'ziga biriktirilgan talabalar | `practice.review` (`assigned`) [Q]; aniq biriktirish [T] |
| Admin | `admin` | Hammasi | `practice.review` (`all`), `content.manage` (`all`), `settings.manage` [Q] |
| Tech Admin | `tech_admin` | Hech narsa (yoki niqoblangan, vaqtli `sensitive_access_grants` bilan) | matritsa 50–56 [Q] |
| Maktab ustozi | Platforma foydalanuvchisi emas. Bahosi — talaba yuklaydigan imzolangan varaq (`school_evaluations`), rahbar yoki Admin tasdiqlaydi | — | D-65 [Q] |

Rahbar ko'rinishi qoidasi **[T]**:

```
pp_can_supervise(enrollment) =
     has_permission('practice.review','all')                      -- Admin
  or ( e.supervisor_id = auth.uid()
       and has_permission('practice.review','assigned')
       and private.is_assigned_expert(e.student_id, 'practice_portfolio') )   -- biriktirish ikki tomonlama
  and e.student_id is distinct from auth.uid()                     -- o'z ishini baholamaydi (PL003)
```

`is_assigned_expert` muassasa va guruh mosligini, talabaning faolligini va MFA qoidasini (D-67: TOTP ixtiyoriy, yoqilgan bo'lsa `aal2`) tekshiradi **[Q]**. Biriktirilmagan obyekt «topilmadi» (`PL001`) **[Q]**.

Rahbar talaba profilini faqat niqoblangan ko'rinishda ko'radi: ism, muassasa, guruh, kurs. Telefon, email, tug'ilgan sana va username ko'rinmaydi **[Q]** (`assigned_students` namunasi).

**[O-A1]** Egasi «amaliyot rahbari» alohida rol bo'lishini xohlasa, bu koordinator ishi: `access.ts`, alohida migratsiya, `ROLE_PERMISSION_MATRIX.md`. Standart holat: rahbar = biriktirilgan Expert.

## 4. Funksional talablar

### 4.1 Talaba

| ID | Talab |
|---|---|
| A-S1 | Joriy amaliyot davri kartasi: davr nomi va sanalari, maktab, sinf, maktab ustozi (ism, lavozim), rahbar (ism), qolgan kunlar, talablar bajarilishi |
| A-S2 | **Kundalik:** sana, joy (maktab, sinf), bajarilgan ishlar, refleksiya (nima o'rgandim, qiyinchilik, keyingi qadam), ilovalar. Bir kunga bitta yozuv. Holati: qoralama → yuborilgan. Yuborilgan yozuv o'zgarmaydi; rahbar izohi kelgach tuzatish yangi versiya bo'ladi |
| A-S3 | **Kuzatilgan darslar:** sana, sinf, fan, mavzu, kuzatilgan o'qituvchi (lavozimi, ixtiyoriy ism), kuzatuv qaydlari, xulosa. O'quvchilar ismi yozilmaydi (forma ogohlantiradi) |
| A-S4 | **O'tilgan darslar:** sana, sinf, fan, mavzu, dars ishlanmasi (yuklangan hujjat yoki I modulidagi o'z darsiga havola — 10-bo'lim), o'z-o'zini tahlil, maktab ustozi fikri (talaba qisqa yozadi; rasmiy bahosi — `school_evaluations`) |
| A-S5 | **Dars ishlanmalari va metodik materiallar:** PDF, DOCX, PPTX, XLSX, PNG, JPEG yuklash, nom va tavsif bilan. Yangi tuzilgan dars muharriri qurilmaydi — I moduli bilan takrorlanmasin |
| A-S6 | **Fayllar:** 7-bo'lim. Video — faqat B-05 hal bo'lgach (`private-videos`, yuklash standart holatda o'chiq) [Q] |
| A-S7 | **Topshiriqlar:** davr topshiriqlari ro'yxati (muddat, turi, majburiy yoki yo'q). Topshirish matn va fayllar bilan. Holat: qoralama → yuborilgan → qaytarilgan / qabul qilingan. Qayta yuborish yangi urinish; tarix saqlanadi |
| A-S8 | **Rahbar izohlari:** ish sahifasida, ishga bog'langan holda (chat emas [Q] BR-40, v1 286). Talaba javob izohi yoza oladi |
| A-S9 | **Portfolio:** talaba o'z ishlaridan (kundalik, dars, ishlanma, material, topshiriq, maktab bahosi, boshqa moduldagi ish havolasi) tanlab yig'adi. Holat: shaxsiy → tasdiqqa yuborilgan → tasdiqlangan / qaytarilgan. Chop etiladigan ko'rinish bor; PDF eksport — A-2 |
| A-S10 | **Rivojlanishni kuzatish:** talablar bo'yicha progress, vaqt chizig'i, o'z-o'zini baholash (davr boshi, o'rtasi, oxiri). Darajali o'z-o'zini baholash faqat tasdiqlangan mezonlar to'plami bo'lganda; bo'lmasa erkin refleksiya |
| A-S11 | **Yakuniy hisobot:** bo'limlar — umumiy ma'lumot, bajarilgan ishlar, o'tilgan darslar tahlili, qiyinchiliklar, xulosa va takliflar; ilovalar. Holat: qoralama → yuborilgan → qaytarilgan / qabul qilingan; har yuborish versiya |
| A-S12 | **Maktab ustozi bahosi:** mavjud `submit_school_evaluation` orqali imzolangan varaqni yuklash (D-65) — A ning birinchi bosqichida interfeysi quriladi |
| A-S13 | Holat va tarix: har bir ish uchun hodisalar ro'yxati (kim, qachon, nima) |

### 4.2 Amaliyot rahbari (biriktirilgan Expert)

| ID | Talab |
|---|---|
| A-R1 | Biriktirilgan talabalar ro'yxati: davr, guruh, kurs, ta'lim shakli bo'yicha filtr; qidiruv; saralash (oxirgi faollik, kechikkan topshiriq, ko'rib chiqish navbati) |
| A-R2 | Talaba sahifasi (bo'limlar): kundalik, darslar, topshiriqlar, portfolio, hisobot, maktab bahosi, baholash, izohlar, tarix |
| A-R3 | Izoh yozish (10–2000 belgi), tavsiya berish |
| A-R4 | Topshiriq, portfolio elementi va hisobotni qabul qilish yoki qaytarish. Qaytarishda izoh majburiy (I va L-2 namunasi [Q]) |
| A-R5 | Maktab ustozi varag'ini tasdiqlash yoki rad etish (`review_school_evaluation` [Q]) |
| A-R6 | Yakuniy baholash (8-bo'lim) — faqat tasdiqlangan mezonlar to'plami bilan |
| A-R7 | O'z talabalari progressi va oddiy statistika |

### 4.3 Admin

| ID | Talab |
|---|---|
| A-A1 | Amaliyot davrlari: yaratish, tahrirlash, ochish, yopish, arxivlash. Maydonlar: nom (4 tilda, `uz` majburiy), o'quv yili, boshlanish va tugash sanasi, kurs(lar), muassasa, talablar (minimal kundalik kunlari, kuzatilgan va o'tilgan darslar soni — Admin kiritadi, standart qiymat yo'q) |
| A-A2 | Maktablar ma'lumotnomasi: nom, hudud, tuman, manzil (A ichida, `pp_schools`) [T]; **[O-A4]** umumiy ma'lumotnoma bo'lishi kerakmi |
| A-A3 | Talabalarni davrga biriktirish: bittadan yoki guruh bo'yicha (muassasa, kurs, guruh, ta'lim shakli filtri bilan ommaviy). Har biriga maktab, sinf, maktab ustozi |
| A-A4 | Rahbar belgilash: talaba yoki guruh bo'yicha. Faqat `practice_portfolio` ga biriktirilgan va talaba muassasasi/guruhini qamraydigan Expert tanlanadi (funksiya tekshiradi) |
| A-A5 | Barcha kundalik va topshiriqlarni ko'rish; rahbar o'rnida qaror qilish (audit bilan) |
| A-A6 | Topshiriqlar: davrga topshiriq yaratish, tahrirlash, yopish |
| A-A7 | Mezonlar to'plami: qoralama yaratish, versiyalash, ekspert xulosasi bilan tasdiqlash, foydalanishdan chiqarish (8-bo'lim) |
| A-A8 | Yakuniy natijani tasdiqlash |
| A-A9 | Statistika: davr, muassasa, guruh, kurs, ta'lim shakli bo'yicha — talabalar soni, faollik, topshiriqlar holati, hisobot holati, yakuniy natija taqsimoti |
| A-A10 | Eksport: davr bo'yicha CSV (UTF-8 BOM, Excel ochadi). Shaxsiy ma'lumot minimal; eksport auditga yoziladi. PDF — A-2 |
| A-A11 | Sozlamalar: fayl hajmi va soni chegarasi, yuklashni yoqish/o'chirish (`private.pp_settings`) |

## 5. Ma'lumotlar bazasi

Umumiy qoidalar **[Q]** (supabase/README.md 1–13, D-30, D-46):
- Har jadvalda RLS. Faqat `SELECT` siyosatlari (`to authenticated`).
- Yozish faqat `public.pp_*` funksiyalari orqali: `security definer`, `set search_path = ''`. Har biri `private.audit(...)` va `pp_events` ga yozadi.
- Aniq GRANT'lar (`rls-defaults.test.ts` ro'yxatlariga qo'shiladi).
- `private.uuidv7()` kalitlar; `timestamptz`; ko'p tilli maydonlar `jsonb` (`uz` majburiy).
- Optimistik qulf: `revision integer` + `p_revision`, mos kelmasa `PL002` hint `revision`.
- Foydalanuvchi kontenti yumshoq o'chiriladi (`deleted_at`). Yuborilgan versiyalar o'zgarmaydi (guard trigger). Jurnal jadvallari faqat qo'shiladi (`private.forbid_mutation`).
- Xatolar: `PL001` topilmadi yoki ruxsat yo'q, `PL002` holat (hint — sabab), `PL003` o'z ishi, `22023` maydon (hint — maydon nomi).

### 5.1 Jadvallar [T]

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `private.pp_settings` | `id bool pk`, `uploads_enabled`, `max_file_bytes` (standart 20 MB), `max_files_per_enrollment` (standart 100), `updated_at` | singleton; `set_pp_settings` → `settings.manage` |
| `private.pp_uploads` | `object_path pk`, `user_id`, `sha256`, `mime_type`, `size_bytes`, `created_at` | L-2 `pj_uploads` namunasi: server ro'yxatga oladi |
| `pp_schools` | `id`, `name jsonb`, `region`, `district`, `address`, `active`, `created_by`, vaqtlar | Admin boshqaradi |
| `pp_periods` | `id`, `title jsonb`, `academic_year text` ('2026-2027'), `starts_on date`, `ends_on date` (CHECK `ends_on >= starts_on`), `course_years smallint[]`, `institution_id` (null = hammasi), `status` (`draft/open/closed/archived`), `requirements jsonb` (`min_diary_days`, `min_observed_lessons`, `min_taught_lessons` — butun son ≥ 0 yoki yo'q), `revision`, vaqtlar | |
| `pp_enrollments` | `id`, `period_id`, `student_id`, `school_id` (null bo'lsa `school_other text`), `class_label text` (masalan '3-B'), `school_mentor_name text`, `school_mentor_position text`, `study_form` (`full_time/part_time/evening/distance` yoki null) **[O-A2]**, `supervisor_id` (null mumkin), `status` (`active/completed/withdrawn`), `revision`, vaqtlar; UNIQUE (`period_id`, `student_id`) | talaba ↔ davr; rahbar shu yerda |
| `pp_diary_entries` | `id`, `enrollment_id`, `entry_date date` (davr sanalari ichida), `place text`, `activities text` (≤ 4000), `reflection text` (≤ 4000), `status` (`draft/submitted`), `revision`, `submitted_at`, `deleted_at`; UNIQUE (`enrollment_id`, `entry_date`) qolgan (o'chirilmagan) yozuvlar uchun | |
| `pp_lessons` | `id`, `enrollment_id`, `kind` (`observed/taught`), `lesson_date`, `class_label`, `subject text`, `topic text`, `teacher_role text` (observed), `notes text`, `self_analysis text` (taught), `mentor_feedback text` (taught, talaba yozadi), `plan_file_id` (null), `external_ref_id` (null, 10-bo'lim), `status`, `revision`, vaqtlar | kuzatilgan va o'tilgan darslar bitta jadvalda |
| `pp_files` | `id` (server beradi), `enrollment_id`, `owner_id`, `object_path` (CHECK `^<enrollment>/<id>\.(pdf\|docx\|pptx\|xlsx\|png\|jpg)$`), `file_name`, `mime_type`, `size_bytes`, `sha256`, `kind` (`plan/material/evidence/report/other`), `minors_visible boolean not null` (faqat `false` bo'lsa ko'rsatiladi), `removed_at`, `created_at` | L-2 `pj_files` CHECK'lari bilan bir xil |
| `pp_attachments` | `target_type` (`diary/lesson/submission/report/portfolio_item`), `target_id`, `file_id`, PK uchtasi | fayl ↔ ish |
| `pp_tasks` | `id`, `period_id`, `title jsonb`, `description jsonb`, `kind` (`diary/lesson/observation/document/report/other`), `due_on date`, `required bool`, `status` (`active/closed`), `created_by`, vaqtlar | Admin yaratadi |
| `pp_submissions` | `id`, `task_id`, `enrollment_id`, `attempt int`, `body text`, `status` (`draft/submitted/returned/accepted`), `decided_by`, `decided_at`, `decision_note`, vaqtlar; UNIQUE (`task_id`, `enrollment_id`, `attempt`) | yuborilgach `body` va ilovalar o'zgarmaydi (guard) |
| `pp_comments` | `id`, `target_type`, `target_id`, `enrollment_id`, `author_id`, `body` (10–2000), `kind` (`comment/recommendation/reply`), `created_at` | faqat qo'shiladi |
| `pp_portfolio_items` | `id`, `enrollment_id`, `source_type` (`diary/lesson/file/submission/school_evaluation/external`), `source_id`, `title`, `description`, `position int`, `status` (`private/submitted/approved/returned`), `decided_by`, `decided_at`, `decision_note`, `revision` | |
| `pp_reports` | `id`, `enrollment_id` UNIQUE, `status`, `revision`, `current_version int` | |
| `pp_report_versions` | `id`, `report_id`, `version_no`, `content jsonb` (bo'limlar), `submitted_at`, `decision` (`pending/accepted/returned`), `decided_by`, `decided_at`, `decision_note` | yuborilgach o'zgarmaydi; faqat `decision` bir marta |
| `pp_criteria_sets` | `id`, `code`, `version int`, `title jsonb`, `criteria jsonb`, `status` (`draft/approved/retired`), `expert_review text`, `approved_by`, `approved_at`; UNIQUE (`code`, `version`) | P `po_rubrics` namunasi (D-69) |
| `pp_self_assessments` | `id`, `enrollment_id`, `stage` (`start/middle/end`), `criteria_set_id` (null), `levels jsonb` (null), `reflection text`, `created_at` | |
| `pp_final_assessments` | `id`, `enrollment_id` UNIQUE, `criteria_set_id` (faqat `approved`), `levels jsonb` (mezon kodi → 1..4), `summary text`, `recommendations text`, `school_evaluation_id` (null; faqat `approved`), `status` (`draft/submitted/confirmed/returned`), `assessed_by`, `confirmed_by`, `revision`, vaqtlar | |
| `pp_events` | `id`, `enrollment_id`, `actor_id`, `event text`, `target_type`, `target_id`, `details jsonb`, `created_at` | faqat qo'shiladi; L-2 `pj_events` namunasi |
| `pp_external_refs` (A-2) | `id`, `enrollment_id`, `module_code`, `ref_id`, `title_snapshot`, `status_snapshot`, `verified_at` | 10-bo'lim |
| `pp_ai_feedback` (A-3) | `id`, `target_type`, `target_id`, `enrollment_id`, `provider`, `model`, `prompt_code`, `prompt_version`, `official boolean not null default false` (CHECK `official = false`), `body jsonb`, `created_at`, `requested_by` | 9-bo'lim |

Mavjud va qayta ishlatiladigan narsalar **[Q]**: `profiles` (muassasa, fakultet, yo'nalish, `course_year`, `group_name`), `institutions`, `expert_assignments`, `assigned_students`, `school_evaluations` + `practice-documents`, `private-videos`, `audit_logs`, `private.audit`, `private.is_assigned_expert`, `private.has_permission`, `private.mfa_satisfied`. Ular o'zgartirilmaydi; kerak bo'lsa faqat yangi migratsiya bilan kengaytiriladi.

### 5.2 RLS predikatlari [T]

- `private.pp_is_student(enrollment)`: `e.student_id = auth.uid()` va `private.is_active()`.
- `private.pp_can_supervise(enrollment)`: 3-bo'limdagi qoida.
- `private.pp_can_manage()`: `has_permission('practice.review','all')`.
- `private.pp_can_see(enrollment)` = `pp_is_student` yoki `pp_can_supervise` yoki `pp_can_manage`.
- Siyosatlar: `pp_enrollments`, `pp_diary_entries`, `pp_lessons`, `pp_files`, `pp_attachments`, `pp_submissions`, `pp_comments`, `pp_portfolio_items`, `pp_reports`, `pp_report_versions`, `pp_self_assessments`, `pp_final_assessments`, `pp_events` — `deleted_at is null and pp_can_see(enrollment_id)`. Qoralama kundalik yozuvi rahbarga ko'rinmaydi: `status <> 'draft' or pp_is_student(...)`.
- `pp_periods`, `pp_tasks`, `pp_schools`: talaba faqat o'zi biriktirilgan davr va uning topshiriqlarini ko'radi; rahbar — o'z talabalari davrlarini; Admin — hammasini.
- `pp_criteria_sets`: `approved` — hammaga (faol foydalanuvchi); `draft` — faqat Admin va `practice_portfolio` Expert'lari.
- `anon` hech narsa ko'rmaydi va hech qanday `pp_` funksiyasini chaqira olmaydi.
- Storage `practice-files`: foydalanuvchi uchun `insert` siyosati yo'q (yozish faqat server). O'qish — `private.pp_can_read_object(name)` (fayl ko'rinadigan va `minors_visible = false` yoki o'quvchi Admin/muallif). O'chirish — L-2 `pj_object_deletable` namunasi.

### 5.3 Funksiyalar (asosiylari) [T]

Talaba: `pp_save_diary_entry`, `pp_submit_diary_entry`, `pp_save_lesson`, `pp_submit_lesson`, `pp_can_upload(enrollment)`, `pp_add_file(enrollment, id, path, name, kind, minors_visible)`, `pp_remove_file`, `pp_attach`, `pp_detach`, `pp_save_submission`, `pp_submit_submission`, `pp_add_comment` (javob), `pp_save_portfolio_item`, `pp_reorder_portfolio`, `pp_submit_portfolio_item`, `pp_save_report`, `pp_submit_report`, `pp_add_self_assessment`.
Rahbar: `pp_add_comment`, `pp_decide_submission(id, decision, note)`, `pp_decide_portfolio_item`, `pp_decide_report_version`, `pp_save_final_assessment`, `pp_submit_final_assessment`.
Admin: `pp_save_period`, `pp_set_period_status`, `pp_save_school`, `pp_enroll_student`, `pp_enroll_students(period, institution, course_year, group_name, study_form)` (ommaviy; nechta qo'shilgani va o'tkazib yuborilganini qaytaradi), `pp_set_supervisor(enrollment, expert)`, `pp_set_supervisor_bulk(...)`, `pp_withdraw_enrollment`, `pp_save_task`, `pp_set_task_status`, `pp_save_criteria_set`, `pp_approve_criteria_set(id, expert_review)`, `pp_retire_criteria_set`, `pp_confirm_final_assessment`, `set_pp_settings`.
Server (`service_role`): `pp_register_upload(user, path, sha256, mime, size)`.
O'qish: `pp_progress(enrollment)`, `pp_supervisor_overview(period)`, `pp_stats(period, filters)`, `pp_export_rows(period)` (Admin; auditga yoziladi).

Har bir funksiya: kirish huquqi → obyekt mavjudligi va ko'rinishi (`PL001`) → holat (`PL002`) → o'z ishi (`PL003`) → maydonlar (`22023`) → yozish → `pp_events` → `private.audit('practice.<amal>', ...)`.

## 6. Ish oqimlari (holat mashinalari) [T]

```
Kundalik:        draft ──submit──▶ submitted   (izohdan keyin tuzatish = yangi versiya; tarix saqlanadi)
Topshiriq:       draft ─▶ submitted ─▶ accepted
                                    └▶ returned ─▶ (yangi urinish) draft ─▶ submitted …
Portfolio item:  private ─▶ submitted ─▶ approved | returned ─▶ private
Hisobot:         draft ─▶ submitted(vN) ─▶ accepted | returned ─▶ draft ─▶ submitted(vN+1)
Yakuniy baho:    draft (rahbar) ─▶ submitted ─▶ confirmed (Admin) | returned ─▶ draft
Davr:            draft ─▶ open ─▶ closed ─▶ archived   (closed: talaba yangi yozuv qo'sha olmaydi; rahbar baholay oladi)
Mezonlar:        draft ─▶ approved (expert_review majburiy) ─▶ retired
```

## 7. Fayllar va shaxsiy ma'lumot

L-2 ning qattiqlashtirilgan tartibi takrorlanadi **[Q]** (`apps/web/src/app/api/projects/[id]/files/route.ts`, `lib/projects/storage.ts`):

1. `POST /api/practice/enrollments/{id}/files`: bir xil sayt (`isSameOrigin`), UUID, `content-length` (411/413), tur ro'yxati, `x-file-name` (kengaytma turga mos).
2. Seans; so'rovlar chegarasi; `pp_can_upload` (foydalanuvchi seansi) — yo'q bo'lsa 403 va oqim bekor qilinadi.
3. Oqim tekshiruvi: imzo (magic bytes), aniq uzunlik, SHA-256. JPEG/PNG da joylashuv metama'lumotlari tekshiriladi: GPS EXIF bo'lsa server uni olib tashlaydi yoki rad etadi (SECURITY_AND_PRIVACY §4) **[T]**.
4. Storage'ga faqat server yozadi (maxfiy kalit, `x-upsert: false`).
5. `pp_register_upload` (`service_role`), keyin `pp_add_file` (foydalanuvchi): hash, tur va hajm `pp_uploads` dan olinadi, mijozdan emas.
6. Xatoda `removeUnattached`.
7. O'qish: `GET /api/practice/files/{id}` foydalanuvchi tokeni bilan, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`.

Voyaga yetmaganlar **[Q]** (D-66, D-69, B-05):
- Har bir rasm yoki hujjat yuklashda talaba «o'quvchilar yuzi va ismi yo'q» belgisini aniq tanlaydi (`minors_visible = false`). Tanlanmasa fayl saqlanadi, lekin hech kimga ko'rsatilmaydi (faqat muallif va Admin).
- Rahbar yoki Admin faylni «o'quvchilar ko'rinadi» deb belgilasa, fayl yopiladi.
- Video yuklash B-05 hal bo'lguncha o'chiq. Bu holat interfeysda aniq yoziladi.
- Rozilik hech qachon taxmin qilinmaydi. Ota-ona roziligi hujjati — Phase 3, B-05.

Boshqa qoidalar **[Q]**:
- Jurnalga shaxsiy ma'lumot yozilmaydi.
- Saqlash muddati kodda qattiq yozilmaydi (B-05).
- `anonymize_profile` hozir `practice-documents` ni qamramaydi. A fayllari uchun ham kengaytirish — koordinatorga SO'ROV.

## 8. Baholash tizimi

Qat'iy qoida **[Q]**: mezonlar mijoz yoki vakolatli mutaxassis tasdiqlamaguncha yakuniy emas va o'ylab topilmaydi (D-63). Modul natijasi — rivojlanish darajasi, rasmiy baho emas; universitet bahosiga aylantirish qoidasini universitet belgilaydi (E-4, VMQ №824 — foiz shkalasi yo'q).

Arxitektura **[T]** (P `po_rubrics` + D-69 namunasi):
- `pp_criteria_sets.criteria` sxemasi:
  ```json
  [{ "code": "planning", "title": {"uz": "…"}, "description": {"uz": "…"},
     "levels": [{"level": 1, "descriptor": {"uz": "…"}}, … {"level": 4, …}],
     "weight": null }]
  ```
  `private.pp_criteria_valid(jsonb)` tekshiradi: noyob kod, `uz` majburiy, 4 daraja. Vaznlar yoki hammasi null, yoki butun son va yig'indisi 100.
- Egasi so'ragan yo'nalishlar qoralama sifatida yaratiladi: amaliy ko'nikmalar, dars rejalashtirish, sinfni boshqarish, metodik mahorat, refleksiya va tahlil, hujjatlar sifati. Holati `draft`; daraja tavsiflari bo'sh. Ularni mutaxassis to'ldiradi va tasdiqlaydi.
- `pp_approve_criteria_set` faqat `expert_review` matni (≥ 40 belgi) bilan. Tasdiqlangan versiya o'zgarmaydi; o'zgartirish yangi versiya.
- Tasdiqlangan to'plam bo'lmasa:
  - yakuniy baho formasi o'chiq va «Mezonlar hali tasdiqlanmagan» deb tushuntiriladi;
  - rahbar faqat izoh, tavsiya va qabul/qaytarish qila oladi.
- Tasdiqlangan to'plam bo'lsa:
  - rahbar har bir mezon bo'yicha daraja (1–4), xulosa va tavsiya beradi;
  - vaznlar tasdiqlangan bo'lsa umumiy foiz hisoblanadi, aks holda faqat darajalar ko'rsatiladi;
  - maktab ustozi varag'i (`school_evaluations`, `approved`) yonida ko'rinadi;
  - Admin tasdiqlaydi (`confirmed`).
- AI tahlili (A-3) baho formasining yonida, «rasmiy emas» belgisi bilan. Baho maydonlariga avtomatik yozilmaydi.

## 9. AI mentor (A-3; hozir ulanmaydi)

Holat **[Q]**: AI xizmati (`apps/ai`, FastAPI) — skelet. Veb ilova uni chaqirmaydi (faqat `lib/ai/signing.ts` bor). Provayder kaliti yo'q (B-07). `portfolio_project` va `lesson_plan` promptlari tasdiqlanmagan. Shuning uchun A-1 va A-2 da **AI tugmasi ko'rsatilmaydi** va «tayyor» deb ko'rsatilmaydi.

Kelajak arxitekturasi **[T]**:
- Oqim: brauzer → Next server action → `lib/practice/ai.ts` (server-only) → AI xizmati (HMAC: `X-Pilla-Timestamp`, `-Nonce`, `-User`, `-Signature`; `AI_INTERNAL_SECRET`) → provayder. Brauzer AI xizmatini to'g'ridan-to'g'ri chaqirmaydi.
- Yoqilish shartlari (hammasi bo'lishi kerak, aks holda tugma yashirin):
  1. ekspert tasdiqlagan prompt (`APPROVED`);
  2. AI-03 vazifa endpointi;
  3. provayder kaliti (pullik — egasining ruxsati);
  4. ikki tomonda `AI_INTERNAL_SECRET`;
  5. `env.ts` da ixtiyoriy server qiymatlari (`AI_SERVICE_URL`, `AI_INTERNAL_SECRET`);
  6. `/ai/health` → `ready: true`;
  7. talabaning shu ish uchun roziligi.
- Ish turlari: dars ishlanmasi tahlili, kundalik refleksiyasiga savollar, metodik tavsiya, portfolio to'liqligi, rivojlanishdagi bo'shliqlar (tasdiqlangan mezonlar bo'yicha).
- Qoidalar **[Q]** (AI §6–7, `prompt_drafts.py`):
  - AI ishni talaba o'rniga yozmaydi;
  - baho, ball yoki «qabul/rad» hukmi bermaydi;
  - talaba matni va AI matni ajratiladi;
  - shaxsiy ma'lumot tozalanadi;
  - voyaga yetmaganlar tasviri yuborilmaydi;
  - javobda `official: false`, haqiqiy provayder va model ko'rsatiladi;
  - natija `pp_ai_feedback` ga yoziladi, CHECK `official = false`.
- Byudjet va limitlarni Admin belgilaydi.

## 10. Boshqa modullar bilan bog'lanish

Qoida **[Q]**: to'g'ridan-to'g'ri jadval yoki kod murojaati yo'q. Umumiy yadro (ticket 10) va sertifikat shartlari (ticket 12) ochiq.

| Modul | A dagi o'rni | Bosqich |
|---|---|---|
| P (kuzatuv) | Portfolio elementi: talabaning tasdiqlangan kuzatuv natijasiga havola | A-2 |
| I (integratsiya) | O'tilgan dars ishlanmasi: talabaning tasdiqlangan I darsiga havola (yangi muharrir qurilmaydi) | A-2 |
| L-1 (lingvistika) | Portfolio elementi: tugatilgan mavzu yoki test natijasi (ixtiyoriy) | A-2 |
| L-2 (loyihalar) | Portfolio elementi: talaba muallif bo'lgan tasdiqlangan loyiha | A-2 |

Mexanizm **[T]**:
1. Har bir modul koordinator orqali bitta o'qish funksiyasi qo'shadi: `public.<prefix>_portfolio_ref(p_id uuid) returns table(owner_id uuid, title text, status text, approved_at timestamptz)`, `security definer`. U chaqiruvchi egami yoki chaqiruvchi A rahbari ekanini tekshiradi.
2. A `pp_external_refs` ga faqat snapshot (sarlavha, holat, vaqt) va identifikatorni yozadi. Ko'rsatishda ma'lumot qayta tekshiriladi.
3. Bu A-2. A-1 da «boshqa moduldagi ish» elementi yo'q.

Bu bosqich koordinatorga `SOʻROV-A-<n>` bilan boshlanadi.

Hisob sahifasida A kartasi faqat A-1 tayyor bo'lganda yoqiladi: `MODULE_ROUTES.practice = "/practice"` (koordinator fayli).

## 11. Veb arxitektura

Tuzilma **[Q]** (boshqa modullar namunasi):
- `apps/web/src/app/[locale]/(app)/practice/**`
- `src/lib/practice/{server.ts, shared.ts, storage.ts, rate-limit.ts}`
- `src/components/practice/{ui.tsx, forms.tsx, sections.tsx, unavailable.tsx}`
- `src/app/api/practice/**`
- tarjima bo'limi `Practice`

Sahifalar **[T]**:

| Marshrut | Kim | Mazmun |
|---|---|---|
| `/practice` | talaba | joriy davr kartasi, progress, tezkor amallar, kechikkanlar |
| `/practice/diary`, `/practice/diary/[id]` | talaba | kalendar va ro'yxat, yozuv formasi, izohlar |
| `/practice/lessons`, `/practice/lessons/[id]` | talaba | kuzatilgan va o'tilgan darslar |
| `/practice/materials` | talaba | dars ishlanmalari va materiallar |
| `/practice/tasks`, `/practice/tasks/[id]` | talaba | topshiriqlar, urinishlar |
| `/practice/portfolio` | talaba | elementlar, tartib, chop etish ko'rinishi |
| `/practice/report` | talaba | yakuniy hisobot, versiyalar |
| `/practice/progress` | talaba | talablar, vaqt chizig'i, o'z-o'zini baholash |
| `/practice/school-evaluation` | talaba | maktab ustozi varag'i (mavjud funksiyalar) |
| `/practice/supervise` | rahbar, Admin | talabalar ro'yxati (filtr, qidiruv, saralash) |
| `/practice/supervise/[enrollmentId]` | rahbar, Admin | bo'limlar: kundalik, darslar, topshiriqlar, portfolio, hisobot, maktab bahosi, baholash, izohlar, tarix |
| `/practice/manage` | Admin | davrlar |
| `/practice/manage/periods/[id]` | Admin | biriktirishlar (ommaviy), rahbarlar, topshiriqlar |
| `/practice/manage/schools` | Admin | maktablar |
| `/practice/manage/criteria`, `/practice/manage/criteria/[id]` | Admin | mezonlar to'plami, versiyalar, tasdiqlash |
| `/practice/stats` | Admin (rahbar — o'z talabalari) | statistika |
| `GET /api/practice/periods/[id]/export` | Admin | CSV |

Next.js 16 qoidalari **[Q]**:
- `cacheComponents`. Seans o'qiydigan qism `<Suspense>` ichida va `connection()` dan keyin.
- Dinamik `[id]` sahifalarda `generateStaticParams` → `PLACEHOLDER_ID`.
- Server action: `(previous, formData) => State`. Muvaffaqiyatda `refresh()` yoki `redirect(getPathname(...))`. Forma yo'qolsa `?decided=1` va xabar.
- Formalar `onSubmit` + `startTransition`.
- Havolalar `@/i18n/navigation` dan.
- `next/link` ishlatilmaydi.

Dizayn **[Q]**: mavjud tokenlar (`bg-bg`, `text-ink`, `text-muted`, `border-line`, `bg-primary`, `text-thread`), Literata va Onest, I va L-2 komponentlari namunasi, yorug' va qorong'i mavzu, 44×44 px, 360 px da gorizontal aylanish yo'q, WCAG 2.2 AA (axe), sudrab tashlashga klaviatura muqobili (portfolio tartibi: «yuqoriga» / «pastga» tugmalari).

Tillar **[Q]**: uz (asosiy), uz-Cyrl (`pnpm i18n:cyrl` bilan yaratiladi, qo'lda tahrirlanmaydi), ru, en. Kalitlar bir vaqtda 4 faylga. `oʻ`/`gʻ` (U+02BB) va tutuq (U+02BC). `pnpm i18n:check`. Ruscha va inglizcha matnlar ma'noli tarjima bo'ladi, mashina chiqindisi emas. Shubhali atamalar ro'yxati hujjatda qayd etiladi.

## 12. Testlar va qabul mezonlari

| To'plam | Joy | Minimal qamrov [T] |
|---|---|---|
| Baza (PGlite + haqiqiy Supabase CI'da) | `supabase/tests/practice-portfolio.test.ts` | ≥ 45 test, quyidagilarning har biri uchun kamida bitta |
| RLS va huquqlar | `supabase/tests/rls-defaults.test.ts` | aniq ro'yxatlarga yangi jadval, funksiya va predikatlar |
| Test hisoblarini tozalash | `supabase/tests/support/api.ts` `CLEANUP_STEPS` + `test-account-cleanup.test.ts` | A jadvallari (`optional: true`, jurnal jadvallari `guarded: true`), `practice-files` obyektlari Storage API orqali |
| Veb birlik | `apps/web/tests/unit/practice.test.ts` | ≥ 25: xato xaritasi, validatsiya, CSV qochirish (formula injection `=`, `+`, `-`, `@`), EXIF tekshiruvi, imzolar |
| Veb e2e | `apps/web/tests/e2e/practice-files.e2e.test.ts` | boshqa sayt 403, noto'g'ri id 400/404, tur 415, nom 400, seanssiz 401, eksport seanssiz 401 |
| Brauzer | `apps/web/tests/browser/practice.spec.ts` | to'liq oqim (pastda), begona talaba va begona Expert «topilmadi», axe, 360 px × 4 til |
| Migratsiya | repetitsiya + rollback testi | qo'llash, rollback (sxema va qatorlar farqi 0), qayta qo'llash |

Baza testlarida majburiy holatlar:
- **Talabalar orasida:** talaba boshqa talabaning yozuvini ko'rmaydi va o'zgartirmaydi.
- **Rahbar chegarasi:**
  - rahbar faqat o'ziga biriktirilgan va `is_assigned_expert` mos kelgan talabani ko'radi;
  - biriktirish bekor qilinsa, ko'rinish yo'qoladi;
  - rahbar o'z ishini baholamaydi (`PL003`).
- **Holat va versiyalar:**
  - qoralama kundalik rahbarga ko'rinmaydi;
  - yuborilgan yozuv, topshiriq urinishi va hisobot versiyasi o'zgarmaydi;
  - qaytarishda izoh majburiy;
  - `revision` mos kelmasa `PL002`.
- **Baholash:**
  - tasdiqlanmagan mezonlar to'plami bilan yakuniy baho yaratib bo'lmaydi;
  - `expert_review` siz tasdiqlab bo'lmaydi;
  - tasdiqlangan to'plam o'zgarmaydi.
- **Fayllar:**
  - fayl yo'li va kengaytmasi tekshiriladi;
  - `pp_add_file` begona `pp_uploads` qatorini ishlata olmaydi;
  - `minors_visible` belgilanmagan fayl begonaga ko'rinmaydi.
- **Davr va topshiriqlar:**
  - davr yopilgach talaba yozuv qo'sha olmaydi;
  - ommaviy biriktirish takroriy qatorni yaratmaydi;
  - rahbar sifatida faqat mos Expert tanlanadi.
- **Kirish va audit:**
  - `anon` hech narsani o'qiy va chaqira olmaydi;
  - `aal2` qoidasi (TOTP yoqilgan Expert);
  - har amal `audit_logs` va `pp_events` da.

Brauzer oqimi:
1. Admin davr, maktab va topshiriq yaratadi, talabani guruh bo'yicha biriktiradi, rahbar belgilaydi.
2. Talaba hisob sahifasidagi A kartasidan kiradi, kundalik yozadi va yuboradi, kuzatilgan va o'tilgan dars qo'shadi, PDF yuklaydi (PNG nomli PDF rad etiladi), topshiriq yuboradi.
3. Rahbar izoh yozib qaytaradi. Talaba tuzatadi va qayta yuboradi. Rahbar qabul qiladi.
4. Talaba portfolio yig'adi va hisobot yuboradi. Rahbar qabul qiladi.
5. Mezonlar tasdiqlanmagan holatda baho formasi yopiq.
6. Admin mezonlarni ekspert xulosasi bilan tasdiqlaydi. Rahbar yakuniy baho beradi. Admin tasdiqlaydi. Talaba natijani «rasmiy emas — rivojlanish darajasi» izohi bilan ko'radi.
7. Admin statistikani ko'radi va CSV eksport qiladi.
8. Begona talaba va begona Expert sahifalarni ocha olmaydi.

Qabul mezonlari (hammasi bajarilsa «A-1 TUGADI»):
- 4-bo'limdagi A-1 talablari brauzerda ishlaydi (talaba, rahbar, Admin).
- Barcha test to'plamlari lokal va CI'da yashil. CI chegaralari yangi sonlarga ko'tarilgan.
- 360 px × 4 tilda gorizontal aylanish yo'q; axe xatosiz (ikki mavzu).
- Migratsiya repetitsiyasi o'tgan; sinov stekiga qo'llangan. Asosiy lokal bazaga — faqat egasining ruxsati bilan, zaxira bilan.
- `localhost:3000` da P, I, L-1, L-2 ishlashda davom etadi (brauzerda tekshirilgan).
- AI tugmasi yo'q; AI «ulangan» deb ko'rsatilmaydi.
- Hujjatlar: `docs/modules/practice-portfolio/README.md`, `migration-plan.md`, `user-guide.md`.

## 13. Ochiq masalalar (egasi yoki koordinator)

| ID | Masala | Standart (qaror bo'lguncha) |
|---|---|---|
| O-A1 | Rahbar alohida rolmi yoki biriktirilgan Expertmi | Biriktirilgan Expert (D-07, D-65) |
| O-A2 | Ta'lim shakli qayerda saqlanadi (profil yoki biriktirish) | `pp_enrollments.study_form`, ixtiyoriy; profil o'zgartirilmaydi |
| O-A3 | Mezonlar tavsifi, darajalari va vaznlari | Qoralama; tasdiqlanmaguncha baho yopiq (D-63) |
| O-A4 | Maktablar ma'lumotnomasi umumiymi | A ichida `pp_schools` |
| O-A5 | Video chegaralari va voyaga yetmaganlar (B-05, D-66) | Video o'chiq |
| O-A6 | N-3: `/practice` va `pp_` nomlarini tasdiqlash | Taklif bo'yicha |
| O-A7 | PDF eksport kutubxonasi (yangi bog'liqlik) | A-2; A-1 da chop etish ko'rinishi + CSV |
| O-A8 | Ticket 10 (umumiy yadro) va ticket 12 (sertifikat shartlari) | A-2 gacha bog'lanish yo'q |
| O-A9 | «Bir ustozga bir talaba» (PF-73) cheklovi majburiymi | Majburiy emas, statistikada ko'rinadi |
| O-A10 | AI ulanishi (B-07, N-10), pullik provayder | Ulanmaydi |
| O-A11 | `anonymize_profile` va saqlash muddati A fayllari uchun | Koordinatorga SO'ROV |
| O-A12 | Mijoz anketasi: portfolio talablari, dalil turlari, maktab bahosi varag'i shakli | Javob kelguncha umumiy turlar |

## 14. Bosqichlar

| Bosqich | Mazmun | Shart |
|---|---|---|
| A-0 | Ochiq masalalarni egasiga ro'yxat sifatida berish, standartlar bilan davom etish | — |
| A-1 | 5–8, 11, 12-bo'limlar: davrlar, maktablar, biriktirish, rahbarlar, kundalik, darslar, materiallar, fayllar, topshiriqlar, izohlar, portfolio, hisobot, maktab bahosi interfeysi, progress, mezonlar dvigateli (tasdiqlanmagan holatda qulf), yakuniy baho, statistika, CSV | — |
| A-2 | Boshqa modullar havolalari, PDF eksport, video | ticket 10, O-A7, B-05 |
| A-3 | AI mentor | 9-bo'lim shartlari, egasining ruxsati |
