> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [DATABASE_SCHEMA.md](../DATABASE_SCHEMA.md), [ERD.md](../ERD.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 08. Ma'lumotlar bazasi

Ma'lumotlar bazasi: PostgreSQL 18 yoki yangiroq (D-24). Bu hujjat jadvallarning mantiqiy tuzilishini beradi; aniq ustun turlari va indekslar migratsiyalarda yoziladi (`apps/api/drizzle/`), sxema kodi esa `apps/api/src/database/schema/` da.

**Amalga oshirilgan (F0):** `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs`. Qolgan jadvallar o'z fazasida qo'shiladi.

Amalga oshirishda aniqlashtirilgan joylar:

- `roles` va `permissions` da kalit `id` emas, kodning o'zi (`code`): ro'yxat kichik va kodlar barqaror.
- `users.stage_id` o'rniga `users.stage_number` (1–5): bosqich raqami yetarli, `stages` jadvali F3 da qo'shiladi.
- `users.phone` va `users.password_hash` faqat o'chirilgan hisobda bo'sh bo'ladi: raqam bo'shaydi va egasi qayta ro'yxatdan o'ta oladi.
- `user_roles` yozuvi o'chirilmaydi: rol olib tashlanganda `revoked_at` va `revoked_by` to'ldiriladi.

## 1. Umumiy qoidalar

| Qoida | Tavsif |
|---|---|
| Nomlar | Jadval va ustunlar ingliz tilida, `snake_case`, jadvallar ko'plikda |
| Kalit | `id` — UUID v7 (vaqt bo'yicha tartiblangan), bazaning `uuidv7()` funksiyasi bilan |
| Vaqt | `timestamptz`, UTC da saqlanadi; ko'rsatishda Toshkent vaqti |
| Vaqt ustunlari | Har jadvalda `created_at`; o'zgaradigan jadvallarda `updated_at` |
| O'chirish | Foydalanuvchi kontenti yumshoq o'chiriladi (`deleted_at`); tadqiqot ma'lumoti o'chirilmaydi |
| Ko'p tilli matn | `jsonb`: `{"uz": "...", "ru": "...", "en": "..."}`; `uz` majburiy |
| Pul | Butun son, so'mda (`amount_uzs`) |
| Faqat qo'shiladigan jadvallar | `activity_events`, `audit_logs`, `attempt_answers`, `stage_transitions`, `payment_transactions`, `downloads`: yangilash, o'chirish va tozalash bazadagi trigger bilan taqiqlangan (`pilla_forbid_mutation()`) |
| Versiyalanadigan obyektlar | Dars, savol, baholash vositasi, rubrika, kompetensiyalar ramkasi, bosqich mezonlari, rozilik hujjati |

## 2. Asosiy bog'lanishlar

```mermaid
erDiagram
    institutions ||--o{ faculties : has
    faculties ||--o{ specializations : has
    users ||--|| user_profiles : has
    institutions ||--o{ user_profiles : studies_at
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned
    users ||--o{ consents : accepts
    users ||--o{ attempts : takes
    assessments ||--o{ assessment_versions : versioned
    assessment_versions ||--o{ assessment_items : contains
    question_versions ||--o{ assessment_items : used_in
    assessment_versions ||--o{ attempts : of
    attempts ||--o{ attempt_answers : contains
    courses ||--o{ units : has
    units ||--o{ lessons : has
    lessons ||--o{ lesson_versions : versioned
    users ||--o{ lesson_progress : tracks
    competencies ||--o{ competency_links : linked
    users ||--o{ projects : owns
    projects ||--o{ project_members : has
    projects ||--o{ project_versions : has
    project_versions ||--o{ project_files : contains
    projects ||--o{ entitlements : grants
    users ||--o{ entitlements : holds
    users ||--o{ orders : places
    users ||--o{ practice_submissions : submits
    users ||--o{ portfolio_items : collects
    users ||--o{ mentor_assignments : mentee
    users ||--|| conversations : has
    conversations ||--o{ messages : contains
    users ||--o{ stage_transitions : advances
    studies ||--o{ study_cohorts : has
    studies ||--o{ measurement_points : has
    users ||--o{ activity_events : generates
```

## 3. Hisob va kirish

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `users` | `username` (yagona, harf farqsiz), `phone` (yagona, E.164), `password_hash`, `status`, `stage_id`, `locale`, `theme`, `is_test_account`, `verified_at`, `last_login_at` | `status`: `pending`, `active`, `blocked`, `deleted` |
| `user_profiles` | `user_id`, `first_name`, `last_name`, `patronymic`, `birth_date`, `birth_place`, `institution_id`, `faculty_id`, `specialization_id`, `course_year`, `group_name` | Bir foydalanuvchiga bitta |
| `user_profile_history` | `user_id`, o'qish joyi ustunlari, `valid_from`, `valid_to` | O'qish joyi o'zgarishi tarixi |
| `institutions` | `name` (ko'p tilli), `short_name`, `region`, `status` | `status`: `approved`, `pending` |
| `faculties` | `institution_id`, `name`, `status` | |
| `specializations` | `faculty_id`, `name`, `code`, `status` | |
| `roles` | `code`, `name` | `user`, `mentor`, `admin` |
| `permissions` | `code`, `description` | |
| `role_permissions` | `role_id`, `permission_id`, `scope` | `scope`: `own`, `assigned`, `all` |
| `user_roles` | `user_id`, `role_id`, `scope_type`, `scope_id`, `granted_by` | Qamrov ustunlari kelajakdagi rollar uchun |
| `sessions` | `user_id`, `token_hash`, `ip`, `user_agent`, `expires_at`, `revoked_at`, `last_seen_at` | Token ochiq holda saqlanmaydi |
| `telegram_links` | `user_id`, `telegram_user_id` (yagona), `verified_phone`, `linked_at`, `notifications_enabled` | |
| `verification_codes` | `user_id`, `purpose`, `code_hash`, `channel`, `expires_at`, `attempts`, `consumed_at` | `purpose`: ro'yxat, tiklash, Admin kirishi |
| `recovery_requests` | `user_id`, `method`, `status`, `handled_by`, `completed_at` | `method`: `telegram`, `admin`, `sms` |
| `two_factor_methods` | `user_id`, `type`, `secret_encrypted`, `backup_codes_hash`, `enabled_at` | Admin uchun; `type`: `telegram`, `totp` |
| `consent_documents` | `type`, `version`, `body` (ko'p tilli), `published_at` | `type`: shartlar, maxfiylik, tadqiqot |
| `consents` | `user_id`, `document_id`, `accepted_at`, `withdrawn_at`, `ip` | |
| `audit_logs` | `actor_id`, `action`, `entity_type`, `entity_id`, `metadata`, `ip`, `user_agent` | Faqat qo'shiladi |

## 4. Kompetensiya va bosqichlar

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `competency_frameworks` | `version`, `title`, `published_at` | |
| `competencies` | `framework_id`, `parent_id`, `code`, `name`, `description`, `sort_order` | Daraxt |
| `competency_links` | `competency_id`, `entity_type`, `entity_id`, `weight` | Savol, rubrika mezoni, topshiriq, portfolio dalili |
| `stages` | `number` (1–5), `code`, `name`, `description` | |
| `stage_requirement_sets` | `version`, `rules` (jsonb), `capabilities` (jsonb), `published_at` | Mezonlar va imkoniyatlar |
| `stage_transitions` | `user_id`, `from_stage`, `to_stage`, `requirement_set_id`, `evidence` (jsonb), `decided_by`, `reason` | Faqat qo'shiladi |

## 5. Kontent

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `courses` | `module`, `title`, `description`, `status`, `sort_order` | `module`: `pedagogy`, `integration`, `linguistics`, `projects`, `practice` |
| `units` | `course_id`, `title`, `sort_order` | |
| `lessons` | `unit_id`, `title`, `is_core`, `prerequisites` (jsonb), `current_version_id`, `status` | |
| `lesson_versions` | `lesson_id`, `version_no`, `content` (jsonb: bloklar), `methodology_content` (jsonb), `published_at`, `published_by` | L modulida ikki qatlam |
| `lesson_progress` | `user_id`, `lesson_id`, `lesson_version_id`, `content_status`, `methodology_status`, `started_at`, `completed_at`, `time_spent_sec` | |
| `exercise_responses` | `user_id`, `lesson_version_id`, `question_version_id`, `answer` (jsonb), `is_correct`, `time_spent_ms` | Dars ichidagi mashqlar |
| `subjects` | `code`, `name` | Fanlar |
| `lesson_subjects` | `lesson_id`, `subject_id` | Fanlararo bog'lanish |
| `resources` | `type`, `title`, `description`, `media_asset_id`, `external_url`, `grade_level`, `status` | Resurslar kutubxonasi |
| `resource_subjects` | `resource_id`, `subject_id` | |
| `media_assets` | `bucket`, `storage_key`, `mime_type`, `size_bytes`, `duration_sec`, `checksum`, `uploaded_by`, `scan_status` | Barcha fayllar shu yerda qayd etiladi |

## 6. Baholash

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `questions` | `type`, `module`, `difficulty`, `current_version_id`, `status` | |
| `question_versions` | `question_id`, `version_no`, `body` (ko'p tilli), `options` (jsonb), `answer_key` (jsonb), `explanation` | Nashr qilingani o'zgarmaydi |
| `assessments` | `type`, `module`, `title`, `settings` (jsonb), `current_version_id` | `type`: diagnostik, joriy, oraliq, yakuniy, so'rovnoma |
| `assessment_versions` | `assessment_id`, `version_no`, `published_at`, `settings_snapshot` | Muzlatilgan |
| `assessment_items` | `assessment_version_id`, `question_version_id`, `sort_order`, `weight` | |
| `administrations` | `assessment_version_id`, `measurement_point_id`, `opens_at`, `closes_at`, `audience` (jsonb) | Baholash oynasi |
| `attempts` | `user_id`, `assessment_version_id`, `administration_id`, `attempt_no`, `status`, `started_at`, `submitted_at`, `score_raw`, `score_pct`, `passed`, o'qish joyi nusxasi (`institution_id`, `faculty_id`, `specialization_id`, `course_year`, `group_name`), `stage_at_attempt` | O'qish joyi urinish paytidagi holatda saqlanadi |
| `attempt_answers` | `attempt_id`, `assessment_item_id`, `answer` (jsonb), `is_correct`, `score`, `time_spent_ms`, `answered_at` | Faqat qo'shiladi; oxirgi yozuv amalda |
| `rubrics` | `title`, `version_no`, `published_at` | |
| `rubric_criteria` | `rubric_id`, `title`, `levels` (jsonb), `weight`, `sort_order` | |
| `rubric_scores` | `criterion_id`, `target_type`, `target_id`, `level`, `score`, `scored_by`, `comment` | Insho, amaliy ish, yakuniy baholash uchun umumiy |

## 7. Loyihalar va to'lov

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `projects` | `owner_id`, `slug`, `title`, `summary`, `status`, `access_type`, `price_uzs`, `published_version_id`, `published_at` | `access_type`: `free`, `paid` |
| `project_subjects` | `project_id`, `subject_id` | |
| `project_members` | `project_id`, `user_id`, `role`, `invited_by`, `joined_at`, `left_at` | `role`: `owner`, `contributor` |
| `project_join_requests` | `project_id`, `user_id`, `direction`, `status` | Taklif yoki so'rov |
| `project_versions` | `project_id`, `version_no`, `created_by`, `changelog`, `status` | |
| `project_files` | `version_id`, `media_asset_id`, `display_name`, `is_downloadable` | |
| `project_reviews` | `project_id`, `version_id`, `reviewer_id`, `decision`, `comment` | Moderatsiya |
| `project_license_consents` | `project_id`, `user_id`, `terms_version`, `accepted_at` | Tarqatishga rozilik |
| `project_comments` | `project_id`, `parent_id`, `author_id`, `body`, `deleted_at` | |
| `comment_reports` | `comment_id`, `reporter_id`, `reason`, `status` | |
| `orders` | `user_id`, `project_id`, `amount_uzs`, `provider`, `status`, `provider_txn_id`, `idempotency_key`, `paid_at` | `status`: `created`, `pending`, `paid`, `failed`, `cancelled`, `refunded` |
| `payment_transactions` | `order_id`, `provider`, `direction`, `payload` (jsonb), `signature_valid` | Provayder so'rov va javoblari; faqat qo'shiladi |
| `entitlements` | `user_id`, `project_id`, `source`, `order_id`, `granted_at`, `revoked_at` | `source`: `purchase`, `owner`, `contributor`, `admin_grant`, `free`, `free_period` |
| `downloads` | `user_id`, `project_file_id`, `entitlement_id`, `ip` | Faqat qo'shiladi |

## 8. Amaliyot

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `practice_assignments` | `title`, `description`, `rubric_id`, `min_stage`, `status` | |
| `practice_submissions` | `assignment_id`, `user_id`, `version_no`, `content` (jsonb), `status`, `submitted_at`, `reviewed_by`, `reviewed_at` | |
| `submission_files` | `submission_id`, `media_asset_id` | |
| `diary_entries` | `user_id`, `entry_date`, `location`, `activity`, `reflection`, `deleted_at` | |
| `lesson_plans` | `user_id`, `title`, `grade_level`, `current_version_id`, `status` | |
| `lesson_plan_versions` | `lesson_plan_id`, `version_no`, `content` (jsonb) | Tuzilgan shakl |
| `lesson_plan_subjects` | `lesson_plan_id`, `subject_id` | |
| `video_observations` | `user_id`, `media_asset_id`, `external_url`, `context`, `reflection`, `consent_confirmed`, `status` | |
| `portfolio_items` | `user_id`, `type`, `title`, `source_type`, `source_id`, `status`, `validated_by`, `validated_at` | |
| `mentor_assignments` | `mentor_id`, `mentee_id`, `assigned_by`, `active_from`, `active_to` | |
| `feedback` | `author_id`, `target_type`, `target_id`, `kind`, `body` | `kind`: `mentor`, `peer`, `self` |
| `final_assessments` | `user_id`, `assessor_id`, `rubric_id`, `status`, `decision`, `decided_at` | |

## 9. Muloqot

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `conversations` | `user_id` (yagona), `status`, `last_message_at`, `closed_by`, `closed_at` | Foydalanuvchi va Admin |
| `messages` | `conversation_id`, `sender_id`, `client_id` (yagona), `body`, `created_at`, `deleted_at` | `client_id` takror yuborishni oldini oladi |
| `message_attachments` | `message_id`, `media_asset_id` | |
| `conversation_reads` | `conversation_id`, `user_id`, `last_read_message_id`, `read_at` | O'qilmaganlar soni shundan |
| `notifications` | `user_id`, `type`, `params` (jsonb), `read_at` | Matn saqlanmaydi; tur va parametrlar saqlanadi, ko'rsatishda tarjima qilinadi |
| `notification_deliveries` | `notification_id`, `channel`, `status`, `sent_at` | |
| `notification_preferences` | `user_id`, `type`, `in_app`, `telegram` | |
| `broadcasts` | `title`, `body` (ko'p tilli), `audience` (jsonb), `channels`, `scheduled_at`, `sent_at`, `created_by` | |

## 10. Rag'bat va sertifikatlar

| Jadval | Asosiy ustunlar |
|---|---|
| `achievements` | `code`, `title`, `description`, `criteria` (jsonb), `icon` |
| `user_achievements` | `user_id`, `achievement_id`, `awarded_at`, `source_type`, `source_id` |
| `certificate_templates` | `type`, `title`, `layout` (jsonb), `status` |
| `certificates` | `user_id`, `template_id`, `serial` (yagona), `verify_code` (yagona), `issued_at`, `media_asset_id`, `revoked_at`, `revoke_reason` |

## 11. Tadqiqot

| Jadval | Asosiy ustunlar | Izoh |
|---|---|---|
| `activity_events` | `user_id`, `session_id`, `event_type`, `entity_type`, `entity_id`, `payload` (jsonb), `occurred_at` (server), `client_ts`, `app_version` | Faqat qo'shiladi; oylar bo'yicha bo'linadi |
| `studies` | `title`, `description`, `design_notes`, `status` | |
| `study_cohorts` | `study_id`, `name`, `kind`, `rule` (jsonb), `access_mode` | `access_mode`: `full`, `assessment_only` |
| `cohort_members` | `cohort_id`, `user_id`, `joined_at`, `left_at` | Qoidadan hisoblanadi va muzlatiladi |
| `measurement_points` | `study_id`, `code`, `title`, `sort_order` | Boshlang'ich, oraliq, yakuniy |
| `indicator_definitions` | `code`, `title`, `description`, `calc_version`, `formula_ref` | |
| `indicator_values` | `indicator_id`, `user_id`, `measurement_point_id`, `value`, `calc_version`, `computed_at` | |
| `pseudonyms` | `study_id`, `user_id`, `code` (yagona) | Alohida sxemada, kirish cheklangan |
| `data_quality_flags` | `target_type`, `target_id`, `flag`, `set_by`, `note` | |
| `research_exports` | `study_id`, `dataset`, `filters` (jsonb), `pseudonymized`, `calc_version`, `row_count`, `checksum`, `media_asset_id`, `requested_by` | Har bir eksport qayd etiladi |

## 12. Tizim

| Jadval | Asosiy ustunlar |
|---|---|
| `settings` | `key`, `value` (jsonb), `updated_by` |
| `job_runs` | `job_type`, `status`, `started_at`, `finished_at`, `error` |

## 13. Muhim cheklovlar

| Cheklov | Maqsad |
|---|---|
| `users.username` harf farqsiz yagona | Takroriy hisob bo'lmaydi |
| `users.phone` yagona | Bir raqam, bir hisob |
| `telegram_links.telegram_user_id` yagona | Bir Telegram hisobi, bir foydalanuvchi |
| `conversations.user_id` yagona | Foydalanuvchida bitta suhbat |
| `messages.client_id` yagona | Xabar ikki marta saqlanmaydi |
| `attempts (user_id, assessment_version_id, attempt_no)` yagona | Urinish raqami takrorlanmaydi |
| `entitlements (user_id, project_id)` faol holatda yagona | Ikki marta to'lash mumkin emas |
| `orders.idempotency_key` yagona | Takroriy buyurtma bo'lmaydi |
| `orders (provider, provider_txn_id)` yagona | Provayder javobi ikki marta ishlanmaydi |
| `pseudonyms (study_id, user_id)` yagona | Bir tadqiqotda bitta kod |
| Faqat qo'shiladigan jadvallarda `UPDATE` va `DELETE` huquqi yo'q | Tarix o'zgartirilmaydi |

## 14. Indekslar va hajm

- Tashqi kalitlarning hammasiga indeks.
- Qidiruv: `username`, `phone`, F.I.Sh. uchun trigram indeks; kontent va xabarlar uchun to'liq matnli qidiruv.
- `activity_events` oylar bo'yicha bo'linadi; `(user_id, occurred_at)` va `(event_type, occurred_at)` indekslari.
- Hajm bahosi (5 000 foydalanuvchi, bir yil): voqealar taxminan 10–20 million qator; bitta server uchun muammo emas.

## 15. Ma'lumot hayot sikli

| Ma'lumot | Saqlash |
|---|---|
| Hisob va profil | Hisob o'chirilguncha; o'chirilganda shaxsiy maydonlar tozalanadi |
| Baholash natijalari va voqealar | Doimiy; hisob o'chirilsa psevdonim ostida qoladi (O-07 da tasdiqlanadi) |
| Xabarlar | Hisob mavjud bo'lgan davrda |
| Bir martalik kodlar | 30 kundan keyin o'chiriladi |
| Seanslar | Muddati tugagach 30 kun |
| Audit jurnali | Kamida 3 yil |
| Eksport fayllari | 90 kun; yozuvi doimiy |

## 16. Talablar va jadvallar mosligi

| Talablar guruhi | Jadvallar |
|---|---|
| AUTH, PROF, CONS | 3-bo'lim |
| STG, CMP | 4-bo'lim |
| CNT, I, L | 5-bo'lim |
| ASM, P | 6-bo'lim, `indicator_values` |
| PRJ, PAY | 7-bo'lim |
| PRA | 8-bo'lim, `rubric_scores` |
| MSG, NTF | 9-bo'lim |
| GAM, CRT | 10-bo'lim |
| RSH | 11-bo'lim, `attempts`, `attempt_answers` |
| ADM | Barcha jadvallar, `audit_logs`, `settings` |
