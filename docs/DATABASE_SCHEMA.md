# Baza sxemasi

Baza: Supabase PostgreSQL (D-26). Manba: `supabase/migrations/` dagi SQL (D-29). Holat ustuni: ✅ amalga oshirilgan · ⏳ rejalashtirilgan · 🔁 ko'chiriladi.

## 1. Qoidalar

| Qoida | Tavsif |
|---|---|
| Nomlar | Inglizcha, `snake_case`, jadvallar ko'plikda |
| Kalit | UUID; foydalanuvchi kaliti `auth.users.id` bilan bir xil. Boshqa jadvallarda `private.uuidv7()` — vaqt bo'yicha tartiblangan (D-38) |
| Vaqt | `timestamptz`, UTC; ko'rsatishda Toshkent vaqti |
| Ko'p tilli matn | `jsonb`: `{"uz": ..., "uz-Cyrl": ..., "ru": ..., "en": ...}`; `uz` majburiy |
| RLS | Har bir jadvalda yoqilgan; siyosatsiz jadval hech kimga ochiq emas. Siyosatlar `private.is_active()` va `private.has_permission()` ga tayanadi: faol hisob, faol rol, kerak bo'lsa `aal2` seans ([M4_REPORT.md](M4_REPORT.md)) |
| Huquqlar | API rollari (`anon`, `authenticated`, `service_role`) yangi jadvalga hech qanday huquqni avtomatik olmaydi; kerakli huquq migratsiyada aniq `GRANT` bilan beriladi (D-30, [M2_REPORT.md](M2_REPORT.md) §4) |
| `updated_at` | Baza triggeri yuritadi (`private.set_updated_at()`); ilova yuborgan qiymat hisobga olinmaydi (D-39) |
| Faqat qo'shiladigan | `audit_logs`, `registration_reviews`, `security_events`, `attempt_answers`, `payment_transactions`, `downloads`, `agent_messages`, `ai_usage`: yangilash, o'chirish va tozalash trigger bilan taqiqlangan |
| Imtiyozli yozish | Holat, rol va qaror kabi maydonlar faqat bazadagi funksiyalar orqali o'zgaradi: funksiya ruxsatni tekshiradi, o'zgarishni va audit yozuvini bitta tranzaksiyada bajaradi (D-46, §3a). API rollariga bunday jadvallarda faqat o'qish huquqi berilgan |
| Versiyalash | Dars, savol, baholash shakli, rubrika, manba hujjati, loyiha |
| O'chirish | Foydalanuvchi kontenti yumshoq o'chiriladi; tadqiqot va audit yozuvlari o'chirilmaydi |
| Pul | Butun son, so'mda |

## 2. Sxemalar (namespace)

| Sxema | Mazmuni | Kim kiradi |
|---|---|---|
| `auth` | Supabase Auth (bizniki emas) | Supabase |
| `public` | Platforma ma'lumoti | RLS orqali |
| `research` | Tadqiqot ma'lumoti, psevdonimlar | Faqat Admin; PostgREST'ga ochilmaydi |
| `private` | Yordamchi funksiyalar, maxfiy jadvallar | Faqat server |

## 3. Jadvallar

### Hisob va ruxsat

| Jadval | Asosiy ustunlar | Holat |
|---|---|---|
| `profiles` | `id` (= auth.users.id), `username`, `phone`, `first_name`, `last_name`, `patronymic`, `institution_id` yoki `institution_other`, `faculty_name`, `specialization_name`, `course_year` (1–6), `group_name`, `study_form` (`full_time` kunduzgi, `evening` kechki, `part_time` sirtqi; CHECK, 20261207110000), `birth_date`, `birth_place`, `email`, `email_verified_at`, `status` (pending, active, rejected, info_requested, blocked, deleted), `locale`, `theme`, `is_test_account` | ✅ (M2; ro'yxat maydonlari — Phase 1). Ism va familiya majburiy; o'quv maydonlari formada majburiy, bazada emas (D-47). Fakultet va yo'nalish hozircha matn |
| `registration_reviews` | `profile_id`, `decision` (approved, rejected, info_requested), `reason`, `decided_by`, `decided_at` | ✅ (Phase 1). Faqat qo'shiladi; rad etish va ma'lumot so'rashda sabab majburiy |
| `my_registration_reviews` (ko'rinish) | `id`, `decision`, `reason`, `decided_at` — ariza egasi uchun; kim qaror qilgani ko'rsatilmaydi | ✅ (Phase 1) |
| `institutions` | `name` (ko'p tilli), `status` (active, archived) | ✅ (Phase 1). Faol yozuvlarni kirmagan foydalanuvchi ham o'qiydi (ro'yxatdan o'tish formasi); yozish amallari faqat Admin funksiyalari orqali (DB-03): qo'shish, nomini tahrirlash, arxivlash; o'chirish yo'q; o'zbekcha nom yagona |
| `faculties`, `specializations` | Nom (ko'p tilli), holat | ⏳ Hozircha profilda matn sifatida (D-47) |
| `roles`, `permissions`, `role_permissions` | Kod, tavsif, qamrov; `roles.requires_mfa` | ✅ (M2): 4 rol, 18 ruxsat, `masked` qamrovi |
| `user_roles` | `user_id`, `role_code`, `granted_by`, `revoked_at` | ✅ (M2) |
| `expert_assignments` | `expert_id`, `institution_id`, `group_name` (ixtiyoriy; guruhlar hozircha matn), `module_code`, `assigned_by`, `assigned_at`, `revoked_by`, `revoked_at` | ✅ (D-64). Qamrov: muassasa + ixtiyoriy guruh + modul. O'chirilmaydi, bekor qilinadi; bir xil faol biriktirish takrorlanmaydi. Yozish faqat Admin funksiyalari; Expert o'zinikini (aal2), Admin hammasini ko'radi |
| `assigned_students` (ko'rinish) | `student_id`, `first_name`, `last_name`, `institution_id`, `institution_name`, `group_name`, `course_year`, `module_code` — Expert uchun biriktirilgan talabalar; telefon, email, tug'ilgan sana va joy, username yo'q | ✅ (D-64) |
| `sensitive_access_grants` | `grantee_id`, `subject_id`, `reason` (10–500 belgi), `granted_by`, `created_at`, `expires_at` (7 kundan oshmaydi), `revoked_at`, `revoked_by` | ✅ (RBAC-04). Technical Administrator'ga bitta foydalanuvchi bo'yicha vaqtinchalik to'liq kirish. Yozish faqat funksiyalar orqali; Admin hammasini, Technical Administrator o'zinikini o'qiydi |
| `audit_logs` | `actor_id`, `action`, `entity_type`, `entity_id`, `metadata`, `ip`, `user_agent`, `created_at`, `seq` (yozilish tartibi) | ✅ (M2; trigger bilan). `seq` — Phase 1: bir xil vaqtli yozuvlarning tartibi (D-50) |
| `security_events` | `user_id` (noma'lum hisobda bo'sh), `event_type` (login_failed, new_device_login, rate_limited, suspicious_activity, email_recovery_requested), `device_hash`, `user_agent`, `ip`, `metadata`, `created_at`, `seq` | ✅ (AUTH-10). Faqat qo'shiladi; yozishni faqat server funksiyasi bajaradi. To'g'ridan-to'g'ri o'qish — Admin (`audit.read`); foydalanuvchi o'zinikini `list_my_security_events()` bilan ko'radi |
| `private.known_devices` | `user_id`, `device_hash` (SHA-256, serverda hisoblanadi), `first_seen_at`, `last_seen_at`; foydalanuvchiga 50 tagacha | ✅ (AUTH-10). Faqat funksiyalar orqali |
| `profiles_masked`, `audit_logs_masked`, `security_events_masked` (ko'rinishlar) | Shaxsiy maydonlarsiz: Technical Administrator uchun | ✅ (M4) |

### Ta'lim va baholash

| Jadval | Holat |
|---|---|
| `modules`, `courses`, `units`, `lessons`, `lesson_versions`, `resources`, `media_assets` | ⏳ |
| `questions` (`source_type`: official, licensed, expert, ai_generated; `source_ref`, `difficulty`), `question_versions` | ⏳ |
| `assessments`, `assessment_forms` (ekvivalent pre/post shakllar), `attempts`, `attempt_answers` | ⏳ |
| `rubrics`, `rubric_criteria`, `rubric_scores` | ⏳ |
| `competencies`, `competency_states` (Boshlang'ich, Rivojlanayotgan, Yetarli, Yuqori) | ⏳ |
| `learning_plans`, `learning_plan_items`, `error_notebook_entries` | ⏳ |
| `assignments`, `submissions`, `submission_versions`, `feedback` | ⏳ |

### Modullarga xos

| Jadval | Modul | Holat |
|---|---|---|
| `video_assets`, `observation_maps`, `video_annotations`, `lesson_analyses` | P | ⏳ |
| `lab_sessions`, `generated_materials` (AI belgisi bilan), `material_versions` | I | ⏳ |
| `exam_simulations`, `exam_sessions` | L | ⏳ |
| `projects`, `project_members`, `project_versions`, `project_reviews`, `project_license_consents`, `competitions`, `competition_entries` | L | ⏳ |
| `portfolio_items`, `practice_evidence`, `school_evaluations`, `guardian_consents` | A | ⏳ |

### AI va bilim bazasi

| Jadval | Holat |
|---|---|
| `ai_providers`, `ai_model_routes` (vazifa → model), `ai_budgets` | ⏳ |
| `ai_runs`, `agent_tasks`, `agent_messages`, `ai_usage` (token, narx, kechikish, xato) | ⏳ |
| `learner_memory` (talaba boshqaradi) | ⏳ |
| `kb_sources` (holat: proposed → ai_checked → expert_approved → published / rejected), `kb_documents`, `kb_document_versions`, `kb_chunks` (`embedding vector`), `kb_citations` | ⏳ |
| `simulation_scenarios`, `simulation_sessions`, `simulation_evaluations` | ⏳ |

### Muloqot, rag'bat, sertifikat, to'lov

| Jadval | Holat |
|---|---|
| `conversations`, `messages`, `message_reads`, `notifications`, `notification_preferences`, `push_subscriptions` | ⏳ |
| `support_tickets`, `ticket_messages`, `faq_items` | ⏳ |
| `xp_events`, `levels`, `badges`, `user_badges`, `streaks`, `ranking_snapshots` | ⏳ |
| `certificates` (raqam, QR kodi, natija, bekor qilish, qayta berish) | ⏳ |
| `orders`, `payment_transactions`, `entitlements`, `downloads`, `refunds` | ⏳ |

### Tadqiqot (`research` sxemasi)

| Jadval | Holat |
|---|---|
| `studies`, `participants` (psevdonim, rozilik holati), `consent_documents` (versiya, 4 til), `consents` (faqat qo'shiladi), `cohorts` (experimental, control), `cohort_assignments` | ⏳ |
| `measurement_points`, `instrument_forms`, `intervention_exposure`, `data_quality_flags`, `exports` | ⏳ |

## 3a. Funksiyalar (REST API orqali chaqiriladi)

`public` sxemasidagi har bir funksiya `/rest/v1/rpc/<nom>` manziliga aylanadi. Kim chaqira olishi aniq `GRANT` bilan berilgan va testdagi ro'yxat bilan solishtiriladi ([rls-defaults.test.ts](../supabase/tests/rls-defaults.test.ts)).

| Funksiya | Kim chaqiradi | Vazifasi | Holat |
|---|---|---|---|
| `health()` | hamma | Salomatlik tekshiruvi: zanjir bazagacha ishlayotganini bildiradi | ✅ (M5) |
| `username_available(username)` | faqat server (`service_role`) | Username band emasligi. Urinishlar chegarasi serverda | ✅ (Phase 1) |
| `create_registration(...)` (17 argument) | faqat server (`service_role`) | Ariza: `pending` profil, ta'lim shakli bilan (`private.normalize_study_form`). Auth hisobi username'ga mos bo'lishi shart (D-45) | ✅ (Phase 1; ta'lim shakli — 20261207110000) |
| `resubmit_registration(...)` (13 argument) | kirgan foydalanuvchi (o'z arizasi) | Qo'shimcha ma'lumot so'ralgan arizani to'ldirib qayta yuborish (ta'lim shakli bilan) | ✅ (Phase 1; 20261207110000) |
| `admin_overview()` | Admin (`users.read`, `all`) | Umumiy ko'rinish: foydalanuvchilar holat/rol bo'yicha, 7 kunlik yangi/faol, top-10 muassasa, beshala modul holati, haqiqiy va sinov buyurtmalari alohida, chat, 14 kunlik faollik (`audit_logs_created_idx`) | ✅ (20261207120000) |
| `admin_analytics(from, to, bucket, filters)` | Admin (`users.read`, `all`) | Statistika va analitika markazi (D-75): KPI (jami, holatlar, bugun/7/30 kun, davrda yangi va faol), bo'laklar bo'yicha dinamika (yangi, jami, faol, modullar, topshiriqlar), modullar, topshiriq va testlar, taqsimot (fakultet, mutaxassislik, kurs, ta'lim shakli, muassasa), portfolio va loyihalar, filtr variantlari. Sinov hisoblari kirmaydi. Xato: `22023` (hint: period/bucket/filters), `PL001` | ✅ (20261209100000) |
| `admin_set_test_account(foydalanuvchi, sinov)` | Admin (`users.manage`, `all`) | Sinov hisobi belgisi (analitikaga kirmaydi), audit `users.marked_test`/`users.unmarked_test`; o'zgarmasa hech narsa yozilmaydi | ✅ (20261209100000) |
| `review_registration(profil, qaror, sabab)` | `registrations.review` (Admin, aal2) | Tasdiqlash (Student roli beriladi), rad etish, ma'lumot so'rash | ✅ (Phase 1) |
| `set_profile_blocked(profil, holat, sabab)` | `users.manage` (Admin, aal2) | Bloklash va blokdan chiqarish | ✅ (Phase 1) |
| `grant_role(foydalanuvchi, rol)`, `revoke_role(foydalanuvchi, rol)` | `users.manage` (Admin, aal2) | Rol berish va olish (qamrovsiz) | ✅ (Phase 1) |
| `bootstrap_admin(...)` | faqat server (`service_role`) | Birinchi faol Admin (D-48); faqat tizimda faol Admin bo'lmaganda. Buyruq: `pnpm --filter @pilla/web admin:create` | ✅ (Phase 1) |
| `create_recovery_code(foydalanuvchi)` | `users.manage` (Admin, aal2) | Parolni tiklash uchun bir martalik kod (24 soat; bazada faqat xeshi; avvalgi kod bekor bo'ladi); o'zi uchun emas (D-56) | ✅ baza (Phase 1); sahifa ⏳ |
| `can_manage_users()`, `admin_create_account(foydalanuvchi, username, telefon, ism, familiya, otasining ismi, rol, til)` | `users.manage` (Admin, aal2) | Emailsiz hisob: faol profil, rol (Admin emas — `PL002`), bir martalik faollashtirish kodi (D-56 jadvali, 7 kun) va audit bitta tranzaksiyada; Auth yozuvi shu username manzili bilan, 10 daqiqadan yosh, profilsiz (`PL005`); band telefon — `PL011` (D-72) | ✅ baza; sahifa ✅ (`/{til}/admin/users/new`) |
| `consume_recovery_code(username, kod)`, `revoke_user_sessions(foydalanuvchi)` | faqat server (`service_role`) | Kodni bir marta ishlatish; parol o'zgargach barcha seanslarni tugatish (D-56) | ✅ baza (Phase 1); server ⏳ |
| `list_my_sessions()` | kirgan foydalanuvchi (faqat o'zi) | O'z seanslari: qurilma, manzil, daraja, oxirgi faollik, muddat, joriy seans belgisi (JWT `session_id`) | ✅ baza (AUTH-09); sahifa ⏳ |
| `end_my_session(seans)`, `end_my_other_sessions()` | kirgan foydalanuvchi | O'z seansini (joriysini ham) yoki joriydan boshqa hammasini tugatish; audit. Joriy seans noma'lum bo'lsa `PL002` | ✅ baza (AUTH-09); sahifa ⏳ |
| `admin_end_user_sessions(foydalanuvchi)` | `users.manage` (Admin, aal2) | Foydalanuvchining barcha seanslarini tugatish; o'zi uchun emas (`PL003`); audit nol seansda ham yoziladi | ✅ baza (AUTH-09); sahifa ⏳ |
| `record_security_event(foydalanuvchi, tur, qurilma, brauzer, ip, tafsilot)` | faqat server (`service_role`) | Xavfsizlik hodisasini yozish. Foydalanuvchi bo'sh bo'lishi mumkin (noma'lum hisob); noto'g'ri qiymat — `22023`, foydalanuvchi yo'q — `PL001` | ✅ baza (AUTH-10); server ⏳ |
| `register_device(foydalanuvchi, qurilma, brauzer, ip)` | faqat server (`service_role`) | Qurilmani ro'yxatga olish: foydalanuvchining boshqa tanish qurilmasi bor-u, bu yangi bo'lsa `true` qaytadi va `new_device_login` hodisasi yoziladi; birinchi qurilma jim saqlanadi | ✅ baza (AUTH-10); server ⏳ |
| `list_my_security_events(chegara)` | kirgan foydalanuvchi (faqat o'zi) | O'z xavfsizlik hodisalari, yangisi birinchi (1–200); qurilma xeshi va tafsilot qaytarilmaydi | ✅ baza (AUTH-10); sahifa ⏳ |
| `create_institution(nom)`, `update_institution(muassasa, nom)`, `set_institution_archived(muassasa, arxiv)` | `settings.manage` (Admin, aal2) | Muassasalar ma'lumotnomasini yuritish (D-47): nom (`uz` majburiy, 4 til, 200 belgigacha) tozalanadi; o'zbekcha nom yagona (`PL013`); arxivlash yangi arizalarda ko'rsatmaydi, mavjud profillarga tegmaydi; audit | ✅ baza (D-47); sahifa ⏳ |
| `issue_email_verification(foydalanuvchi)`, `confirm_email(token)` | faqat server (`service_role`) | Email tasdiqlash (AUTH-05): 24 soatlik bir martalik token (bazada faqat xeshi); yaroqsiz token — bo'sh javob; audit. Email kiritilmagan yoki tasdiqlangan bo'lsa `PL002` | ✅ baza; server va sahifa ⏳ |
| `issue_email_recovery(username yoki email)`, `consume_email_recovery(token)` | faqat server (`service_role`) | Email orqali parol tiklash (AUTH-07): faqat tasdiqlangan emailli hisobga 1 soatlik bir martalik token; mos hisob yo'q bo'lsa bo'sh natija (oshkor qilinmaydi); hodisa va audit | ✅ baza; server va sahifa ⏳ |
| `email_token_valid(token, maqsad)` | faqat server (`service_role`) | Tokenni ishlatmasdan tekshirish (havola sahifasi uchun) | ✅ baza |
| `grant_sensitive_access(grantee, subject, sabab, soat)`, `revoke_sensitive_access(ruxsat)` | `users.manage` (Admin, aal2) | Technical Administrator'ga bitta foydalanuvchi bo'yicha 1–168 soatlik to'liq kirish berish va muddatidan oldin bekor qilish; sabab majburiy; audit. Faqat faol Technical Administrator'ga (`PL002`) | ✅ baza (RBAC-04); sahifa ⏳ |
| `read_sensitive_profile(subject)` | faol Technical Administrator (ruxsati bor) | Niqobsiz to'liq profil. Har chaqiruv auditga yoziladi; ruxsat yo'q, tugagan yoki bekor qilingan bo'lsa `PL001` | ✅ baza (RBAC-04); sahifa ⏳ |
| `video_upload_status()` | kirgan faol foydalanuvchi | Yopiq video yuklash holati: yoqilganmi, chegaralar, o'zi ishlatgan son va hajm | ✅ baza; sahifa ⏳ |
| `set_video_upload_settings(yoqish, fayl hajmi, fayllar soni, umumiy hajm)` | `settings.manage` (Admin, aal2) | Yuklashni yoqish/o'chirish va chegaralarni o'zgartirish (berilmagan qiymat o'zgarmaydi); bucket hajm chegarasi ham yangilanadi; audit | ✅ baza |
| `purge_security_events(muddat)` | faqat server (`service_role`) | Berilgan muddatdan eski `security_events` qatorlarida `ip`, `user_agent`, `device_hash` va `metadata` ni tozalaydi (qator qoladi); o'zgargan qatorlar sonini qaytaradi; audit. Rejalashtirilgan ish yoqilmagan | ✅ mexanizm; muddat — egasi belgilaydi (B-05) |
| `anonymize_profile(foydalanuvchi)` | `users.manage` (Admin, aal2) yoki server (`service_role`) | Shaxsiy maydonlarni qaytarib bo'lmas tozalaydi, holat `deleted`, seanslar va qurilma/email/tiklash tokenlari o'chadi, rollar va vaqtinchalik to'liq kirish bekor qilinadi, audit. O'zi (`PL003`), allaqachon anonim (`PL002`), oxirgi faol Admin (`PL004`) rad etiladi | ✅ mexanizm; Auth va Storage qismi — server |
| `assign_expert(expert, muassasa, modul, guruh)`, `revoke_expert_assignment(biriktirish)` | `users.manage` (Admin, aal2) | Expert'ni muassasa (+ ixtiyoriy guruh) va modul bo'yicha biriktirish va bekor qilish; audit. Faqat faol Expert'ga (`PL002`), o'ziga emas (`PL003`), bir xil faol biriktirish takrorlanmaydi (`PL002`) | ✅ baza (D-64); sahifa ⏳ |
| `submit_school_evaluation(yo'l, sha256, tur, hajm)` | kirgan faol foydalanuvchi (faqat o'z yo'li) | Maktab baho hujjatini topshirish (D-65): obyekt `practice-documents` da mavjud bo'lishi shart; tur va hajm Storage bilan solishtiriladi; audit (xesh bilan). Xeshni server hisoblab beradi — baza tekshira olmaydi | ✅ baza; server va sahifa ⏳ |
| `review_school_evaluation(hujjat, qaror, izoh)` | biriktirilgan Expert (aal2) yoki Admin | `approved` yoki `rejected` (rad etishda izoh majburiy); faqat `pending` dan; o'z hujjatini baholab bo'lmaydi (`PL003`); ruxsat/hujjat yo'q — `PL001`; audit | ✅ baza |
| `practice_document_upload_status()`, `set_practice_document_settings(yoqish, fayl hajmi, fayllar soni)` | foydalanuvchi / `settings.manage` (Admin, aal2) | Hujjat yuklash holati va chegaralari (standart: yoqilgan, 10 MiB, 20 fayl — vaqtincha) | ✅ baza |
| `rate_limit_hit(kalit, oyna, qiymat)`, `orphan_auth_user_id(username)` | faqat server (`service_role`) | Urinishlar hisoblagichi (kalit — xesh); ariza yaratilmay qolgan Auth hisobini topish (D-51) | ✅ (Phase 1) |

**Seans tugatilgach nima to'xtaydi.** Tugatilgan seansning kirish tokeni (JWT) muddati tugaguncha (1 soat) PostgREST'da imzo bo'yicha yaroqli, shuning uchun `private.is_active()` va `private.has_permission()` tokendagi `session_id` seansi hali borligini ham tekshiradi (migratsiya `20261130210000_session_bound_access.sql`). Shu ikki funksiyaga tayanadigan hamma narsa — RLS siyosatlari, ko'rinishlar, Admin va Technical Administrator funksiyalari — seans tugatilishi bilan darhol to'xtaydi. `session_id` da'vosi bo'lmagan token (server kalitlari) avvalgidek ishlaydi. To'xtamaydi: Auth'ning o'z `/auth/v1/user` manzili (tokenni o'zi tekshiradi) va faqat `auth.uid()` ga tayanadigan egalik funksiyalari (`list_my_sessions`, `end_my_session`, `list_my_security_events`) — ular faqat foydalanuvchining o'z ma'lumotini beradi. `20261130160000_sessions.sql` izohidagi "baza holatni har so'rovda tekshiradi" degan jumla faqat holat (status, rol) uchun to'g'ri edi, seans uchun emas; fayl tahrirlanmaydi.

**Modul kodlari** (texnik qaror; manba: `packages/shared/src/v2/access.ts`, `MODULES`; interfeysda modul to'liq nomi bilan ko'rsatiladi): `pedagogical_observation` — Pedagogik kuzatuv, `innovative_lessons` — Innovatsion va integratsion yondashuv asosida amaliy darslar, `linguistic_knowledge` — Lingvistik bilimlarni mustahkamlash, `project_learning` — Loyiha asosida mustaqil ta'lim, `practice_portfolio` — Amaliyotga joriy qilish.

**Expert qamrovi (D-64).** `private.is_assigned_expert(talaba, modul)` — kelajakdagi topshiriq va baho siyosatlari tayanadigan yordamchi: so'rov egasi Expert (aal2), talaba tasdiqlangan, faol biriktirish talabaning muassasasiga (va guruh berilgan bo'lsa — guruhiga, katta-kichik harfga qaramay) hamda modulga mos. Expert talabaning profilini to'g'ridan-to'g'ri o'qiy olmaydi: faqat niqoblangan `assigned_students` ko'rinishini.

**Maktab o'qituvchisi bahosi hujjati (D-65, 07-A).** Yopiq bucket `practice-documents` (PDF, JPEG, PNG; yo'l `<user_id>/<uuid>.(pdf|jpg|png)`), migratsiya `20261201120000_school_evaluations.sql`. Egasi yuklaydi va ko'radi; biriktirilgan Expert (`is_assigned_expert(egasi, 'practice_portfolio')`, aal2) va Admin (`practice.review`) ko'radi; fayl yangilanmaydi, topshirilgan faylni egasi o'chira olmaydi. `school_evaluations`: `student_id`, `object_path`, `sha256`, `mime_type`, `size_bytes`, `status` (`pending` → `approved`/`rejected`), `submitted_at`, `reviewed_by`, `reviewed_at`, `review_note` (rad etishda majburiy). Yo'l, xesh, tur, hajm va egasi yaratilgandan keyin o'zgarmaydi (trigger), qarorni qayta o'zgartirib bo'lmaydi, qator o'chirilmaydi; holat faqat `review_school_evaluation` orqali o'tadi. Talaba o'zinikini, biriktirilgan Expert biriktirilganlarni, Admin hammasini ko'radi.

- **Xesh serverda:** baza faylni o'qiy olmaydi, shuning uchun xeshni server yuklangan fayldan hisoblab, foydalanuvchi sessiyasi bilan `submit_school_evaluation` ga beradi. Foydalanuvchi RPC'ni to'g'ridan-to'g'ri chaqirsa xeshni o'zi yozishi mumkin: baza faqat hajm va turni Storage metama'lumoti bilan solishtiradi. Qat'iy kafolat kerak bo'lsa funksiyani `service_role` ga o'tkazish mumkin (alohida qaror).
- **Maxfiylik:** skaner qilingan baho varaqasida maktab o'quvchilarining ismi va o'qituvchining shaxsiy ma'lumoti bo'lishi mumkin; voyaga yetmaganlar surati bo'lsa, huquqiy talablar (B-05) aniqlanmaguncha yuklash tavsiya etilmaydi. Yuklash standart holatda yoqilgan (hujjat, video emas), Admin o'chira oladi. Anonimlashtirishda (`anonymize_profile`) bu hujjatlar hali qamralmagan: yopiq video kabi server Storage API bilan o'chiradi, `school_evaluations` qatorlari esa faqat qo'shiladi.
- **Qurilmagan:** portfolio, amaliyot dalillari va modulning qolgan jadvallari (umumiy yadro qarori — ticket 10 — ochiq).

**Admin portfoliosi (egasining qarori, 2026-12-01; docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md).** Migratsiya `20261201130000_admin_portfolio.sql`. Loyiha boshqaruvchisining yutuqlari (sertifikat, diplom, mukofot) ochiq sahifada; tahrirlash faqat Admin (`content.manage`, `all`, aal2). Talabaning amaliyot portfoliosi emas.

- `portfolio_achievements`: `category` (`certificate`, `diploma`, `award`, `copyright` — EHM dasturi guvohnomasi, `other`), `title`, `issuer`, `issued_on`, `description`, `revision`, `original_path` (`<id>/<revision>.pdf`), `sha256`, `size_bytes`, `page_count` (1–20, faqat `ready` da), `page_rotation` (0/90/180/270 — rasm chizishda burish, `set_portfolio_rotation`), `preview_status` (`pending` → `ready`/`failed`, xato matni bilan), `status` (`draft`/`published`; e'lon faqat `ready` da), `sort_order`, `created_by`, `published_at`. Jadvalni faqat Admin o'qiydi; yozish faqat funksiyalar orqali, har biri audit (`portfolio.*`).
- Funksiyalar: `create_portfolio_achievement`, `update_portfolio_achievement`, `replace_portfolio_original` (yangi reviziya → qoralama, rasmlar qayta), `complete_portfolio_previews` (hamma sahifa rasmi bucket'da bo'lishi shart), `fail_portfolio_previews`, `restart_portfolio_previews`, `set_portfolio_achievement_status`, `delete_portfolio_achievement`. Ochiq: `published_portfolio_achievements()` (anon ham) — faqat e'lon qilinganlar, yo'l/xesh/muallifsiz.
- Bucketlar (hammasi yopiq): `portfolio-originals` (PDF, 20 MB; faqat Admin), `portfolio-previews` (JPEG, 5 MB; `<id>/<revision>/<n>.jpg`; e'lon qilingan yutuqning joriy reviziyasi sahifalari hammaga, qolgani Admin'ga — `private.portfolio_preview_public`), `portfolio-profile` (bitta `owner` obyekti — loyiha boshqaruvchisi surati; hammaga o'qiladi, Admin yozadi). Repozitoriy ochiq bo'lgani uchun hujjat va surat kodda emas, Storage'da.
- Rasmlarni Admin brauzeri pdf.js bilan chizadi; server PDF'ni ochmaydi. Asl PDF o'zgartirilmaydi.

**Ichki chat (20261207100000).** Telegram'ga o'xshash ichki chat (Telegram integratsiyasi emas). Jadvallar: `ch_threads`
(`owner_id` — talaba, `subject`, `status` open/closed, `last_message_at`), `ch_messages` (`author_id`, `body` ≤ 4000,
`file_id`, `client_id` — takroriy yuborishdan himoya, `hidden_at`/`hidden_by`/`hidden_reason` — moderatsiya), `ch_files`
(`chat-files` bucket, ≤ 10 MiB, PDF/rasm/hujjat), `ch_reads` (o'qilganlik), `private.ch_uploads`. RLS faqat SELECT: egasi
o'z suhbatini, Admin (`messages.admin`) hammasini; **yashirilgan xabar va uning fayli faqat Admin'ga** — egasi
`ch_hidden_messages()` orqali faqat belgini (matnsiz) ko'radi. Yozish: `ch_start_thread`, `ch_send`, `ch_set_status`,
`ch_hide_message`, `ch_mark_read`, `ch_can_upload`; `ch_attach_file` — faqat server (`service_role`) faylni tekshirgandan
keyin; `ch_file_for_download`; `ch_threads_list`, `ch_unread_count`. Spam chegarasi bazada (daqiqasiga 20 xabar, soatiga 10
suhbat). Har amal audit (`chat.*`).

**Analitika (20261209100000, D-75).** `private.analytics_activity_days(day, user_id)` — o'tgan kunlarning faol foydalanuvchilari (Toshkent sanasi), `private.analytics_rollup_state(last_day)` — oxirgi yig'ilgan kun; ikkalasida RLS yoqilgan va API rollariga (anon, authenticated, service_role) hech qanday huquq yo'q. Manba `private.analytics_activity_source(since, until)`: `auth.audit_log_entries` (login, token_refreshed, user_signedup), `audit_logs`, L-1, P, I, L-2, A va chat jadvallari. `private.analytics_rollup()` advisory lock bilan kechagacha bo'lgan kunlarni bir marta yozadi (`on conflict do nothing`). Vaqt indekslari: `profiles.created_at`, `lg_attempts.created_at`, `lg_test_attempts.submitted_at`, `lg_lecture_progress.completed_at`, `lg_essays.submitted_at`, `po_observations.submitted_at`, `il_lessons.submitted_at`, `pj_projects.created_at`, `pp_submissions.submitted_at`, `pp_portfolio_items.submitted_at`, `ch_messages.created_at`. Qaytarish: [rollback/20261209100000_admin_analytics.down.sql](../supabase/rollback/20261209100000_admin_analytics.down.sql).

**L-1 kontentini boshqarish (20261210100000, D-76).** `lg_sections(code pk ~ '^[a-z][a-z0-9_]{1,39}$', position, title jsonb, description jsonb — kalitlar uz/uz-Cyrl/ru/en, uz majburiy; status active|archived)` — RLS: faol bo'lim faol foydalanuvchiga, hammasi muharrirga; `lg_lectures/lg_exercises/lg_tests/lg_essay_tasks.section` → tashqi kalit (avvalgi CHECK o'rniga). `lg_lectures.parent_id` (bir daraja), `lg_exercises.position` (yangi mashq guruh oxiriga). Holatlarga `review` qo'shildi. Funksiyalar: `lg_save_section(code, title, description, position, create)`, `lg_set_section_status(code, status)` (`PL002 published` — chop etilgan kontent bor), `lg_delete_section(code)` (`PL002 in_use`), `lg_sections_manage()`, `lg_reorder(kind section|lecture|exercise, ids)` — faqat Admin; `lg_restore_revision(kind, id, revision, current)` (`PL002 stale`), `lg_delete_essay_task(id)`; `lg_save_lecture` ga `p_parent` (`22023 parent`), `lg_delete_lecture` → `PL002 children`/`media`; `lg_topics()` → `parent_id`; `lg_revision_history('test', id)`. Trigger `private.lg_section_publish_guard` — arxivdagi bo'limga chop etish taqiqi (`PL002 section_archived`). Qaytarish: [rollback/20261210100000_linguistic_admin_content.down.sql](../supabase/rollback/20261210100000_linguistic_admin_content.down.sql).

**L-1 mavzu materiallari (20261210110000, D-76).** `lg_media(id, lecture_id → lg_lectures, object_path unique, file_name, alt_text ≤ 300, mime_type — PNG/JPEG/PDF/DOCX/PPTX/XLSX, size_bytes ≤ 10 MiB, sha256, uploaded_by)` — RLS: `exists (select 1 from lg_lectures where id = lecture_id)` (mavzu ko'rinsa — material ham). `private.lg_media_uploads` — band qilingan yo'llar (15 daqiqa), API rollariga huquq yo'q. `lg_media_reserve(lecture, ext, size)` → yo'l (muharrir, qoralama, mavzuda biriktirilgan + yuklanayotgan < 30, soatiga biriktirilgan + band < 60 — `PL002 limit`, `PL004 hour`, `22023 type/size`); `lg_attach_media(path, name, alt, sha256, mime, size)` — faqat service_role, band qilish bir marta, mavzu qulflanib chegara qayta tekshiriladi, Storage o'lchami/turi solishtiriladi; `lg_update_media(id, name, alt)`, `lg_delete_media(id) → object_path` (`PL002 not_draft`). Yopiq `lg-media` bucketi (foydalanuvchi siyosati yo'q). Audit `linguistics.media_attached/updated/deleted`. Qaytarish: [rollback/20261210110000_linguistic_media.down.sql](../supabase/rollback/20261210110000_linguistic_media.down.sql).

**L-1 kontent tarixi (20261208130000, D-74).** `lg_revisions` (`entity_kind` lecture/exercise/essay_task, `entity_id`, `revision` — almashtirilgan versiya, `content` jsonb — xizmat ustunlarisiz mazmun, mashqda `answer`, `status`, `edited_by`/`edited_at`, `reviewer_id`/`reviewed_at` — o'sha versiyaning ekspert belgisi, `replaced_by`/`replaced_at`; unique (kind, id, revision)). Yozuvchi — `AFTER UPDATE` trigger (`private.lg_record_revision`), faqat mazmun o'zgarsa; `AFTER DELETE` — tarix o'chadi. RLS yoqilgan, API rollariga huquq yo'q; o'qish `lg_revision_history(p_kind, p_id, p_limit)` (Admin yoki biriktirilgan Expert, `changed` maydonlari bilan).

**Chat: o'qilganlik va qidiruv (20261208120000, D-73).** `ch_read_receipt(p_thread) → timestamptz` — egasiga boshqa o'quvchilarning
eng so'nggi `last_read_at`, Admin'ga egasiniki (`ch_can_read` talab qilinadi). `ch_threads_list` ga `p_query text default null`
qo'shildi: 2 belgidan qisqa — e'tiborsiz, 100 gacha qirqiladi, `% _ \` ekranlanadi; mavzu yoki ko'rinadigan xabar matni
(yashirilgani faqat Admin uchun). Yangi jadval yo'q, RLS o'zgarmaydi.

**Bildirishnomalar (20261207130000).** `notifications` (`recipient_id`, `kind`, `entity_type`/`entity_id`, `link` — ilova
ichidagi nisbiy manzil, `actor_id`, `metadata`, `read_at`, `seq`). Yozuvchi — `audit_logs` dagi `AFTER INSERT` trigger
(`private.notify_from_audit`): faqat xaritadagi amallar (`registrations.approved`, `po.submission_reviewed`,
`integration.lesson_reviewed`, `projects.decided`/`evaluated`/`member_invited`, `practice.enrolled`/`reviewed`/
`assessment_confirmed`/`assessment_returned`, `experts.assigned`) egasiga aylanadi; bajaruvchi o'ziga olmaydi; xatosi asosiy
amalni bekor qilmaydi. `users.anonymized` — hisob bildirishnomalari o'chadi. RLS faqat SELECT (o'zinikini, faol hisob);
funksiyalar: `notifications_list(limit, before)` (kursor), `notifications_unread_count()`, `notifications_mark_read(id|null)`.
Chat bu yerga kirmaydi.

Xato kodlari (SQLSTATE; manba: `packages/shared` — `DATABASE_ERRORS`): `PL001` topilmadi yoki ruxsat yo'q · `PL002` holat mos emas · `PL003` o'z hisobi ustidan amal · `PL004` oxirgi faol Admin · `PL005` Auth hisobi username'ga mos emas (ichki) · `PL010` username band · `PL011` telefon band · `PL012` email band · `PL013` muassasa nomi band. Matnni interfeys foydalanuvchi tilida ko'rsatadi.

**Kamida bitta faol Admin** ([ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) §3): trigger bilan — o'zgarish qaysi yo'l bilan kiritilishidan qat'i nazar (funksiya, server, to'g'ridan-to'g'ri SQL). Admin tarkibini o'zgartiradigan amallar navbat bilan bajariladi: ikki Admin bir vaqtda bir-birining rolini olib tashlay olmaydi (D-49).

## 3b. Yopiq videolar (Supabase Storage)

Egasi qarori 08-A: yopiq Storage + RLS + server bergan qisqa muddatli imzolangan havola; MP4/H.264 (Range bilan ko'rish); keyin HLS'ga o'tish imkoni saqlanadi. Migratsiya: `20261201090000_private_video_storage.sql`.

| Narsa | Qiymat |
|---|---|
| Bucket | `private-videos`, `public = false`, `allowed_mime_types = ['video/mp4']` |
| Yo'l sxemasi | `<user_id>/<uuid>.<ext>`, hozir `ext = mp4`. HLS'da bo'lak va ro'yxat fayllarini server `service_role` bilan `<user_id>/<uuid>/...` ostida yozadi; o'qish siyosati faqat birinchi papka bo'yicha, shuning uchun sxema o'zgarmaydi |
| Yuklash | Egasi o'z papkasiga (RLS: faol hisob + yuklash yoqilgan + son va hajm chegarasi). **Standart holatda O'CHIQ**: voyaga yetmaganlar ko'ringan videolarni yuklash huquqiy talablar aniqlanmaguncha yopiq; Admin `set_video_upload_settings` bilan yoqadi |
| Ko'rish, o'chirish | Egasi o'zinikini; Admin (`practice.review`, hammasi, aal2) hammasini. Biriktirilgan Expert — hozircha yo'q (Expert biriktirish qarori ochiq). Technical Administrator, boshqa foydalanuvchi va `anon` — yo'q |
| Chegaralar | `private.video_upload_settings` (bitta qator): fayl hajmi (bucket `file_size_limit` ga ham yoziladi), foydalanuvchiga fayllar soni va umumiy hajm. Boshlang'ich qiymatlar (500 MiB, 20 fayl, 5 GiB) vaqtincha — **egasi tasdiqlaydi** |
| Imzolangan havola | Serverda (WEB): kirish huquqini tekshirgach yaratadi; havola egasini tekshirmaydi, shuning uchun muddati qisqa bo'lishi kerak |
| Metama'lumot jadvali | Qurilmadi: qaror talab qilmaydi; modulga xos jadvallar (`observation_maps` va b.) ochiq qarorlarga bog'liq |

Cheklov: bazadagi siyosat fayl turini yo'l kengaytmasi bilan cheklaydi, mazmunini emas (Storage fayl mazmunini tekshirmaydi, virus tekshiruvi yo'q). Hajm chegarasini Storage xizmatining o'zi amal qildiradi; son va umumiy hajm — siyosat (yuklash boshlanganda, metama'lumotdagi `size` bo'yicha).

## 3c. Shaxsiy ma'lumotni saqlash va anonimlashtirish

**Saqlash muddati kodda yozilmagan: uni egasi va huquqshunos belgilaydi (B-05).** Quyida faqat mexanizm va nima tozalanishi.

| Ma'lumot | Anonimlashtirishda (`anonymize_profile`) | Muddat bo'yicha (`purge_security_events`) |
|---|---|---|
| `profiles`: ism, familiya, otasining ismi, telefon, email, tug'ilgan sana va joy, muassasa, fakultet, yo'nalish, kurs, guruh | tozalanadi (`NULL`); `username` → `deleted_<id>`; holat `deleted`, `deleted_at` qo'yiladi | — |
| `auth.sessions`, `private.known_devices`, `private.email_tokens`, `private.recovery_codes` | o'chiriladi | — |
| `security_events`: `ip`, `user_agent`, `device_hash`, `metadata` | tozalanadi | tozalanadi (muddatdan eski qatorlar) |
| `security_events`: tur, vaqt, foydalanuvchi kaliti | qoladi (iz) | qoladi |
| `user_roles`, `sensitive_access_grants` | bekor qilinadi (yozuv qoladi) | — |
| `audit_logs` (shu jumladan `ip` va `user_agent`), `registration_reviews` (qaror sababi) | **qoladi** — faqat qo'shiladigan jadvallar; ularning ichidagi shaxsiy maydonlar uchun alohida qaror kerak (B-05) | — |
| Yopiq video fayllari (`private-videos/<user_id>/`) | bazada emas: server Storage API bilan o'chiradi (SQL bilan qatorni o'chirish faylni qoldiradi) | — |
| Auth hisobi | server **yumshoq** o'chiradi (`should_soft_delete`): qattiq o'chirishni `profiles.id → auth.users.id` (`on delete restrict`) rad etadi; yumshoq o'chirish Auth'dagi email va telefonni bo'shatadi | — |

`security_events` faqat qo'shiladi, lekin UPDATE faqat shaxsiy maydonlarni bo'shatishga ruxsat beradi (boshqa o'zgarish, DELETE va TRUNCATE rad etiladi); API rollarida UPDATE huquqi yo'q.

## 4. Migratsiyalar

**2-versiya (manba):** [supabase/migrations/](../supabase/migrations) — hisob, ruxsatlar va audit ([M2_REPORT.md](M2_REPORT.md)), RLS ([M4_REPORT.md](M4_REPORT.md)), ro'yxatdan o'tish va hisoblarni boshqarish (Phase 1). Testlar: [supabase/tests/](../supabase/tests) (jarayon ichidagi PostgreSQL va haqiqiy Supabase).

**1-versiya (Drizzle, eski server olib tashlanmaguncha saqlanadi):**

`apps/api/drizzle/0000_identity_access_audit.sql` va `0001_append_only_and_access_seed.sql`: `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs` va faqat qo'shiladigan trigger. Phase 1 da Supabase formatiga ko'chiriladi: `users` → `profiles` (`auth.users` ga bog'langan), rollar 4 taga.
