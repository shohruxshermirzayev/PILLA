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
| Faqat qo'shiladigan | `audit_logs`, `security_events`, `attempt_answers`, `payment_transactions`, `downloads`, `agent_messages`, `ai_usage`: yangilash, o'chirish va tozalash trigger bilan taqiqlangan |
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
| `profiles` | `id` (= auth.users.id), `username`, `phone`, `first_name`, `last_name`, `patronymic`, `institution_id`, `faculty_id`, `specialization_id`, `course_year`, `group_name`, `birth_date`, `birth_place`, `status` (pending, active, rejected, info_requested, blocked, deleted), `locale`, `theme` | 🔁 Qisman (M2): `id`, `username`, `phone`, `status`, `locale`, `theme`, `is_test_account`, vaqt ustunlari. Ro'yxatdan o'tish maydonlari ⏳ (Phase 1) |
| `registration_reviews` | `profile_id`, `decision`, `reason`, `decided_by`, `decided_at` | ⏳ |
| `institutions`, `faculties`, `specializations` | Nom (ko'p tilli), holat | ⏳ |
| `roles`, `permissions`, `role_permissions` | Kod, tavsif, qamrov; `roles.requires_mfa` | ✅ (M2): 4 rol, 18 ruxsat, `masked` qamrovi |
| `user_roles` | `user_id`, `role_code`, `granted_by`, `revoked_at` | ✅ (M2) |
| `expert_assignments` | `expert_id`, `student_id` yoki `group`, `active_from`, `active_to` | ⏳ |
| `sensitive_access_grants` | `grantee_id`, `subject_id`, `reason`, `expires_at`, `granted_by` | ⏳ |
| `audit_logs` | `actor_id`, `action`, `entity_type`, `entity_id`, `metadata`, `ip` | ✅ (M2; trigger bilan) |
| `security_events` | Kirish urinishlari, yangi qurilma, shubhali faollik | ⏳ |
| `profiles_masked`, `audit_logs_masked` (ko'rinishlar) | Shaxsiy maydonlarsiz: Technical Administrator uchun | ✅ (M4) |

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

## 4. Migratsiyalar

**2-versiya (manba):** [supabase/migrations/](../supabase/migrations) — hisob, ruxsatlar va audit ([M2_REPORT.md](M2_REPORT.md)). Testlar: [supabase/tests/](../supabase/tests) (jarayon ichidagi PostgreSQL va haqiqiy Supabase).

**1-versiya (Drizzle, eski server olib tashlanmaguncha saqlanadi):**

`apps/api/drizzle/0000_identity_access_audit.sql` va `0001_append_only_and_access_seed.sql`: `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs` va faqat qo'shiladigan trigger. Phase 1 da Supabase formatiga ko'chiriladi: `users` → `profiles` (`auth.users` ga bog'langan), rollar 4 taga.
