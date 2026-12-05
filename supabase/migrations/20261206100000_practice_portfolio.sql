-- «Amaliyotga joriy qilish» moduli — A (docs/MODULE_SPECIFICATIONS.md, A; docs/modules/practice-portfolio/SPEC.md).
-- Talabaning mustaqil pedagogik amaliyoti: amaliyot davri va joyi, kundalik, kuzatilgan va o'tilgan darslar, hujjat va
-- fayllar, topshiriqlar, rahbar izohlari, portfolio, yakuniy hisobot, mezonlar bo'yicha yakuniy baho.
--
-- Kodlar: baza `practice_portfolio` (o'zgarmaydi), interfeys `practice`, jadval prefiksi `pp_`. Yozish faqat funksiyalar
-- orqali (D-46), har biri auditda (`practice.*`) va amaliyot tarixida (`pp_events`). Xatolar: PL001 topilmadi yoki ruxsat
-- yo'q, PL002 holat mos emas (hint — sabab), PL003 o'z ishi ustidan amal, 22023 noto'g'ri maydon (hint — maydon nomi).
--
-- Rollar (yangi rol yo'q — D-07, D-65):
--   * talaba — faqat o'z amaliyot yozuvlari (egalik tekshiruvi);
--   * amaliyot rahbari — `practice_portfolio` moduliga biriktirilgan Expert (D-64, `expert_assignments`) VA biriktirishda
--     rahbar sifatida belgilangan (`pp_enrollments.supervisor_id`). Ikkisi ham bo'lmasa — hech narsa ko'rmaydi;
--   * Admin — `practice.review` (`all`): hammasi.
-- Maktab ustozi platforma foydalanuvchisi emas: bahosi mavjud `school_evaluations` orqali (D-65), bu yerda o'zgarmaydi.
--
-- Baholash (D-63, D-69): mezonlar to'plami versiyalanadi. Migratsiyadagi to'plam — AI tayyorlagan QORALAMA; ekspert xulosasi
-- (`expert_review`) bilan Admin tasdiqlamaguncha yakuniy baho qo'yib bo'lmaydi. Natija — rivojlanish darajasi va foiz,
-- rasmiy baho emas: universitet bahosiga aylantirish qoidasini universitet belgilaydi (VMQ №824 — foiz shkalasi yo'q).
--
-- Voyaga yetmaganlar (D-66, D-69, B-05): fayl rahbarga faqat talaba «o'quvchilar yuzi va ismi yo'q» deb aniq belgilaganda
-- ko'rinadi; rahbar yoki Admin uni yopishi mumkin. Video yuklash standart holatda o'chiq (B-05 hal bo'lguncha).
--
-- Boshqa modullar (P, I, L-1, L-2) bilan bog'lanish: faqat o'qish va faqat so'rov egasining o'z natijalari
-- (`pp_module_items`, 15-bo'lim). Boshqa modul jadvallariga yozilmaydi.
--
-- AI (9-bo'lim, SPEC.md): `pp_ai_feedback` — kelajakdagi AI fikrlari uchun (official = false, CHECK). Yozuvchi faqat server
-- (service_role). AI xizmati ulanmagan: interfeysda AI tugmasi yo'q.

-- ---------------------------------------------------------------------------------------------
-- 1. Ma'lumotnomalar va ruxsat yordamchilari (jadvalga bog'liq bo'lmaganlari).
-- ---------------------------------------------------------------------------------------------
create function private.pp_text_ok(p_value text, p_min integer, p_max integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and char_length(btrim(p_value)) between p_min and p_max;
$$;

-- Uzun matn: bo'sh bo'lishi mumkin, lekin chegaradan oshmaydi.
create function private.pp_text_max(p_value text, p_max integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select char_length(btrim(coalesce(p_value, ''))) <= p_max;
$$;

-- Ruxsat etilgan fayl turlari: kengaytma → MIME. Boshqasi — null.
create function private.pp_mime_for_ext(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case p_ext
    when 'pdf' then 'application/pdf'
    when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'png' then 'image/png'
    when 'jpg' then 'image/jpeg'
    when 'mp4' then 'video/mp4'
  end;
$$;

-- Amaliyotni boshqarish (davr, joy, biriktirish, topshiriq, mezonlar, sozlama): Admin (`practice.review`, `all`).
create function private.pp_can_manage() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('practice.review', 'all');
$$;

-- Nomzod rahbar (so'rov egasi emas, Admin tanlagan foydalanuvchi): faol Expert roli va shu talabani qamraydigan faol
-- `practice_portfolio` biriktirishi (muassasa va guruh, D-64). `is_assigned_expert` so'rov egasini tekshiradi — bu esa
-- berilgan foydalanuvchini.
create function private.pp_expert_covers(p_expert uuid, p_student uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_expert is not null and p_expert is distinct from p_student
    and exists (
      select 1 from public.profiles e
      where e.id = p_expert and e.status = 'active'
    )
    and exists (
      select 1 from public.user_roles r
      where r.user_id = p_expert and r.role_code = 'expert' and r.revoked_at is null and r.scope_type is null
    )
    and exists (
      select 1
      from public.expert_assignments a
      join public.profiles s on s.id = p_student
      where a.expert_id = p_expert
        and a.revoked_at is null
        and a.module_code = 'practice_portfolio'
        and s.institution_id = a.institution_id
        and (a.group_name is null or lower(btrim(s.group_name)) = lower(a.group_name))
    );
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Sozlama (bitta qator). Qiymatlar vaqtincha: egasi tasdiqlamaguncha yakuniy emas.
-- ---------------------------------------------------------------------------------------------
create table private.pp_settings (
  id boolean primary key default true,
  uploads_enabled boolean not null default true,
  -- Video (B-05, D-66): voyaga yetmaganlar huquqiy masalasi hal bo'lguncha o'chiq.
  video_enabled boolean not null default false,
  max_file_bytes bigint not null default 20971520,
  -- Bucket, veb yo'l va Storage chegarasi 50 MiB: sozlama undan oshmaydi (kattaroq video uchun uchalasi birga oshiriladi).
  max_video_bytes bigint not null default 52428800,
  max_files_per_enrollment integer not null default 100,
  updated_at timestamptz not null default now(),
  constraint pp_settings_singleton check (id),
  constraint pp_settings_positive check (
    max_file_bytes between 1048576 and 52428800
    and max_video_bytes between 1048576 and 52428800
    and max_files_per_enrollment between 1 and 500
  )
);

insert into private.pp_settings default values;
alter table private.pp_settings enable row level security;

-- Server tekshirgan yuklashlar (L-2 bilan bir xil tartib): Storage'ga faqat server yozadi, imzo, o'lcham va SHA-256 serverda
-- hisoblanadi. `pp_add_file` xesh, tur va o'lchamni mijozdan emas, shu jadvaldan oladi.
create table private.pp_uploads (
  object_path text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);
alter table private.pp_uploads enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 3. Jadvallar.
-- ---------------------------------------------------------------------------------------------

-- Amaliyot o'tash joylari (maktablar). Admin boshqaradi.
create table public.pp_places (
  id uuid primary key default private.uuidv7(),
  name text not null,
  region text not null default '',
  district text not null default '',
  address text not null default '',
  active boolean not null default true,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_places_name check (char_length(btrim(name)) between 2 and 200),
  constraint pp_places_text check (char_length(region) <= 100 and char_length(district) <= 100 and char_length(address) <= 300)
);

create table public.pp_periods (
  id uuid primary key default private.uuidv7(),
  title text not null,
  academic_year text not null,
  starts_on date not null,
  ends_on date not null,
  -- Bo'sh massiv — hamma kurslar.
  course_years smallint[] not null default '{}',
  -- null — hamma muassasalar.
  institution_id uuid references public.institutions (id),
  status text not null default 'draft',
  -- Talablar (Admin kiritadi, standart qiymat yo'q): min_diary_days, min_observed_lessons, min_taught_lessons.
  requirements jsonb not null default '{}'::jsonb,
  revision integer not null default 1,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_periods_title check (char_length(btrim(title)) between 3 and 200),
  constraint pp_periods_year check (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
  constraint pp_periods_dates check (ends_on >= starts_on and ends_on - starts_on <= 366),
  constraint pp_periods_status check (status in ('draft', 'open', 'closed', 'archived')),
  constraint pp_periods_courses check (course_years <@ array[1, 2, 3, 4, 5, 6]::smallint[]),
  constraint pp_periods_requirements check (jsonb_typeof(requirements) = 'object')
);

create table public.pp_enrollments (
  id uuid primary key default private.uuidv7(),
  period_id uuid not null references public.pp_periods (id),
  student_id uuid not null references public.profiles (id),
  place_id uuid references public.pp_places (id),
  place_other text not null default '',
  class_label text not null default '',
  mentor_name text not null default '',
  mentor_position text not null default '',
  -- Ta'lim shakli (profilda yo'q — biriktirishda): kunduzgi, sirtqi, kechki.
  study_form text,
  supervisor_id uuid references public.profiles (id),
  status text not null default 'active',
  revision integer not null default 1,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_enrollments_unique unique (period_id, student_id),
  constraint pp_enrollments_status check (status in ('active', 'completed', 'withdrawn')),
  constraint pp_enrollments_study_form check (study_form is null or study_form in ('full_time', 'part_time', 'evening')),
  constraint pp_enrollments_text check (
    char_length(place_other) <= 200 and char_length(class_label) <= 20
    and char_length(mentor_name) <= 120 and char_length(mentor_position) <= 120
  ),
  constraint pp_enrollments_not_self check (supervisor_id is distinct from student_id)
);
create index pp_enrollments_student_idx on public.pp_enrollments (student_id);
create index pp_enrollments_supervisor_idx on public.pp_enrollments (supervisor_id) where supervisor_id is not null;

-- Ish holati (kundalik, dars, topshiriq urinishi, portfolio elementi, hisobot): draft → submitted → accepted | returned;
-- returned → (tuzatish) → submitted. Yuborilgan ish tuzatilmaydi; qaytarilgani tuzatiladi. Har yuborish tarixda.

create table public.pp_entries (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null references public.pp_enrollments (id),
  entry_date date not null,
  place text not null default '',
  activities text not null default '',
  observations text not null default '',
  results text not null default '',
  reflection text not null default '',
  status text not null default 'draft',
  revision integer not null default 1,
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint pp_entries_status check (status in ('draft', 'submitted', 'returned', 'accepted')),
  constraint pp_entries_text check (
    char_length(place) <= 200 and char_length(activities) <= 4000 and char_length(observations) <= 4000
    and char_length(results) <= 4000 and char_length(reflection) <= 4000
  )
);
create unique index pp_entries_day_key on public.pp_entries (enrollment_id, entry_date) where deleted_at is null;

create table public.pp_lessons (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null references public.pp_enrollments (id),
  kind text not null,
  lesson_date date not null,
  class_label text not null default '',
  subject text not null,
  topic text not null,
  teacher_role text not null default '',
  notes text not null default '',
  analysis text not null default '',
  mentor_feedback text not null default '',
  -- O'tilgan dars ishlanmasi I modulidagi o'z darsi bo'lishi mumkin (faqat havola va sarlavha nusxasi; I jadvaliga yozilmaydi).
  plan_module text,
  plan_ref uuid,
  plan_title text,
  status text not null default 'draft',
  revision integer not null default 1,
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint pp_lessons_kind check (kind in ('observed', 'taught')),
  constraint pp_lessons_status check (status in ('draft', 'submitted', 'returned', 'accepted')),
  constraint pp_lessons_text check (
    char_length(btrim(subject)) between 2 and 100 and char_length(btrim(topic)) between 2 and 200
    and char_length(class_label) <= 20 and char_length(teacher_role) <= 120
    and char_length(notes) <= 6000 and char_length(analysis) <= 6000 and char_length(mentor_feedback) <= 2000
  ),
  constraint pp_lessons_plan check (
    (plan_module is null and plan_ref is null and plan_title is null)
    or (plan_module = 'innovative_lessons' and plan_ref is not null and plan_title is not null and kind = 'taught')
  )
);
create index pp_lessons_enrollment_idx on public.pp_lessons (enrollment_id, lesson_date);

create table public.pp_tasks (
  id uuid primary key default private.uuidv7(),
  period_id uuid not null references public.pp_periods (id),
  title text not null,
  description text not null default '',
  kind text not null default 'other',
  due_on date,
  required boolean not null default true,
  status text not null default 'active',
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_tasks_title check (char_length(btrim(title)) between 3 and 200),
  constraint pp_tasks_description check (char_length(description) <= 4000),
  constraint pp_tasks_kind check (kind in ('diary', 'lesson', 'observation', 'document', 'report', 'other')),
  constraint pp_tasks_status check (status in ('active', 'closed'))
);
create index pp_tasks_period_idx on public.pp_tasks (period_id);

create table public.pp_submissions (
  id uuid primary key default private.uuidv7(),
  task_id uuid not null references public.pp_tasks (id),
  enrollment_id uuid not null references public.pp_enrollments (id),
  attempt integer not null,
  body text not null default '',
  status text not null default 'draft',
  revision integer not null default 1,
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_submissions_unique unique (task_id, enrollment_id, attempt),
  constraint pp_submissions_attempt check (attempt between 1 and 50),
  constraint pp_submissions_status check (status in ('draft', 'submitted', 'returned', 'accepted')),
  constraint pp_submissions_body check (char_length(body) <= 8000)
);
create index pp_submissions_enrollment_idx on public.pp_submissions (enrollment_id);

create table public.pp_files (
  id uuid primary key,
  enrollment_id uuid not null references public.pp_enrollments (id),
  uploaded_by uuid not null references public.profiles (id),
  object_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  kind text not null default 'document',
  -- Talaba aniq belgilagan: faylda o'quvchilar yuzi va ismi yo'q. Faqat shunda rahbarga ko'rinadi (D-69).
  minors_cleared boolean not null default false,
  hidden_at timestamptz,
  hidden_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id),
  -- Yo'l: <biriktirish id>/<fayl id>.<kengaytma>.
  constraint pp_files_path_format check (
    object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|png|jpg|mp4)$'
  ),
  constraint pp_files_path_enrollment check (split_part(object_path, '/', 1) = enrollment_id::text),
  constraint pp_files_path_id check (split_part(split_part(object_path, '/', 2), '.', 1) = id::text),
  constraint pp_files_mime_matches check (mime_type = private.pp_mime_for_ext(split_part(object_path, '.', 2))),
  constraint pp_files_name_valid check (char_length(btrim(file_name)) between 1 and 200 and file_name !~ '[/\\[:cntrl:]]'),
  constraint pp_files_name_type check (
    coalesce(private.pp_mime_for_ext(replace(lower(substring(file_name from '\.([A-Za-z0-9]+)$')), 'jpeg', 'jpg')) = mime_type, false)
  ),
  constraint pp_files_kind check (kind in ('plan', 'material', 'photo', 'video', 'document', 'other')),
  constraint pp_files_size_positive check (size_bytes > 0),
  constraint pp_files_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint pp_files_removed_consistent check ((removed_at is null) = (removed_by is null)),
  constraint pp_files_hidden_consistent check ((hidden_at is null) = (hidden_by is null))
);
create unique index pp_files_path_key on public.pp_files (object_path);
create unique index pp_files_active_sha on public.pp_files (enrollment_id, sha256) where removed_at is null;
create index pp_files_enrollment_idx on public.pp_files (enrollment_id, created_at);

-- Fayl ↔ ish (kundalik, dars, topshiriq urinishi).
create table public.pp_attachments (
  target_type text not null,
  target_id uuid not null,
  file_id uuid not null references public.pp_files (id),
  created_at timestamptz not null default now(),
  primary key (target_type, target_id, file_id),
  constraint pp_attachments_type check (target_type in ('entry', 'lesson', 'submission'))
);
create index pp_attachments_file_idx on public.pp_attachments (file_id);

-- Izohlar ish sahifasida, ishga bog'langan (chat emas — BR-40). Faqat qo'shiladi.
create table public.pp_comments (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null references public.pp_enrollments (id),
  target_type text not null,
  target_id uuid,
  author_id uuid not null references public.profiles (id),
  kind text not null default 'comment',
  body text not null,
  created_at timestamptz not null default now(),
  constraint pp_comments_type check (target_type in ('entry', 'lesson', 'submission', 'portfolio', 'report', 'assessment', 'general')),
  constraint pp_comments_target check ((target_type = 'general') = (target_id is null)),
  constraint pp_comments_kind check (kind in ('comment', 'recommendation')),
  constraint pp_comments_body check (char_length(btrim(body)) between 2 and 2000)
);
create index pp_comments_enrollment_idx on public.pp_comments (enrollment_id, created_at);

create table public.pp_portfolio_items (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null references public.pp_enrollments (id),
  -- entry / lesson / submission / file — shu amaliyotdagi ish; module — boshqa moduldagi o'z natijasi (P, I, L-1, L-2).
  source_type text not null,
  source_id uuid not null,
  module_code text,
  title text not null,
  note text not null default '',
  position integer not null,
  status text not null default 'draft',
  revision integer not null default 1,
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint pp_portfolio_source check (source_type in ('entry', 'lesson', 'submission', 'file', 'module')),
  constraint pp_portfolio_module check (
    (source_type = 'module') = (module_code is not null)
    and (module_code is null or module_code in ('pedagogical_observation', 'innovative_lessons', 'linguistic_knowledge', 'project_learning'))
  ),
  constraint pp_portfolio_status check (status in ('draft', 'submitted', 'returned', 'accepted')),
  constraint pp_portfolio_text check (char_length(btrim(title)) between 2 and 200 and char_length(note) <= 2000)
);
create unique index pp_portfolio_source_key on public.pp_portfolio_items (enrollment_id, source_type, source_id) where deleted_at is null;
create index pp_portfolio_enrollment_idx on public.pp_portfolio_items (enrollment_id, position);

-- Yakuniy hisobot: ishchi nusxa (bo'limlar) va yuborilgan versiyalar (o'zgarmaydi).
create table public.pp_reports (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null unique references public.pp_enrollments (id),
  sections jsonb not null default '{}'::jsonb,
  status text not null default 'draft',
  revision integer not null default 1,
  current_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_reports_status check (status in ('draft', 'submitted', 'returned', 'accepted')),
  constraint pp_reports_sections check (jsonb_typeof(sections) = 'object')
);

create table public.pp_report_versions (
  id uuid primary key default private.uuidv7(),
  report_id uuid not null references public.pp_reports (id),
  version_no integer not null,
  sections jsonb not null,
  submitted_by uuid not null references public.profiles (id),
  submitted_at timestamptz not null default now(),
  decision text not null default 'pending',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  constraint pp_report_versions_unique unique (report_id, version_no),
  constraint pp_report_versions_decision check (decision in ('pending', 'accepted', 'returned'))
);

-- Mezonlar to'plami (rubrika): versiyalanadi. Tasdiqlangani o'zgarmaydi (o'zgartirish — yangi versiya).
create table public.pp_rubrics (
  id uuid primary key default private.uuidv7(),
  code text not null,
  version integer not null,
  title jsonb not null,
  criteria jsonb not null,
  status text not null default 'draft',
  -- ai_draft — AI tayyorlagan qoralama; manual — Admin kiritgan.
  source text not null default 'manual',
  expert_review text,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint pp_rubrics_unique unique (code, version),
  constraint pp_rubrics_code check (code ~ '^[a-z][a-z0-9-]{1,39}$'),
  constraint pp_rubrics_status check (status in ('draft', 'approved', 'retired')),
  constraint pp_rubrics_source check (source in ('ai_draft', 'manual')),
  constraint pp_rubrics_title check (jsonb_typeof(title) = 'object' and char_length(btrim(coalesce(title ->> 'uz', ''))) between 3 and 200),
  constraint pp_rubrics_approval check (
    (status = 'draft' and approved_at is null)
    or (status in ('approved', 'retired') and approved_at is not null and approved_by is not null and char_length(btrim(coalesce(expert_review, ''))) >= 40)
  )
);

-- Yakuniy baho: rahbar qo'yadi, Admin tasdiqlaydi. Har bir mezon bo'yicha daraja (1–4) va izoh; foiz — vaznlar bo'yicha.
create table public.pp_assessments (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null unique references public.pp_enrollments (id),
  rubric_id uuid not null references public.pp_rubrics (id),
  scores jsonb not null default '{}'::jsonb,
  notes jsonb not null default '{}'::jsonb,
  percent numeric(5, 2),
  summary text not null default '',
  recommendations text not null default '',
  status text not null default 'draft',
  revision integer not null default 1,
  assessed_by uuid not null references public.profiles (id),
  submitted_at timestamptz,
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  return_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_assessments_status check (status in ('draft', 'submitted', 'returned', 'confirmed')),
  constraint pp_assessments_text check (char_length(summary) <= 4000 and char_length(recommendations) <= 4000),
  constraint pp_assessments_percent check (percent is null or percent between 0 and 100),
  constraint pp_assessments_confirmed check ((status = 'confirmed') = (confirmed_at is not null))
);

-- Amaliyot tarixi (kim, qachon, nima). Faqat qo'shiladi.
create table public.pp_events (
  id uuid primary key default private.uuidv7(),
  seq bigint generated always as identity,
  enrollment_id uuid references public.pp_enrollments (id),
  period_id uuid references public.pp_periods (id),
  actor_id uuid references public.profiles (id),
  event text not null,
  target_type text,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint pp_events_event check (event ~ '^[a-z_]{2,40}$')
);
create index pp_events_enrollment_idx on public.pp_events (enrollment_id, seq);

-- Kelajakdagi AI fikrlari (A-3). Rasmiy emas (CHECK). Yozuvchi — faqat server (service_role).
create table public.pp_ai_feedback (
  id uuid primary key default private.uuidv7(),
  enrollment_id uuid not null references public.pp_enrollments (id),
  target_type text not null,
  target_id uuid not null,
  requested_by uuid not null references public.profiles (id),
  provider text not null,
  model text not null,
  prompt_code text not null,
  prompt_version text not null,
  body jsonb not null,
  official boolean not null default false,
  created_at timestamptz not null default now(),
  constraint pp_ai_feedback_not_official check (official = false),
  constraint pp_ai_feedback_type check (target_type in ('entry', 'lesson', 'submission', 'portfolio', 'report'))
);
create index pp_ai_feedback_target_idx on public.pp_ai_feedback (target_type, target_id);

-- ---------------------------------------------------------------------------------------------
-- 4. Ruxsat yordamchilari (jadvallarga tayanadi).
-- ---------------------------------------------------------------------------------------------
-- Biriktirish egasi: faol talaba (TOTP yoqilgan bo'lsa — aal2, D-67). Qoralama davr (Admin hali tayyorlayapti) talabaga
-- umuman ko'rinmaydi — shu sabab davr holati shu yerda tekshiriladi va hamma siyosat va funksiyaga birdek tegadi.
create function private.pp_is_owner(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active() and private.mfa_satisfied() and exists (
    select 1 from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id
    where e.id = p_enrollment and e.student_id = (select auth.uid()) and p.status <> 'draft'
  );
$$;

-- Rahbar: biriktirishda belgilangan VA shu talabaga `practice_portfolio` bo'yicha biriktirilgan Expert (D-64).
-- Biriktirish bekor qilinsa yoki Expert roli olinsa — ko'rinish darhol yo'qoladi.
create function private.pp_is_supervisor(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id
    where e.id = p_enrollment and e.supervisor_id = (select auth.uid()) and e.student_id <> (select auth.uid())
      and p.status <> 'draft' and private.is_assigned_expert(e.student_id, 'practice_portfolio')
  );
$$;

-- Ko'rib chiqish va baholash: Admin yoki rahbar; hech qachon o'z amaliyoti emas (PL003 funksiyalarda).
create function private.pp_can_review(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pp_enrollments e where e.id = p_enrollment and e.student_id <> (select auth.uid()))
    and (private.pp_can_manage() or private.pp_is_supervisor(p_enrollment));
$$;

create function private.pp_can_see(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pp_is_owner(p_enrollment) or private.pp_can_review(p_enrollment);
$$;

-- Talaba yoza oladi: o'z biriktirishi faol, davr ochiq.
create function private.pp_student_can_write(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pp_is_owner(p_enrollment) and exists (
    select 1 from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id
    where e.id = p_enrollment and e.status = 'active' and p.status = 'open'
  );
$$;

-- Davrni ko'rish: Admin; davr qoralama bo'lmasa — unda biriktirilgan talaba va rahbar.
create function private.pp_can_see_period(p_period uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pp_can_manage() or exists (
    select 1 from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id
    where e.period_id = p_period and p.status <> 'draft'
      and (e.student_id = (select auth.uid()) or e.supervisor_id = (select auth.uid()))
      and private.pp_can_see(e.id)
  );
$$;

-- Faylni ko'rish: egasi va Admin — har doim; rahbar — faqat talaba o'quvchilar yo'qligini belgilagan va yopilmagan fayl.
create function private.pp_can_see_file(p_file uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select f.removed_at is null and (
      private.pp_is_owner(f.enrollment_id)
      or (private.pp_can_review(f.enrollment_id) and private.pp_can_manage())
      or (private.pp_can_review(f.enrollment_id) and f.minors_cleared and f.hidden_at is null)
    )
    from public.pp_files f where f.id = p_file
  ), false);
$$;

-- Ish holati: talaba tuzata oladi.
create function private.pp_editable(p_status text) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('draft', 'returned');
$$;

-- Amaliyot tarixiga yozuv (faqat SECURITY DEFINER funksiyalar ichidan).
create function private.pp_log(p_enrollment uuid, p_event text, p_target_type text, p_target_id uuid, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.pp_events (enrollment_id, period_id, actor_id, event, target_type, target_id, details)
  select p_enrollment, (select e.period_id from public.pp_enrollments e where e.id = p_enrollment), (select auth.uid()),
    p_event, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb);
$$;

-- Hisobot qaysi biriktirishga tegishli (RLS'siz o'qiladi: hisobotning ishchi nusxasi rahbarga yopiq bo'lsa ham versiyalar ochiq).
create function private.pp_report_enrollment(p_report uuid) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.enrollment_id from public.pp_reports r where r.id = p_report;
$$;

-- Ish (kundalik, dars, topshiriq urinishi, portfolio, hisobot) qaysi biriktirishga tegishli va holati (RLS'siz).
create function private.pp_work_of(p_type text, p_id uuid) returns table (enrollment_id uuid, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select x.enrollment_id, x.status from public.pp_entries x where p_type = 'entry' and x.id = p_id and x.deleted_at is null
  union all
  select x.enrollment_id, x.status from public.pp_lessons x where p_type = 'lesson' and x.id = p_id and x.deleted_at is null
  union all
  select x.enrollment_id, x.status from public.pp_submissions x where p_type = 'submission' and x.id = p_id
  union all
  select x.enrollment_id, x.status from public.pp_portfolio_items x where p_type = 'portfolio' and x.id = p_id and x.deleted_at is null
  union all
  select x.enrollment_id, x.status from public.pp_reports x where p_type = 'report' and x.id = p_id;
$$;

-- Ishga bog'liq yozuv (ilova, AI fikri) ko'rinadimi: egasi — har doim; rahbar va Admin — ish qoralama bo'lmasa.
create function private.pp_work_visible(p_type text, p_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.pp_is_owner(w.enrollment_id) or (w.status <> 'draft' and private.pp_can_review(w.enrollment_id))
    from private.pp_work_of(p_type, p_id) w limit 1
  ), false);
$$;

-- Baho tasdiqlanganmi (talabaga baho, unga oid izoh va tarix shundan keyin ochiladi).
create function private.pp_assessment_confirmed(p_enrollment uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pp_assessments a where a.enrollment_id = p_enrollment and a.status = 'confirmed');
$$;

-- Tarix yozuvi ko'rinadimi: talaba — baho tasdiqlanmaguncha baho yozuvlarisiz; rahbar va Admin — qoralama
-- yaratish/o'chirish yozuvlarisiz va faqat o'zi ko'ra oladigan fayllar bo'yicha.
create function private.pp_event_visible(p_enrollment uuid, p_event text, p_target_type text, p_target_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when private.pp_is_owner(p_enrollment) then
      p_target_type is distinct from 'assessment' or private.pp_assessment_confirmed(p_enrollment)
    when private.pp_can_review(p_enrollment) then
      p_event not in ('entry_created', 'lesson_created', 'portfolio_added', 'report_created', 'submission_created', 'submission_reopened', 'draft_deleted')
      and (p_target_type is distinct from 'file' or private.pp_can_see_file(p_target_id))
    else false
  end;
$$;

-- Amaliyot Expert'i (biror talabaga `practice_portfolio` bo'yicha faol biriktirilgan): mezonlar qoralamasini ko'radi.
create function private.pp_is_practice_expert() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('practice.review', 'assigned') and exists (
    select 1 from public.expert_assignments a
    where a.expert_id = (select auth.uid()) and a.module_code = 'practice_portfolio' and a.revoked_at is null
  );
$$;

-- Mezonlar to'plami tuzilmasi: 1–20 mezon; kod noyob; nom (uz) bor; vazn butun son, yig'indisi 100; aynan 4 daraja
-- (1..4) va har birida tavsif (uz).
create function private.pp_rubric_valid(p_criteria jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_level jsonb;
  v_codes text[] := '{}';
  v_sum integer := 0;
  v_index integer;
begin
  if p_criteria is null or jsonb_typeof(p_criteria) <> 'array' or jsonb_array_length(p_criteria) not between 1 and 20 then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_criteria) loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item ->> 'code', '') !~ '^[a-z][a-z_]{1,39}$'
       or (v_item ->> 'code') = any (v_codes)
       or jsonb_typeof(v_item -> 'title') <> 'object' or char_length(btrim(coalesce(v_item -> 'title' ->> 'uz', ''))) not between 2 and 200
       or jsonb_typeof(v_item -> 'weight') <> 'number' or (v_item ->> 'weight') !~ '^[0-9]+$'
       or (v_item ->> 'weight')::integer not between 1 and 100
       or jsonb_typeof(v_item -> 'levels') <> 'array' or jsonb_array_length(v_item -> 'levels') <> 4 then
      return false;
    end if;
    v_codes := v_codes || (v_item ->> 'code');
    v_sum := v_sum + (v_item ->> 'weight')::integer;
    v_index := 0;
    for v_level in select value from jsonb_array_elements(v_item -> 'levels') loop
      v_index := v_index + 1;
      if jsonb_typeof(v_level) <> 'object' or (v_level ->> 'level') is distinct from v_index::text
         or jsonb_typeof(v_level -> 'descriptor') <> 'object'
         or char_length(btrim(coalesce(v_level -> 'descriptor' ->> 'uz', ''))) not between 5 and 600 then
        return false;
      end if;
    end loop;
  end loop;
  return v_sum = 100;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. RLS va huquqlar: API rollariga faqat o'qish (yozish — funksiyalar orqali).
-- ---------------------------------------------------------------------------------------------
alter table public.pp_places enable row level security;
alter table public.pp_periods enable row level security;
alter table public.pp_enrollments enable row level security;
alter table public.pp_entries enable row level security;
alter table public.pp_lessons enable row level security;
alter table public.pp_tasks enable row level security;
alter table public.pp_submissions enable row level security;
alter table public.pp_files enable row level security;
alter table public.pp_attachments enable row level security;
alter table public.pp_comments enable row level security;
alter table public.pp_portfolio_items enable row level security;
alter table public.pp_reports enable row level security;
alter table public.pp_report_versions enable row level security;
alter table public.pp_rubrics enable row level security;
alter table public.pp_assessments enable row level security;
alter table public.pp_events enable row level security;
alter table public.pp_ai_feedback enable row level security;

create policy pp_places_select on public.pp_places for select to authenticated
  using (private.is_active());
create policy pp_periods_select on public.pp_periods for select to authenticated
  using (private.pp_can_see_period(id));
create policy pp_enrollments_select on public.pp_enrollments for select to authenticated
  using (private.pp_can_see(id) and private.pp_can_see_period(period_id));
-- Qoralama — talabaning shaxsiy ishi: rahbar va Admin faqat yuborilganini ko'radi.
create policy pp_entries_select on public.pp_entries for select to authenticated
  using (deleted_at is null and (private.pp_is_owner(enrollment_id) or (status <> 'draft' and private.pp_can_review(enrollment_id))));
create policy pp_lessons_select on public.pp_lessons for select to authenticated
  using (deleted_at is null and (private.pp_is_owner(enrollment_id) or (status <> 'draft' and private.pp_can_review(enrollment_id))));
create policy pp_tasks_select on public.pp_tasks for select to authenticated
  using (private.pp_can_see_period(period_id));
create policy pp_submissions_select on public.pp_submissions for select to authenticated
  using (private.pp_is_owner(enrollment_id) or (status <> 'draft' and private.pp_can_review(enrollment_id)));
create policy pp_files_select on public.pp_files for select to authenticated
  using (private.pp_can_see_file(id));
-- Ilova: fayl ham, ish ham ko'rinishi kerak (rahbar qoralama ishlarning ilovalarini ko'rmaydi).
create policy pp_attachments_select on public.pp_attachments for select to authenticated
  using (private.pp_can_see_file(file_id) and private.pp_work_visible(target_type, target_id));
-- Baho bo'yicha izohlar talabaga baho tasdiqlangandan keyin ochiladi.
create policy pp_comments_select on public.pp_comments for select to authenticated
  using (private.pp_can_review(enrollment_id)
    or (private.pp_is_owner(enrollment_id) and (target_type <> 'assessment' or private.pp_assessment_confirmed(enrollment_id))));
create policy pp_portfolio_items_select on public.pp_portfolio_items for select to authenticated
  using (deleted_at is null and (private.pp_is_owner(enrollment_id) or (status <> 'draft' and private.pp_can_review(enrollment_id))));
-- Ishchi nusxa — talaba; rahbar va Admin faqat yuborilgan yoki qabul qilingan holatda ko'radi (bu holatda ishchi nusxa
-- oxirgi topshirilgan versiyaga teng). Qaytarilgan hisobotni talaba tuzatayotganda rahbar faqat versiyalarni ko'radi.
create policy pp_reports_select on public.pp_reports for select to authenticated
  using (private.pp_is_owner(enrollment_id) or (status in ('submitted', 'accepted') and private.pp_can_review(enrollment_id)));
create policy pp_report_versions_select on public.pp_report_versions for select to authenticated
  using (private.pp_can_see(private.pp_report_enrollment(report_id)));
-- Tasdiqlangan to'plam — har bir faol foydalanuvchiga; qoralama — Admin va amaliyot Expert'lariga.
create policy pp_rubrics_select on public.pp_rubrics for select to authenticated
  using (private.is_active() and (status <> 'draft' or private.pp_is_practice_expert() or private.pp_can_manage()));
-- Talaba bahoni faqat Admin tasdiqlagandan keyin ko'radi.
create policy pp_assessments_select on public.pp_assessments for select to authenticated
  using (private.pp_can_review(enrollment_id) or (status = 'confirmed' and private.pp_is_owner(enrollment_id)));
create policy pp_events_select on public.pp_events for select to authenticated
  using ((enrollment_id is not null and private.pp_event_visible(enrollment_id, event, target_type, target_id))
    or (enrollment_id is null and private.pp_can_manage()));
create policy pp_ai_feedback_select on public.pp_ai_feedback for select to authenticated
  using (private.pp_work_visible(target_type, target_id));

revoke all on public.pp_places, public.pp_periods, public.pp_enrollments, public.pp_entries, public.pp_lessons, public.pp_tasks,
  public.pp_submissions, public.pp_files, public.pp_attachments, public.pp_comments, public.pp_portfolio_items, public.pp_reports,
  public.pp_report_versions, public.pp_rubrics, public.pp_assessments, public.pp_events, public.pp_ai_feedback
  from anon, authenticated;
grant select on public.pp_places, public.pp_periods, public.pp_enrollments, public.pp_entries, public.pp_lessons, public.pp_tasks,
  public.pp_submissions, public.pp_files, public.pp_attachments, public.pp_comments, public.pp_portfolio_items, public.pp_reports,
  public.pp_report_versions, public.pp_rubrics, public.pp_assessments, public.pp_events, public.pp_ai_feedback
  to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Yaxlitlik: tarix va izohlar faqat qo'shiladi; yuborilgan hisobot versiyasi va tasdiqlangan mezonlar o'zgarmaydi;
--    tasdiqlangan baho o'zgarmaydi; foydalanuvchi ishi o'chirilmaydi (faqat yumshoq o'chirish).
-- ---------------------------------------------------------------------------------------------
create function private.pp_report_versions_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.report_id <> old.report_id or new.version_no <> old.version_no or new.sections <> old.sections
     or new.submitted_by <> old.submitted_by or new.submitted_at <> old.submitted_at then
    raise exception 'pp_report_versions: content is immutable' using errcode = 'restrict_violation';
  end if;
  if old.decision <> 'pending' then
    raise exception 'pp_report_versions: decision is final' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function private.pp_rubrics_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and (new.criteria <> old.criteria or new.title <> old.title or new.code <> old.code or new.version <> old.version
     or new.expert_review is distinct from old.expert_review or new.approved_at is distinct from old.approved_at) then
    raise exception 'pp_rubrics: approved rubric is immutable' using errcode = 'restrict_violation';
  end if;
  if old.status = 'retired' and new.status <> 'retired' then
    raise exception 'pp_rubrics: retired rubric is final' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function private.pp_assessments_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'confirmed' then
    raise exception 'pp_assessments: confirmed assessment is final' using errcode = 'restrict_violation';
  end if;
  if new.enrollment_id <> old.enrollment_id then
    raise exception 'pp_assessments: enrollment is immutable' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function private.pp_files_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.enrollment_id <> old.enrollment_id or new.object_path <> old.object_path or new.sha256 <> old.sha256
     or new.mime_type <> old.mime_type or new.size_bytes <> old.size_bytes or new.uploaded_by <> old.uploaded_by then
    raise exception 'pp_files: content is immutable' using errcode = 'restrict_violation';
  end if;
  if old.removed_at is not null and new.removed_at is null then
    raise exception 'pp_files: removal is final' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create trigger pp_report_versions_guard before update on public.pp_report_versions for each row execute function private.pp_report_versions_guard();
create trigger pp_rubrics_guard before update on public.pp_rubrics for each row execute function private.pp_rubrics_guard();
create trigger pp_assessments_guard before update on public.pp_assessments for each row execute function private.pp_assessments_guard();
create trigger pp_files_guard before update on public.pp_files for each row execute function private.pp_files_guard();

create trigger pp_places_updated_at before update on public.pp_places for each row execute function private.set_updated_at();
create trigger pp_periods_updated_at before update on public.pp_periods for each row execute function private.set_updated_at();
create trigger pp_enrollments_updated_at before update on public.pp_enrollments for each row execute function private.set_updated_at();
create trigger pp_entries_updated_at before update on public.pp_entries for each row execute function private.set_updated_at();
create trigger pp_lessons_updated_at before update on public.pp_lessons for each row execute function private.set_updated_at();
create trigger pp_tasks_updated_at before update on public.pp_tasks for each row execute function private.set_updated_at();
create trigger pp_submissions_updated_at before update on public.pp_submissions for each row execute function private.set_updated_at();
create trigger pp_portfolio_items_updated_at before update on public.pp_portfolio_items for each row execute function private.set_updated_at();
create trigger pp_reports_updated_at before update on public.pp_reports for each row execute function private.set_updated_at();
create trigger pp_assessments_updated_at before update on public.pp_assessments for each row execute function private.set_updated_at();

create trigger pp_events_forbid_update before update on public.pp_events for each row execute function private.forbid_mutation();
create trigger pp_events_forbid_delete before delete on public.pp_events for each row execute function private.forbid_mutation();
create trigger pp_comments_forbid_update before update on public.pp_comments for each row execute function private.forbid_mutation();
create trigger pp_comments_forbid_delete before delete on public.pp_comments for each row execute function private.forbid_mutation();
create trigger pp_ai_feedback_forbid_update before update on public.pp_ai_feedback for each row execute function private.forbid_mutation();
create trigger pp_ai_feedback_forbid_delete before delete on public.pp_ai_feedback for each row execute function private.forbid_mutation();
create trigger pp_report_versions_forbid_delete before delete on public.pp_report_versions for each row execute function private.forbid_mutation();
create trigger pp_rubrics_forbid_delete before delete on public.pp_rubrics for each row execute function private.forbid_mutation();
create trigger pp_assessments_forbid_delete before delete on public.pp_assessments for each row execute function private.forbid_mutation();
create trigger pp_entries_forbid_delete before delete on public.pp_entries for each row execute function private.forbid_mutation();
create trigger pp_lessons_forbid_delete before delete on public.pp_lessons for each row execute function private.forbid_mutation();
create trigger pp_submissions_forbid_delete before delete on public.pp_submissions for each row execute function private.forbid_mutation();
create trigger pp_files_forbid_delete before delete on public.pp_files for each row execute function private.forbid_mutation();
create trigger pp_portfolio_items_forbid_delete before delete on public.pp_portfolio_items for each row execute function private.forbid_mutation();
create trigger pp_reports_forbid_delete before delete on public.pp_reports for each row execute function private.forbid_mutation();
create trigger pp_enrollments_forbid_delete before delete on public.pp_enrollments for each row execute function private.forbid_mutation();
create trigger pp_periods_forbid_delete before delete on public.pp_periods for each row execute function private.forbid_mutation();

-- ---------------------------------------------------------------------------------------------
-- 7. Storage: yopiq bucket `practice-files`, yo'l <biriktirish id>/<fayl id>.<kengaytma>. Yangilash yo'q (xesh buziladi).
--    Foydalanuvchi nomidan yozish siyosati YO'Q — yozuvchi faqat server (L-2 bilan bir xil).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'practice-files', 'practice-files', false, 52428800,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'video/mp4'
  ]
)
on conflict (id) do update set public = false;

create function private.pp_enrollment_of_object(p_name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|png|jpg|mp4)$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

-- Yuklash mumkinmi (server faylni qabul qilishdan OLDIN so'raydi): talaba yoza oladi, yuklash yoqilgan, chegara ichida.
-- Video — alohida yoqilganda. Bucket'dagi obyektlar soni ham cheklangan (bog'lanmagan obyektlar bilan to'ldirib bo'lmaydi).
-- `p_size` — e'lon qilingan o'lcham: chegaradan katta fayl Storage'ga yozilmasdan oldin rad etiladi.
create function public.pp_can_upload(p_enrollment uuid, p_video boolean default false, p_size bigint default null) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.pp_student_can_write(p_enrollment) and s.uploads_enabled and (not coalesce(p_video, false) or s.video_enabled)
      and (p_size is null or p_size <= case when coalesce(p_video, false) then s.max_video_bytes else s.max_file_bytes end)
      and (select count(*) from public.pp_files f where f.enrollment_id = p_enrollment and f.removed_at is null) < s.max_files_per_enrollment
      and (select count(*) from storage.objects o where o.bucket_id = 'practice-files' and split_part(o.name, '/', 1) = p_enrollment::text)
        < s.max_files_per_enrollment * 3
    from private.pp_settings s
  ), false);
$$;

create function private.pp_can_read_object(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.pp_can_see_file(f.id) from public.pp_files f where f.object_path = p_name), false);
$$;

-- O'chirish: (a) olib tashlangan fayl — uni yuklagan; (b) bazaga bog'lanmagan obyekt — uni yuklagan foydalanuvchi.
create function private.pp_object_deletable(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active() and (
    exists (
      select 1 from public.pp_files f
      where f.object_path = p_name and f.removed_at is not null and f.uploaded_by = (select auth.uid())
    )
    or (
      not exists (select 1 from public.pp_files f where f.object_path = p_name)
      and exists (select 1 from private.pp_uploads u where u.object_path = p_name and u.user_id = (select auth.uid()))
    )
  );
$$;

-- O'qish: faylni ko'ra oladigan foydalanuvchi; shuningdek o'chirilishi mumkin bo'lgan obyekt — uni yuklagan foydalanuvchiga
-- (PostgreSQL `delete ... where` da SELECT siyosatini ham qo'llaydi; aks holda Storage API olib tashlangan faylni o'chira olmaydi).
create policy practice_files_select on storage.objects for select to authenticated
  using (bucket_id = 'practice-files' and (private.pp_can_read_object(name) or private.pp_object_deletable(name)));
create policy practice_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'practice-files' and private.pp_object_deletable(name));

-- ---------------------------------------------------------------------------------------------
-- 8. Admin: amaliyot joylari, davrlar, biriktirish, rahbarlar, topshiriqlar, sozlama.
-- ---------------------------------------------------------------------------------------------
create function public.pp_save_place(p_id uuid, p_name text, p_region text, p_district text, p_address text, p_active boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_text_ok(p_name, 2, 200) then raise exception 'invalid' using errcode = '22023', hint = 'name'; end if;
  if not private.pp_text_max(p_region, 100) then raise exception 'invalid' using errcode = '22023', hint = 'region'; end if;
  if not private.pp_text_max(p_district, 100) then raise exception 'invalid' using errcode = '22023', hint = 'district'; end if;
  if not private.pp_text_max(p_address, 300) then raise exception 'invalid' using errcode = '22023', hint = 'address'; end if;
  if p_id is null then
    insert into public.pp_places (name, region, district, address, active, created_by)
    values (btrim(p_name), btrim(coalesce(p_region, '')), btrim(coalesce(p_district, '')), btrim(coalesce(p_address, '')),
      coalesce(p_active, true), (select auth.uid()))
    returning id into v_id;
  else
    update public.pp_places p set name = btrim(p_name), region = btrim(coalesce(p_region, '')), district = btrim(coalesce(p_district, '')),
      address = btrim(coalesce(p_address, '')), active = coalesce(p_active, p.active)
    where p.id = p_id returning p.id into v_id;
    if v_id is null then raise exception 'not found' using errcode = 'PL001'; end if;
  end if;
  perform private.audit('practice.place_saved', 'practice_place', v_id::text, '{}'::jsonb);
  return v_id;
end;
$$;

-- Talablar: faqat ma'lum kalitlar, butun son 0..365.
create function private.pp_requirements_ok(p_value jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and jsonb_typeof(p_value) = 'object'
    and not exists (
      select 1 from jsonb_each(p_value) kv
      where kv.key not in ('min_diary_days', 'min_observed_lessons', 'min_taught_lessons')
        or jsonb_typeof(kv.value) <> 'number' or kv.value::text !~ '^[0-9]{1,3}$' or kv.value::text::integer > 365
    );
$$;

create function public.pp_save_period(
  p_id uuid,
  p_revision integer,
  p_title text,
  p_academic_year text,
  p_starts_on date,
  p_ends_on date,
  p_course_years smallint[],
  p_institution uuid,
  p_requirements jsonb
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_periods;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_text_ok(p_title, 3, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if coalesce(p_academic_year, '') !~ '^[0-9]{4}-[0-9]{4}$'
     or split_part(p_academic_year, '-', 2)::integer <> split_part(p_academic_year, '-', 1)::integer + 1 then
    raise exception 'invalid' using errcode = '22023', hint = 'academicYear';
  end if;
  if p_starts_on is null then raise exception 'invalid' using errcode = '22023', hint = 'startsOn'; end if;
  if p_ends_on is null or p_ends_on < p_starts_on or p_ends_on - p_starts_on > 366 then
    raise exception 'invalid' using errcode = '22023', hint = 'endsOn';
  end if;
  if not (coalesce(p_course_years, '{}') <@ array[1, 2, 3, 4, 5, 6]::smallint[]) then
    raise exception 'invalid' using errcode = '22023', hint = 'courseYears';
  end if;
  if p_institution is not null and not exists (select 1 from public.institutions i where i.id = p_institution) then
    raise exception 'invalid' using errcode = '22023', hint = 'institution';
  end if;
  if not private.pp_requirements_ok(coalesce(p_requirements, '{}'::jsonb)) then
    raise exception 'invalid' using errcode = '22023', hint = 'requirements';
  end if;

  if p_id is null then
    insert into public.pp_periods (title, academic_year, starts_on, ends_on, course_years, institution_id, requirements, created_by)
    values (btrim(p_title), p_academic_year, p_starts_on, p_ends_on, coalesce(p_course_years, '{}'), p_institution,
      coalesce(p_requirements, '{}'::jsonb), (select auth.uid()))
    returning * into v_row;
    insert into public.pp_events (period_id, actor_id, event, target_type, target_id) values (v_row.id, (select auth.uid()), 'period_created', 'period', v_row.id);
    perform private.audit('practice.period_created', 'practice_period', v_row.id::text, '{}'::jsonb);
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_periods p where p.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status = 'archived' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_periods p set title = btrim(p_title), academic_year = p_academic_year, starts_on = p_starts_on, ends_on = p_ends_on,
    course_years = coalesce(p_course_years, '{}'), institution_id = p_institution, requirements = coalesce(p_requirements, '{}'::jsonb),
    revision = p.revision + 1
  where p.id = p_id returning * into v_row;
  insert into public.pp_events (period_id, actor_id, event, target_type, target_id) values (p_id, (select auth.uid()), 'period_updated', 'period', p_id);
  perform private.audit('practice.period_updated', 'practice_period', p_id::text, jsonb_build_object('revision', v_row.revision));
  return query select v_row.id, v_row.revision;
end;
$$;

-- Holat: draft → open → closed → archived; closed → open (qayta ochish) mumkin.
create function public.pp_set_period_status(p_id uuid, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  select p.status into v_old from public.pp_periods p where p.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not ((v_old = 'draft' and p_status = 'open') or (v_old = 'open' and p_status = 'closed')
          or (v_old = 'closed' and p_status in ('open', 'archived'))) then
    raise exception 'transition' using errcode = 'PL002', hint = 'status';
  end if;
  update public.pp_periods p set status = p_status, revision = p.revision + 1 where p.id = p_id;
  insert into public.pp_events (period_id, actor_id, event, target_type, target_id, details)
  values (p_id, (select auth.uid()), 'period_status', 'period', p_id, jsonb_build_object('from', v_old, 'to', p_status));
  perform private.audit('practice.period_status', 'practice_period', p_id::text, jsonb_build_object('from', v_old, 'to', p_status));
end;
$$;

-- Talaba davrga mos: faol, `student` roli, davr muassasasi va kursi mos (davrda belgilangan bo'lsa).
create function private.pp_student_fits(p_period uuid, p_student uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles s join public.pp_periods p on p.id = p_period
    where s.id = p_student and s.status = 'active'
      and exists (select 1 from public.user_roles r where r.user_id = s.id and r.role_code = 'student' and r.revoked_at is null and r.scope_type is null)
      and (p.institution_id is null or s.institution_id = p.institution_id)
      and (cardinality(p.course_years) = 0 or s.course_year = any (p.course_years))
  );
$$;

create function private.pp_check_enrollment_fields(p_place uuid, p_place_other text, p_class text, p_mentor_name text, p_mentor_position text, p_study_form text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_place is not null and not exists (select 1 from public.pp_places p where p.id = p_place) then
    raise exception 'invalid' using errcode = '22023', hint = 'place';
  end if;
  if not private.pp_text_max(p_place_other, 200) then raise exception 'invalid' using errcode = '22023', hint = 'placeOther'; end if;
  if not private.pp_text_max(p_class, 20) then raise exception 'invalid' using errcode = '22023', hint = 'classLabel'; end if;
  if not private.pp_text_max(p_mentor_name, 120) then raise exception 'invalid' using errcode = '22023', hint = 'mentorName'; end if;
  if not private.pp_text_max(p_mentor_position, 120) then raise exception 'invalid' using errcode = '22023', hint = 'mentorPosition'; end if;
  if p_study_form is not null and p_study_form not in ('full_time', 'part_time', 'evening') then
    raise exception 'invalid' using errcode = '22023', hint = 'studyForm';
  end if;
end;
$$;

create function public.pp_enroll_student(
  p_period uuid,
  p_username text,
  p_place uuid,
  p_place_other text,
  p_class text,
  p_mentor_name text,
  p_mentor_position text,
  p_study_form text,
  p_supervisor uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_status text;
  v_id uuid;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  select p.status into v_status from public.pp_periods p where p.id = p_period for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_status = 'archived' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  select s.id into v_student from public.profiles s where lower(s.username) = lower(btrim(coalesce(p_username, '')));
  if v_student is null or not private.pp_student_fits(p_period, v_student) then
    raise exception 'invalid' using errcode = '22023', hint = 'username';
  end if;
  perform private.pp_check_enrollment_fields(p_place, p_place_other, p_class, p_mentor_name, p_mentor_position, p_study_form);
  if p_supervisor is not null and not private.pp_expert_covers(p_supervisor, v_student) then
    raise exception 'invalid' using errcode = '22023', hint = 'supervisor';
  end if;
  begin
    insert into public.pp_enrollments (period_id, student_id, place_id, place_other, class_label, mentor_name, mentor_position, study_form, supervisor_id, created_by)
    values (p_period, v_student, p_place, btrim(coalesce(p_place_other, '')), btrim(coalesce(p_class, '')), btrim(coalesce(p_mentor_name, '')),
      btrim(coalesce(p_mentor_position, '')), p_study_form, p_supervisor, (select auth.uid()))
    returning id into v_id;
  exception
    when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end;
  perform private.pp_log(v_id, 'enrolled', 'enrollment', v_id, jsonb_build_object('supervisor', p_supervisor));
  perform private.audit('practice.enrolled', 'practice_enrollment', v_id::text, jsonb_build_object('period_id', p_period));
  return v_id;
end;
$$;

-- Guruh bo'yicha ommaviy biriktirish: muassasa (majburiy), kurs va guruh (ixtiyoriy). Allaqachon biriktirilganlar va davrga
-- mos kelmaganlar o'tkazib yuboriladi. Rahbar faqat uni qamraydigan talabalarga yoziladi (qolganlariga null).
create function public.pp_enroll_group(
  p_period uuid,
  p_institution uuid,
  p_course_year smallint,
  p_group text,
  p_study_form text,
  p_place uuid,
  p_supervisor uuid
) returns table (added integer, skipped integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_added integer := 0;
  v_skipped integer := 0;
  v_student record;
  v_id uuid;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  select p.status into v_status from public.pp_periods p where p.id = p_period for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_status = 'archived' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_institution is null or not exists (select 1 from public.institutions i where i.id = p_institution) then
    raise exception 'invalid' using errcode = '22023', hint = 'institution';
  end if;
  if p_course_year is not null and p_course_year not between 1 and 6 then raise exception 'invalid' using errcode = '22023', hint = 'courseYear'; end if;
  if not private.pp_text_max(p_group, 40) then raise exception 'invalid' using errcode = '22023', hint = 'group'; end if;
  perform private.pp_check_enrollment_fields(p_place, '', '', '', '', p_study_form);
  if p_supervisor is not null and not exists (
    select 1 from public.user_roles r where r.user_id = p_supervisor and r.role_code = 'expert' and r.revoked_at is null and r.scope_type is null
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'supervisor';
  end if;

  for v_student in
    select s.id from public.profiles s
    where s.institution_id = p_institution and s.status = 'active'
      and (p_course_year is null or s.course_year = p_course_year)
      and (nullif(btrim(coalesce(p_group, '')), '') is null or lower(btrim(s.group_name)) = lower(btrim(p_group)))
      and exists (select 1 from public.user_roles r where r.user_id = s.id and r.role_code = 'student' and r.revoked_at is null and r.scope_type is null)
    order by s.id
  loop
    if not private.pp_student_fits(p_period, v_student.id)
       or exists (select 1 from public.pp_enrollments e where e.period_id = p_period and e.student_id = v_student.id) then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    insert into public.pp_enrollments (period_id, student_id, place_id, study_form, supervisor_id, created_by)
    values (p_period, v_student.id, p_place, p_study_form,
      case when private.pp_expert_covers(p_supervisor, v_student.id) then p_supervisor end, (select auth.uid()))
    returning id into v_id;
    perform private.pp_log(v_id, 'enrolled', 'enrollment', v_id, jsonb_build_object('bulk', true));
    v_added := v_added + 1;
  end loop;
  insert into public.pp_events (period_id, actor_id, event, target_type, target_id, details)
  values (p_period, (select auth.uid()), 'group_enrolled', 'period', p_period, jsonb_build_object('added', v_added, 'skipped', v_skipped));
  perform private.audit('practice.group_enrolled', 'practice_period', p_period::text, jsonb_build_object('added', v_added, 'skipped', v_skipped));
  return query select v_added, v_skipped;
end;
$$;

create function public.pp_update_enrollment(
  p_id uuid,
  p_revision integer,
  p_place uuid,
  p_place_other text,
  p_class text,
  p_mentor_name text,
  p_mentor_position text,
  p_study_form text,
  p_supervisor uuid,
  p_status text
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_enrollments;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_row from public.pp_enrollments e where e.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  -- Tasdiqlangan baho bilan yakunlangan amaliyot o'zgarmaydi; arxivdagi davr ham.
  if v_row.status = 'completed' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if exists (select 1 from public.pp_periods p where p.id = v_row.period_id and p.status = 'archived') then
    raise exception 'locked' using errcode = 'PL002', hint = 'period';
  end if;
  perform private.pp_check_enrollment_fields(p_place, p_place_other, p_class, p_mentor_name, p_mentor_position, p_study_form);
  if p_supervisor is not null and p_supervisor is distinct from v_row.supervisor_id and not private.pp_expert_covers(p_supervisor, v_row.student_id) then
    raise exception 'invalid' using errcode = '22023', hint = 'supervisor';
  end if;
  if p_status not in ('active', 'completed', 'withdrawn') then raise exception 'invalid' using errcode = '22023', hint = 'status'; end if;
  -- Yakunlash faqat tasdiqlangan baho bilan (pp_confirm_assessment).
  if p_status = 'completed' and v_row.status <> 'completed' then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  update public.pp_enrollments e set place_id = p_place, place_other = btrim(coalesce(p_place_other, '')), class_label = btrim(coalesce(p_class, '')),
    mentor_name = btrim(coalesce(p_mentor_name, '')), mentor_position = btrim(coalesce(p_mentor_position, '')), study_form = p_study_form,
    supervisor_id = p_supervisor, status = p_status, revision = e.revision + 1
  where e.id = p_id returning * into v_row;
  perform private.pp_log(p_id, 'enrollment_updated', 'enrollment', p_id, jsonb_build_object('supervisor', p_supervisor, 'status', p_status));
  perform private.audit('practice.enrollment_updated', 'practice_enrollment', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;

create function public.pp_save_task(
  p_id uuid,
  p_period uuid,
  p_title text,
  p_description text,
  p_kind text,
  p_due_on date,
  p_required boolean,
  p_status text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_period public.pp_periods;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_text_ok(p_title, 3, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if not private.pp_text_max(p_description, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'description'; end if;
  if p_kind is null or p_kind not in ('diary', 'lesson', 'observation', 'document', 'report', 'other') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if coalesce(p_status, 'active') not in ('active', 'closed') then raise exception 'invalid' using errcode = '22023', hint = 'status'; end if;
  if p_id is null then
    select * into v_period from public.pp_periods p where p.id = p_period;
    if not found then raise exception 'not found' using errcode = 'PL001'; end if;
    if v_period.status = 'archived' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
    if p_due_on is not null and (p_due_on < v_period.starts_on or p_due_on > v_period.ends_on + 60) then
      raise exception 'invalid' using errcode = '22023', hint = 'dueOn';
    end if;
    insert into public.pp_tasks (period_id, title, description, kind, due_on, required, status, created_by)
    values (p_period, btrim(p_title), btrim(coalesce(p_description, '')), p_kind, p_due_on, coalesce(p_required, true), coalesce(p_status, 'active'), (select auth.uid()))
    returning id into v_id;
  else
    select p.* into v_period from public.pp_tasks t join public.pp_periods p on p.id = t.period_id where t.id = p_id;
    if not found then raise exception 'not found' using errcode = 'PL001'; end if;
    if v_period.status = 'archived' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
    if p_due_on is not null and (p_due_on < v_period.starts_on or p_due_on > v_period.ends_on + 60) then
      raise exception 'invalid' using errcode = '22023', hint = 'dueOn';
    end if;
    update public.pp_tasks t set title = btrim(p_title), description = btrim(coalesce(p_description, '')), kind = p_kind, due_on = p_due_on,
      required = coalesce(p_required, t.required), status = coalesce(p_status, t.status)
    where t.id = p_id returning t.id into v_id;
  end if;
  insert into public.pp_events (period_id, actor_id, event, target_type, target_id) values (v_period.id, (select auth.uid()), 'task_saved', 'task', v_id);
  perform private.audit('practice.task_saved', 'practice_task', v_id::text, '{}'::jsonb);
  return v_id;
end;
$$;

-- Sozlama: o'qish — har bir faol foydalanuvchi (interfeysda chegaralar ko'rsatiladi); o'zgartirish — `settings.manage`.
create function public.pp_settings() returns table (
  uploads_enabled boolean, video_enabled boolean, max_file_bytes bigint, max_video_bytes bigint, max_files_per_enrollment integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.uploads_enabled, s.video_enabled, s.max_file_bytes, s.max_video_bytes, s.max_files_per_enrollment
  from private.pp_settings s where private.is_active();
$$;

create function public.pp_set_settings(p_uploads boolean, p_video boolean, p_max_file bigint, p_max_video bigint, p_max_files integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('settings.manage', 'all') then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_max_file is null or p_max_file not between 1048576 and 52428800 then raise exception 'invalid' using errcode = '22023', hint = 'maxFile'; end if;
  if p_max_video is null or p_max_video not between 1048576 and 52428800 then raise exception 'invalid' using errcode = '22023', hint = 'maxVideo'; end if;
  if p_max_files is null or p_max_files not between 1 and 500 then raise exception 'invalid' using errcode = '22023', hint = 'maxFiles'; end if;
  update private.pp_settings s set uploads_enabled = coalesce(p_uploads, s.uploads_enabled), video_enabled = coalesce(p_video, s.video_enabled),
    max_file_bytes = p_max_file, max_video_bytes = p_max_video, max_files_per_enrollment = p_max_files, updated_at = now();
  perform private.audit('settings.practice_changed', 'settings', 'practice',
    jsonb_build_object('uploads', p_uploads, 'video', p_video, 'max_file', p_max_file, 'max_video', p_max_video, 'max_files', p_max_files));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 9. Talaba: kundalik, darslar, topshiriqlar, portfolio, yakuniy hisobot, fayllar.
--    Hamma yozish: o'z biriktirishi faol, davr ochiq (`pp_student_can_write`), ish holati `draft`/`returned`,
--    `revision` mos (eski oynadan yozib bo'lmaydi). Xato — matnsiz kod (PL001 / PL002+hint / 22023+hint).
-- ---------------------------------------------------------------------------------------------
create function private.pp_require_writer(p_enrollment uuid) returns public.pp_periods
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_period public.pp_periods;
begin
  if not private.pp_is_owner(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_student_can_write(p_enrollment) then raise exception 'locked' using errcode = 'PL002', hint = 'period'; end if;
  select p.* into v_period from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id where e.id = p_enrollment;
  return v_period;
end;
$$;

create function public.pp_save_entry(
  p_enrollment uuid,
  p_id uuid,
  p_revision integer,
  p_entry_date date,
  p_place text,
  p_activities text,
  p_observations text,
  p_results text,
  p_reflection text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.pp_periods;
  v_row public.pp_entries;
begin
  v_period := private.pp_require_writer(p_enrollment);
  if p_entry_date is null or p_entry_date < v_period.starts_on or p_entry_date > least(v_period.ends_on, current_date) then
    raise exception 'invalid' using errcode = '22023', hint = 'entryDate';
  end if;
  if not private.pp_text_max(p_place, 200) then raise exception 'invalid' using errcode = '22023', hint = 'place'; end if;
  if not private.pp_text_max(p_activities, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'activities'; end if;
  if not private.pp_text_max(p_observations, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'observations'; end if;
  if not private.pp_text_max(p_results, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'results'; end if;
  if not private.pp_text_max(p_reflection, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'reflection'; end if;

  if p_id is null then
    begin
      insert into public.pp_entries (enrollment_id, entry_date, place, activities, observations, results, reflection)
      values (p_enrollment, p_entry_date, btrim(coalesce(p_place, '')), coalesce(p_activities, ''), coalesce(p_observations, ''),
        coalesce(p_results, ''), coalesce(p_reflection, ''))
      returning * into v_row;
    exception
      when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'entryDate';
    end;
    perform private.pp_log(p_enrollment, 'entry_created', 'entry', v_row.id);
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_entries x where x.id = p_id and x.enrollment_id = p_enrollment and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  begin
    update public.pp_entries x set entry_date = p_entry_date, place = btrim(coalesce(p_place, '')), activities = coalesce(p_activities, ''),
      observations = coalesce(p_observations, ''), results = coalesce(p_results, ''), reflection = coalesce(p_reflection, ''),
      revision = x.revision + 1
    where x.id = p_id returning * into v_row;
  exception
    when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'entryDate';
  end;
  return query select v_row.id, v_row.revision;
end;
$$;

-- O'tkazilgan darsga I modulidagi o'z dars rejasini bog'lash mumkin (nomi nusxa sifatida saqlanadi).
create function public.pp_save_lesson(
  p_enrollment uuid,
  p_id uuid,
  p_revision integer,
  p_kind text,
  p_lesson_date date,
  p_class text,
  p_subject text,
  p_topic text,
  p_teacher_role text,
  p_notes text,
  p_analysis text,
  p_mentor_feedback text,
  p_plan_ref uuid
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period public.pp_periods;
  v_row public.pp_lessons;
  v_plan_title text;
begin
  v_period := private.pp_require_writer(p_enrollment);
  if p_kind is null or p_kind not in ('observed', 'taught') then raise exception 'invalid' using errcode = '22023', hint = 'kind'; end if;
  if p_lesson_date is null or p_lesson_date < v_period.starts_on or p_lesson_date > least(v_period.ends_on, current_date) then
    raise exception 'invalid' using errcode = '22023', hint = 'lessonDate';
  end if;
  if not private.pp_text_max(p_class, 20) then raise exception 'invalid' using errcode = '22023', hint = 'classLabel'; end if;
  if not private.pp_text_ok(p_subject, 2, 100) then raise exception 'invalid' using errcode = '22023', hint = 'subject'; end if;
  if not private.pp_text_ok(p_topic, 2, 200) then raise exception 'invalid' using errcode = '22023', hint = 'topic'; end if;
  if not private.pp_text_max(p_teacher_role, 120) then raise exception 'invalid' using errcode = '22023', hint = 'teacherRole'; end if;
  if not private.pp_text_max(p_notes, 6000) then raise exception 'invalid' using errcode = '22023', hint = 'notes'; end if;
  if not private.pp_text_max(p_analysis, 6000) then raise exception 'invalid' using errcode = '22023', hint = 'analysis'; end if;
  if not private.pp_text_max(p_mentor_feedback, 2000) then raise exception 'invalid' using errcode = '22023', hint = 'mentorFeedback'; end if;
  if p_plan_ref is not null then
    if p_kind <> 'taught' then raise exception 'invalid' using errcode = '22023', hint = 'plan'; end if;
    select l.title into v_plan_title from public.il_lessons l where l.id = p_plan_ref and l.author_id = (select auth.uid());
    if v_plan_title is null then raise exception 'invalid' using errcode = '22023', hint = 'plan'; end if;
  end if;

  if p_id is null then
    insert into public.pp_lessons (enrollment_id, kind, lesson_date, class_label, subject, topic, teacher_role, notes, analysis, mentor_feedback,
      plan_module, plan_ref, plan_title)
    values (p_enrollment, p_kind, p_lesson_date, btrim(coalesce(p_class, '')), btrim(p_subject), btrim(p_topic), btrim(coalesce(p_teacher_role, '')),
      coalesce(p_notes, ''), coalesce(p_analysis, ''), coalesce(p_mentor_feedback, ''),
      case when p_plan_ref is not null then 'innovative_lessons' end, p_plan_ref, left(v_plan_title, 200))
    returning * into v_row;
    perform private.pp_log(p_enrollment, 'lesson_created', 'lesson', v_row.id, jsonb_build_object('kind', p_kind));
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_lessons x where x.id = p_id and x.enrollment_id = p_enrollment and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_lessons x set kind = p_kind, lesson_date = p_lesson_date, class_label = btrim(coalesce(p_class, '')), subject = btrim(p_subject),
    topic = btrim(p_topic), teacher_role = btrim(coalesce(p_teacher_role, '')), notes = coalesce(p_notes, ''), analysis = coalesce(p_analysis, ''),
    mentor_feedback = coalesce(p_mentor_feedback, ''),
    plan_module = case when p_plan_ref is not null then 'innovative_lessons' end, plan_ref = p_plan_ref, plan_title = left(v_plan_title, 200),
    revision = x.revision + 1
  where x.id = p_id returning * into v_row;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Topshiriq javobi. Qaytarilgan urinish tarixda qoladi: tuzatish yangi urinish (qoralama) ochadi. `p_revision` — oxirgi
-- urinishning versiyasi (birinchi urinishda null).
create function public.pp_save_submission(p_task uuid, p_revision integer, p_body text) returns table (id uuid, revision integer, attempt integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.pp_tasks;
  v_enrollment uuid;
  v_last public.pp_submissions;
  v_row public.pp_submissions;
begin
  select t.* into v_task from public.pp_tasks t where t.id = p_task;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  select e.id into v_enrollment from public.pp_enrollments e where e.period_id = v_task.period_id and e.student_id = (select auth.uid());
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_enrollment);
  if v_task.status <> 'active' then raise exception 'locked' using errcode = 'PL002', hint = 'task'; end if;
  if not private.pp_text_max(p_body, 8000) then raise exception 'invalid' using errcode = '22023', hint = 'body'; end if;

  select * into v_last from public.pp_submissions s where s.task_id = p_task and s.enrollment_id = v_enrollment
  order by s.attempt desc limit 1 for update;
  if not found then
    if p_revision is not null then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
    begin
      insert into public.pp_submissions (task_id, enrollment_id, attempt, body) values (p_task, v_enrollment, 1, coalesce(p_body, ''))
      returning * into v_row;
    exception
      when unique_violation then raise exception 'stale' using errcode = 'PL002', hint = 'revision';
    end;
    perform private.pp_log(v_enrollment, 'submission_created', 'submission', v_row.id, jsonb_build_object('task_id', p_task));
  elsif p_revision is distinct from v_last.revision then
    raise exception 'stale' using errcode = 'PL002', hint = 'revision';
  elsif v_last.status = 'draft' then
    update public.pp_submissions s set body = coalesce(p_body, ''), revision = s.revision + 1 where s.id = v_last.id returning * into v_row;
  elsif v_last.status = 'returned' then
    if v_last.attempt >= 50 then raise exception 'limit' using errcode = 'PL002', hint = 'attempts'; end if;
    insert into public.pp_submissions (task_id, enrollment_id, attempt, body) values (p_task, v_enrollment, v_last.attempt + 1, coalesce(p_body, ''))
    returning * into v_row;
    -- Qaytarilgan urinishdagi fayllar yangi urinishga ko'chadi (talaba qayta yuklamaydi).
    insert into public.pp_attachments (target_type, target_id, file_id)
    select 'submission', v_row.id, a.file_id from public.pp_attachments a join public.pp_files f on f.id = a.file_id
    where a.target_type = 'submission' and a.target_id = v_last.id and f.removed_at is null;
    perform private.pp_log(v_enrollment, 'submission_reopened', 'submission', v_row.id, jsonb_build_object('task_id', p_task, 'attempt', v_row.attempt));
  else
    raise exception 'locked' using errcode = 'PL002', hint = 'status';
  end if;
  return query select v_row.id, v_row.revision, v_row.attempt;
end;
$$;

-- Hisobot bo'limlari: ma'lum kalitlar, har biri matn (≤ 6000).
create function private.pp_report_sections_ok(p_sections jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_sections is not null and jsonb_typeof(p_sections) = 'object'
    and not exists (
      select 1 from jsonb_each(p_sections) kv
      where kv.key not in ('summary', 'activities', 'lessons', 'achievements', 'difficulties', 'conclusions', 'suggestions')
        or jsonb_typeof(kv.value) <> 'string' or char_length(kv.value #>> '{}') > 6000
    );
$$;

create function public.pp_save_report(p_enrollment uuid, p_revision integer, p_sections jsonb) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_reports;
begin
  perform private.pp_require_writer(p_enrollment);
  if not private.pp_report_sections_ok(p_sections) then raise exception 'invalid' using errcode = '22023', hint = 'sections'; end if;
  select * into v_row from public.pp_reports r where r.enrollment_id = p_enrollment for update;
  if not found then
    if p_revision is not null then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
    begin
      insert into public.pp_reports (enrollment_id, sections) values (p_enrollment, p_sections) returning * into v_row;
    exception
      when unique_violation then raise exception 'stale' using errcode = 'PL002', hint = 'revision';
    end;
    perform private.pp_log(p_enrollment, 'report_created', 'report', v_row.id);
    return v_row.revision;
  end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_reports r set sections = p_sections, revision = r.revision + 1 where r.id = v_row.id returning * into v_row;
  return v_row.revision;
end;
$$;

-- Portfolio manbasi talabaning o'ziga tegishli bo'lishi shart. Modul ishlari — faqat yakunlangan (baholangan,
-- tasdiqlangan, topshirilgan yoki e'lon qilingan) ishlar.
create function private.pp_module_item_title(p_module text, p_source uuid, p_student uuid) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case p_module
    when 'pedagogical_observation' then (
      select l.title from public.po_observations o join public.po_lessons l on l.id = o.lesson_id
      where o.id = p_source and o.student_id = p_student and o.status = 'graded')
    when 'innovative_lessons' then (
      select l.title from public.il_lessons l where l.id = p_source and l.author_id = p_student and l.status = 'approved')
    when 'linguistic_knowledge' then (
      select t.title from public.lg_test_attempts a join public.lg_tests t on t.id = a.test_id
      where a.id = p_source and a.student_id = p_student and a.status = 'submitted')
    when 'project_learning' then (
      select p.title from public.pj_projects p
      where p.id = p_source and p.deleted_at is null and p.published_at is not null
        and exists (select 1 from public.pj_members m where m.project_id = p.id and m.user_id = p_student and m.status = 'active'))
  end;
$$;

create function private.pp_source_ok(p_enrollment uuid, p_type text, p_source uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_type
    when 'entry' then exists (select 1 from public.pp_entries x where x.id = p_source and x.enrollment_id = p_enrollment and x.deleted_at is null)
    when 'lesson' then exists (select 1 from public.pp_lessons x where x.id = p_source and x.enrollment_id = p_enrollment and x.deleted_at is null)
    when 'submission' then exists (select 1 from public.pp_submissions x where x.id = p_source and x.enrollment_id = p_enrollment)
    when 'file' then exists (select 1 from public.pp_files x where x.id = p_source and x.enrollment_id = p_enrollment and x.removed_at is null)
    else false
  end;
$$;

create function public.pp_save_portfolio_item(
  p_enrollment uuid,
  p_id uuid,
  p_revision integer,
  p_source_type text,
  p_source_id uuid,
  p_module_code text,
  p_title text,
  p_note text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_portfolio_items;
  v_student uuid := (select auth.uid());
begin
  perform private.pp_require_writer(p_enrollment);
  if not private.pp_text_ok(p_title, 2, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if not private.pp_text_max(p_note, 2000) then raise exception 'invalid' using errcode = '22023', hint = 'note'; end if;

  if p_id is null then
    if p_source_type is null or p_source_type not in ('entry', 'lesson', 'submission', 'file', 'module') or p_source_id is null then
      raise exception 'invalid' using errcode = '22023', hint = 'source';
    end if;
    if p_source_type = 'module' then
      if p_module_code is null or private.pp_module_item_title(p_module_code, p_source_id, v_student) is null then
        raise exception 'invalid' using errcode = '22023', hint = 'source';
      end if;
    elsif p_module_code is not null or not private.pp_source_ok(p_enrollment, p_source_type, p_source_id) then
      raise exception 'invalid' using errcode = '22023', hint = 'source';
    end if;
    if (select count(*) from public.pp_portfolio_items x where x.enrollment_id = p_enrollment and x.deleted_at is null) >= 100 then
      raise exception 'limit' using errcode = 'PL002', hint = 'quota';
    end if;
    begin
      insert into public.pp_portfolio_items (enrollment_id, source_type, source_id, module_code, title, note, position)
      values (p_enrollment, p_source_type, p_source_id, p_module_code, btrim(p_title), coalesce(p_note, ''),
        coalesce((select max(x.position) from public.pp_portfolio_items x where x.enrollment_id = p_enrollment and x.deleted_at is null), 0) + 1)
      returning * into v_row;
    exception
      when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
    end;
    perform private.pp_log(p_enrollment, 'portfolio_added', 'portfolio', v_row.id, jsonb_build_object('source_type', p_source_type, 'module', p_module_code));
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pp_portfolio_items x where x.id = p_id and x.enrollment_id = p_enrollment and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_portfolio_items x set title = btrim(p_title), note = coalesce(p_note, ''), revision = x.revision + 1
  where x.id = p_id returning * into v_row;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Tartib: qo'shni element bilan o'rin almashadi (-1 yuqoriga, 1 pastga). Holatga bog'liq emas (faqat ko'rinish tartibi).
create function public.pp_move_portfolio_item(p_id uuid, p_direction integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_portfolio_items;
  v_other public.pp_portfolio_items;
begin
  select * into v_row from public.pp_portfolio_items x where x.id = p_id and x.deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_row.enrollment_id);
  if p_direction is null or p_direction not in (-1, 1) then raise exception 'invalid' using errcode = '22023', hint = 'direction'; end if;
  select * into v_other from public.pp_portfolio_items x
  where x.enrollment_id = v_row.enrollment_id and x.deleted_at is null
    and ((p_direction = -1 and x.position < v_row.position) or (p_direction = 1 and x.position > v_row.position))
  order by case when p_direction = -1 then -x.position else x.position end
  limit 1 for update;
  if not found then return; end if;
  update public.pp_portfolio_items x set position = v_other.position where x.id = v_row.id;
  update public.pp_portfolio_items x set position = v_row.position where x.id = v_other.id;
end;
$$;

-- Topshirish: bitta funksiya, bir nechta tur. Bo'sh ish yuborilmaydi; hisobot topshirilganda o'zgarmas versiya yoziladi.
create function public.pp_submit(p_type text, p_id uuid, p_revision integer) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment uuid;
  v_status text;
  v_revision integer;
  v_ok boolean;
  v_report public.pp_reports;
begin
  if p_type = 'entry' then
    select x.enrollment_id, x.status, x.revision, char_length(btrim(x.activities)) >= 10
      into v_enrollment, v_status, v_revision, v_ok from public.pp_entries x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'lesson' then
    select x.enrollment_id, x.status, x.revision, char_length(btrim(x.notes)) + char_length(btrim(x.analysis)) >= 10
      into v_enrollment, v_status, v_revision, v_ok from public.pp_lessons x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'submission' then
    select x.enrollment_id, x.status, x.revision,
        char_length(btrim(x.body)) >= 2 or exists (select 1 from public.pp_attachments a where a.target_type = 'submission' and a.target_id = x.id)
      into v_enrollment, v_status, v_revision, v_ok from public.pp_submissions x where x.id = p_id for update;
    -- Qaytarilgan urinish — tarix: tuzatish yangi urinishda (pp_save_submission).
    if v_status = 'returned' then v_status := 'history'; end if;
  elsif p_type = 'portfolio' then
    select x.enrollment_id, x.status, x.revision, true
      into v_enrollment, v_status, v_revision, v_ok from public.pp_portfolio_items x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'report' then
    select * into v_report from public.pp_reports r where r.id = p_id for update;
    if found then
      v_enrollment := v_report.enrollment_id;
      v_status := v_report.status;
      v_revision := v_report.revision;
      v_ok := char_length(btrim(coalesce(v_report.sections ->> 'summary', ''))) >= 20
        and char_length(btrim(coalesce(v_report.sections ->> 'activities', ''))) >= 20
        and char_length(btrim(coalesce(v_report.sections ->> 'conclusions', ''))) >= 20;
    end if;
  else
    raise exception 'invalid' using errcode = '22023', hint = 'type';
  end if;
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_enrollment);
  if p_type = 'submission' and not exists (
    select 1 from public.pp_tasks t join public.pp_submissions s on s.task_id = t.id where s.id = p_id and t.status = 'active'
  ) then
    raise exception 'locked' using errcode = 'PL002', hint = 'task';
  end if;
  if not private.pp_editable(v_status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  if not coalesce(v_ok, false) then raise exception 'invalid' using errcode = '22023', hint = 'incomplete'; end if;

  if p_type = 'entry' then
    update public.pp_entries x set status = 'submitted', submitted_at = now(), revision = x.revision + 1 where x.id = p_id returning x.revision into v_revision;
  elsif p_type = 'lesson' then
    update public.pp_lessons x set status = 'submitted', submitted_at = now(), revision = x.revision + 1 where x.id = p_id returning x.revision into v_revision;
  elsif p_type = 'submission' then
    update public.pp_submissions x set status = 'submitted', submitted_at = now(), revision = x.revision + 1 where x.id = p_id returning x.revision into v_revision;
  elsif p_type = 'portfolio' then
    update public.pp_portfolio_items x set status = 'submitted', submitted_at = now(), revision = x.revision + 1 where x.id = p_id returning x.revision into v_revision;
  else
    insert into public.pp_report_versions (report_id, version_no, sections, submitted_by)
    values (p_id, v_report.current_version + 1, v_report.sections, (select auth.uid()));
    update public.pp_reports r set status = 'submitted', current_version = r.current_version + 1, revision = r.revision + 1
    where r.id = p_id returning r.revision into v_revision;
  end if;
  perform private.pp_log(v_enrollment, 'submitted', p_type, p_id);
  perform private.audit('practice.submitted', 'practice_' || p_type, p_id::text, jsonb_build_object('enrollment_id', v_enrollment));
  return v_revision;
end;
$$;

-- Qoralamani o'chirish (yumshoq): faqat hali yuborilmagan kundalik, dars yoki portfolio elementi.
create function public.pp_delete_draft(p_type text, p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment uuid;
  v_status text;
begin
  if p_type = 'entry' then
    select x.enrollment_id, x.status into v_enrollment, v_status from public.pp_entries x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'lesson' then
    select x.enrollment_id, x.status into v_enrollment, v_status from public.pp_lessons x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'portfolio' then
    select x.enrollment_id, x.status into v_enrollment, v_status from public.pp_portfolio_items x where x.id = p_id and x.deleted_at is null for update;
  else
    raise exception 'invalid' using errcode = '22023', hint = 'type';
  end if;
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_enrollment);
  -- Portfolio elementi qaytarilgan bo'lsa ham olib tashlanadi (talaba tanlovi); kundalik va dars — faqat qoralama.
  if v_status <> 'draft' and not (p_type = 'portfolio' and v_status = 'returned') then
    raise exception 'locked' using errcode = 'PL002', hint = 'status';
  end if;
  if p_type = 'entry' then
    update public.pp_entries x set deleted_at = now() where x.id = p_id;
  elsif p_type = 'lesson' then
    update public.pp_lessons x set deleted_at = now() where x.id = p_id;
  else
    update public.pp_portfolio_items x set deleted_at = now() where x.id = p_id;
  end if;
  delete from public.pp_attachments a where a.target_type = p_type and a.target_id = p_id;
  perform private.pp_log(v_enrollment, 'draft_deleted', p_type, p_id);
end;
$$;

-- Talabaning boshqa modullardagi yakunlangan ishlari (portfolio uchun tanlash ro'yxati). Faqat o'zi uchun.
create function public.pp_module_items(p_enrollment uuid)
returns table (module_code text, source_id uuid, title text, finished_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_student uuid := (select auth.uid());
begin
  if not private.pp_is_owner(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  return query
    select 'pedagogical_observation'::text, o.id, l.title,
      (select max(r.created_at) from public.po_submissions s join public.po_reviews r on r.submission_id = s.id where s.observation_id = o.id)
    from public.po_observations o join public.po_lessons l on l.id = o.lesson_id
    where o.student_id = v_student and o.status = 'graded'
    union all
    select 'innovative_lessons', l.id, l.title, l.reviewed_at
    from public.il_lessons l where l.author_id = v_student and l.status = 'approved'
    union all
    select 'linguistic_knowledge', a.id, t.title, a.submitted_at
    from public.lg_test_attempts a join public.lg_tests t on t.id = a.test_id
    where a.student_id = v_student and a.status = 'submitted'
    union all
    select 'project_learning', p.id, p.title, p.published_at
    from public.pj_projects p
    where p.deleted_at is null and p.published_at is not null
      and exists (select 1 from public.pj_members m where m.project_id = p.id and m.user_id = v_student and m.status = 'active')
    order by 4 desc nulls last
    limit 300;
end;
$$;

-- Server faylni tekshirib bucket'ga yozgandan keyin chaqiradi (faqat maxfiy kalit bilan). L-2 bilan bir xil ishonch chegarasi:
-- xesh, tur va hajm server hisoblagan qiymat; foydalanuvchi ularni o'zi bera olmaydi.
create function public.pp_register_upload(p_user uuid, p_path text, p_sha256 text, p_mime text, p_size bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb;
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if p_user is null or private.pp_enrollment_of_object(p_path) is null or v_sha !~ '^[0-9a-f]{64}$'
     or not exists (select 1 from public.pp_enrollments e where e.id = private.pp_enrollment_of_object(p_path) and e.student_id = p_user)
     or p_mime is distinct from private.pp_mime_for_ext(split_part(p_path, '.', 2)) or p_size is null or p_size <= 0 then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'practice-files' and o.name = p_path;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if exists (select 1 from public.pp_files f where f.object_path = p_path) then
    raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end if;
  insert into private.pp_uploads (object_path, user_id, sha256, mime_type, size_bytes) values (p_path, p_user, v_sha, p_mime, p_size)
  on conflict (object_path) do nothing;
  if not found then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate'; end if;
end;
$$;

-- Faylni amaliyotga qo'shish (talaba seansi bilan). `p_minors_cleared` — talaba tasvirda/hujjatda voyaga yetmaganlarning
-- shaxsini aniqlovchi ma'lumot yo'qligini tasdiqlaydi; tasdiqlanmagan fayl rahbarga ko'rinmaydi (faqat Adminga).
create function public.pp_add_file(
  p_enrollment uuid,
  p_id uuid,
  p_path text,
  p_name text,
  p_kind text,
  p_minors_cleared boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.pp_settings;
  v_upload private.pp_uploads;
  v_name text := btrim(coalesce(p_name, ''));
  v_ext text;
begin
  perform private.pp_require_writer(p_enrollment);
  select * into v_settings from private.pp_settings;
  if not v_settings.uploads_enabled then raise exception 'uploads disabled' using errcode = 'PL002', hint = 'uploads'; end if;
  if (select count(*) from public.pp_files f where f.enrollment_id = p_enrollment and f.removed_at is null) >= v_settings.max_files_per_enrollment then
    raise exception 'quota' using errcode = 'PL002', hint = 'quota';
  end if;
  if p_kind is null or p_kind not in ('plan', 'material', 'photo', 'video', 'document', 'other') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if p_id is null or p_path is null or private.pp_enrollment_of_object(p_path) is distinct from p_enrollment
     or split_part(split_part(p_path, '/', 2), '.', 1) <> p_id::text then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  select * into v_upload from private.pp_uploads u where u.object_path = p_path and u.user_id = (select auth.uid()) for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_upload.mime_type = 'video/mp4' then
    if not v_settings.video_enabled then raise exception 'video disabled' using errcode = 'PL002', hint = 'video'; end if;
    if v_upload.size_bytes > v_settings.max_video_bytes then raise exception 'invalid' using errcode = '22023', hint = 'file'; end if;
  elsif v_upload.size_bytes > v_settings.max_file_bytes then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if char_length(v_name) not between 1 and 200 or v_name ~ '[/\\[:cntrl:]]' then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;
  v_ext := lower(substring(v_name from '\.([A-Za-z0-9]+)$'));
  if private.pp_mime_for_ext(case when v_ext = 'jpeg' then 'jpg' else v_ext end) is distinct from v_upload.mime_type then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;

  -- Rahbar yoki Admin yopgan fayl (olib tashlangan bo'lsa ham) shu amaliyotga qayta qo'shilmaydi — faqat Admin ochadi.
  if exists (select 1 from public.pp_files f where f.enrollment_id = p_enrollment and f.sha256 = v_upload.sha256 and f.hidden_at is not null) then
    raise exception 'hidden' using errcode = 'PL002', hint = 'hidden';
  end if;
  begin
    insert into public.pp_files (id, enrollment_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256, kind, minors_cleared)
    values (p_id, p_enrollment, (select auth.uid()), p_path, v_name, v_upload.mime_type, v_upload.size_bytes, v_upload.sha256, p_kind,
      coalesce(p_minors_cleared, false));
  exception
    when unique_violation then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end;
  delete from private.pp_uploads u where u.object_path = p_path;
  perform private.pp_log(p_enrollment, 'file_added', 'file', p_id, jsonb_build_object('size', v_upload.size_bytes, 'kind', p_kind));
  perform private.audit('practice.file_added', 'practice_file', p_id::text, jsonb_build_object('enrollment_id', p_enrollment, 'sha256', v_upload.sha256));
  return p_id;
end;
$$;

-- Fayl turini va «voyaga yetmaganlar yo'q» belgisini o'zgartirish (egasi). Yopilgan (rahbar yashirgan) faylni
-- egasi qayta ochmaydi — buni faqat Admin qiladi (`pp_flag_file`).
create function public.pp_update_file(p_file uuid, p_kind text, p_minors_cleared boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.pp_files;
begin
  select * into v_file from public.pp_files f where f.id = p_file and f.removed_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_file.enrollment_id);
  if p_kind is null or p_kind not in ('plan', 'material', 'photo', 'video', 'document', 'other') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  update public.pp_files f set kind = p_kind, minors_cleared = coalesce(p_minors_cleared, f.minors_cleared) where f.id = p_file;
  perform private.pp_log(v_file.enrollment_id, 'file_updated', 'file', p_file, jsonb_build_object('kind', p_kind, 'minors_cleared', p_minors_cleared));
end;
$$;

-- Faylni olib tashlash: yuborilgan yoki tasdiqlangan ishga biriktirilgan fayl olib tashlanmaydi (dalil yo'qolmasin).
-- Obyekt yo'li qaytariladi — server uni Storage'dan o'chiradi.
create function public.pp_remove_file(p_file uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.pp_files;
begin
  select * into v_file from public.pp_files f where f.id = p_file and f.removed_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_file.enrollment_id);
  if exists (
    select 1 from public.pp_attachments a
    where a.file_id = p_file and not private.pp_editable(case a.target_type
      when 'entry' then (select x.status from public.pp_entries x where x.id = a.target_id)
      when 'lesson' then (select x.status from public.pp_lessons x where x.id = a.target_id)
      when 'submission' then (select case when x.status = 'returned' then 'history' else x.status end from public.pp_submissions x where x.id = a.target_id)
    end)
  ) then
    raise exception 'locked' using errcode = 'PL002', hint = 'attached';
  end if;
  if exists (select 1 from public.pp_portfolio_items x where x.source_type = 'file' and x.source_id = p_file and x.deleted_at is null) then
    raise exception 'locked' using errcode = 'PL002', hint = 'portfolio';
  end if;
  delete from public.pp_attachments a where a.file_id = p_file;
  update public.pp_files f set removed_at = now(), removed_by = (select auth.uid()) where f.id = p_file;
  perform private.pp_log(v_file.enrollment_id, 'file_removed', 'file', p_file);
  perform private.audit('practice.file_removed', 'practice_file', p_file::text, jsonb_build_object('enrollment_id', v_file.enrollment_id));
  return v_file.object_path;
end;
$$;

-- Faylni ishga biriktirish / ajratish: ish va fayl talabaning o'ziniki, ish tahrirlanadigan holatda; bir ishga ≤ 20 fayl.
create function private.pp_target_for_attach(p_type text, p_id uuid) returns table (enrollment_id uuid, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select x.enrollment_id, x.status from public.pp_entries x where p_type = 'entry' and x.id = p_id and x.deleted_at is null
  union all
  select x.enrollment_id, x.status from public.pp_lessons x where p_type = 'lesson' and x.id = p_id and x.deleted_at is null
  union all
  select x.enrollment_id, case when x.status = 'returned' then 'history' else x.status end
  from public.pp_submissions x where p_type = 'submission' and x.id = p_id;
$$;

create function public.pp_attach(p_target_type text, p_target_id uuid, p_file uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment uuid;
  v_status text;
begin
  select t.enrollment_id, t.status into v_enrollment, v_status from private.pp_target_for_attach(p_target_type, p_target_id) t;
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_enrollment);
  if not private.pp_editable(v_status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if not exists (select 1 from public.pp_files f where f.id = p_file and f.enrollment_id = v_enrollment and f.removed_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if (select count(*) from public.pp_attachments a where a.target_type = p_target_type and a.target_id = p_target_id) >= 20 then
    raise exception 'limit' using errcode = 'PL002', hint = 'quota';
  end if;
  insert into public.pp_attachments (target_type, target_id, file_id) values (p_target_type, p_target_id, p_file) on conflict do nothing;
end;
$$;

create function public.pp_detach(p_target_type text, p_target_id uuid, p_file uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment uuid;
  v_status text;
begin
  select t.enrollment_id, t.status into v_enrollment, v_status from private.pp_target_for_attach(p_target_type, p_target_id) t;
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_writer(v_enrollment);
  if not private.pp_editable(v_status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  delete from public.pp_attachments a where a.target_type = p_target_type and a.target_id = p_target_id and a.file_id = p_file;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 10. Rahbar va Admin: ko'rib chiqish (tasdiqlash / sabab bilan qaytarish), izoh va tavsiya, fayl yopish,
--     mezonlar to'plami, baho (rahbar tayyorlaydi, Admin tasdiqlaydi). O'z amaliyotini ko'rib chiqish — PL003.
-- ---------------------------------------------------------------------------------------------
create function private.pp_require_reviewer(p_enrollment uuid) returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.pp_enrollments e where e.id = p_enrollment and e.student_id = (select auth.uid())) then
    raise exception 'own work' using errcode = 'PL003';
  end if;
  if not private.pp_can_review(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
end;
$$;

create function public.pp_review(p_type text, p_id uuid, p_revision integer, p_decision text, p_note text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment uuid;
  v_status text;
  v_revision integer;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_decision is null or p_decision not in ('accepted', 'returned') then raise exception 'invalid' using errcode = '22023', hint = 'decision'; end if;
  if p_decision = 'returned' and (v_note is null or char_length(v_note) < 5) then raise exception 'invalid' using errcode = '22023', hint = 'note'; end if;
  if v_note is not null and char_length(v_note) > 2000 then raise exception 'invalid' using errcode = '22023', hint = 'note'; end if;
  if p_type = 'entry' then
    select x.enrollment_id, x.status, x.revision into v_enrollment, v_status, v_revision from public.pp_entries x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'lesson' then
    select x.enrollment_id, x.status, x.revision into v_enrollment, v_status, v_revision from public.pp_lessons x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'submission' then
    select x.enrollment_id, x.status, x.revision into v_enrollment, v_status, v_revision from public.pp_submissions x where x.id = p_id for update;
  elsif p_type = 'portfolio' then
    select x.enrollment_id, x.status, x.revision into v_enrollment, v_status, v_revision from public.pp_portfolio_items x where x.id = p_id and x.deleted_at is null for update;
  elsif p_type = 'report' then
    select x.enrollment_id, x.status, x.revision into v_enrollment, v_status, v_revision from public.pp_reports x where x.id = p_id for update;
  else
    raise exception 'invalid' using errcode = '22023', hint = 'type';
  end if;
  if v_enrollment is null then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_reviewer(v_enrollment);
  if v_status <> 'submitted' then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;

  if p_type = 'entry' then
    update public.pp_entries x set status = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note, revision = x.revision + 1 where x.id = p_id;
  elsif p_type = 'lesson' then
    update public.pp_lessons x set status = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note, revision = x.revision + 1 where x.id = p_id;
  elsif p_type = 'submission' then
    update public.pp_submissions x set status = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note, revision = x.revision + 1 where x.id = p_id;
  elsif p_type = 'portfolio' then
    update public.pp_portfolio_items x set status = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note, revision = x.revision + 1 where x.id = p_id;
  else
    update public.pp_report_versions v set decision = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note
    where v.report_id = p_id and v.decision = 'pending';
    update public.pp_reports r set status = p_decision, revision = r.revision + 1 where r.id = p_id;
  end if;
  if v_note is not null then
    insert into public.pp_comments (enrollment_id, target_type, target_id, author_id, kind, body)
    values (v_enrollment, p_type, p_id, (select auth.uid()), 'comment', v_note);
  end if;
  perform private.pp_log(v_enrollment, case p_decision when 'accepted' then 'accepted' else 'returned' end, p_type, p_id);
  perform private.audit('practice.reviewed', 'practice_' || p_type, p_id::text, jsonb_build_object('decision', p_decision, 'enrollment_id', v_enrollment));
end;
$$;

-- Izoh yoki tavsiya. Talaba ham o'z ishiga izoh (javob) yoza oladi, lekin tavsiya — faqat rahbar va Admin.
-- Takroriy yuborishdan himoya: bir muallif bir daqiqada bir xil matnni ikki marta yoza olmaydi; soatiga ≤ 60 izoh.
create function public.pp_add_comment(p_enrollment uuid, p_target_type text, p_target_id uuid, p_kind text, p_body text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_ok boolean;
begin
  if not private.pp_can_see(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  if coalesce(p_kind, '') not in ('comment', 'recommendation') then raise exception 'invalid' using errcode = '22023', hint = 'kind'; end if;
  if p_kind = 'recommendation' and not private.pp_can_review(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  if char_length(v_body) not between 2 and 2000 then raise exception 'invalid' using errcode = '22023', hint = 'body'; end if;
  if p_target_type is null or p_target_type not in ('entry', 'lesson', 'submission', 'portfolio', 'report', 'assessment', 'general') then
    raise exception 'invalid' using errcode = '22023', hint = 'target';
  end if;
  v_ok := case p_target_type
    when 'general' then p_target_id is null
    when 'entry' then exists (select 1 from public.pp_entries x where x.id = p_target_id and x.enrollment_id = p_enrollment and x.deleted_at is null and x.status <> 'draft')
    when 'lesson' then exists (select 1 from public.pp_lessons x where x.id = p_target_id and x.enrollment_id = p_enrollment and x.deleted_at is null and x.status <> 'draft')
    when 'submission' then exists (select 1 from public.pp_submissions x where x.id = p_target_id and x.enrollment_id = p_enrollment and x.status <> 'draft')
    when 'portfolio' then exists (select 1 from public.pp_portfolio_items x where x.id = p_target_id and x.enrollment_id = p_enrollment and x.deleted_at is null and x.status <> 'draft')
    when 'report' then exists (select 1 from public.pp_reports x where x.id = p_target_id and x.enrollment_id = p_enrollment and x.current_version > 0)
    when 'assessment' then exists (select 1 from public.pp_assessments x where x.id = p_target_id and x.enrollment_id = p_enrollment)
      and private.pp_can_review(p_enrollment)
  end;
  if not coalesce(v_ok, false) then raise exception 'not found' using errcode = 'PL001'; end if;
  if exists (
    select 1 from public.pp_comments c
    where c.author_id = (select auth.uid()) and c.enrollment_id = p_enrollment and c.body = v_body and c.created_at > now() - interval '1 minute'
  ) then
    raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end if;
  if (select count(*) from public.pp_comments c where c.author_id = (select auth.uid()) and c.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate' using errcode = 'PL002', hint = 'rate';
  end if;
  insert into public.pp_comments (enrollment_id, target_type, target_id, author_id, kind, body)
  values (p_enrollment, p_target_type, p_target_id, (select auth.uid()), p_kind, v_body)
  returning id into v_id;
  perform private.pp_log(p_enrollment, 'commented', p_target_type, p_target_id, jsonb_build_object('kind', p_kind));
  return v_id;
end;
$$;

-- Faylni yopish (masalan, bolalar yuzi ko'ringan): rahbar va Admin yopadi; qayta ochish — faqat Admin.
create function public.pp_flag_file(p_file uuid, p_hidden boolean, p_reason text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.pp_files;
begin
  select * into v_file from public.pp_files f where f.id = p_file and f.removed_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  perform private.pp_require_reviewer(v_file.enrollment_id);
  if not private.pp_can_see_file(p_file) then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pp_text_ok(p_reason, 5, 500) then raise exception 'invalid' using errcode = '22023', hint = 'reason'; end if;
  if coalesce(p_hidden, true) then
    if v_file.hidden_at is not null then return; end if;
    update public.pp_files f set hidden_at = now(), hidden_by = (select auth.uid()) where f.id = p_file;
  else
    if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
    update public.pp_files f set hidden_at = null, hidden_by = null where f.id = p_file;
  end if;
  insert into public.pp_comments (enrollment_id, target_type, target_id, author_id, kind, body)
  values (v_file.enrollment_id, 'general', null, (select auth.uid()), 'comment', btrim(p_reason));
  perform private.pp_log(v_file.enrollment_id, case when coalesce(p_hidden, true) then 'file_hidden' else 'file_unhidden' end, 'file', p_file);
  perform private.audit(case when coalesce(p_hidden, true) then 'practice.file_hidden' else 'practice.file_unhidden' end,
    'practice_file', p_file::text, jsonb_build_object('enrollment_id', v_file.enrollment_id));
end;
$$;

-- Mezonlar to'plami: qoralama tahrirlanadi; tasdiqlangan to'plam o'zgarmaydi — yangi versiya qoralama sifatida ochiladi.
create function public.pp_save_rubric(p_id uuid, p_code text, p_title jsonb, p_criteria jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  if coalesce(p_code, '') !~ '^[a-z][a-z0-9-]{1,39}$' then raise exception 'invalid' using errcode = '22023', hint = 'code'; end if;
  if p_title is null or jsonb_typeof(p_title) <> 'object' or not private.pp_text_ok(p_title ->> 'uz', 3, 200) then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if not private.pp_rubric_valid(p_criteria) then raise exception 'invalid' using errcode = '22023', hint = 'criteria'; end if;
  if p_id is null then
    insert into public.pp_rubrics (code, version, title, criteria, source, created_by)
    values (p_code, coalesce((select max(r.version) from public.pp_rubrics r where r.code = p_code), 0) + 1, p_title, p_criteria, 'manual', (select auth.uid()))
    returning id into v_id;
  else
    select r.status into v_status from public.pp_rubrics r where r.id = p_id and r.code = p_code for update;
    if not found then raise exception 'not found' using errcode = 'PL001'; end if;
    if v_status <> 'draft' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
    update public.pp_rubrics r set title = p_title, criteria = p_criteria where r.id = p_id returning r.id into v_id;
  end if;
  perform private.audit('practice.rubric_saved', 'practice_rubric', v_id::text, jsonb_build_object('code', p_code));
  return v_id;
end;
$$;

create function public.pp_approve_rubric(p_id uuid, p_review text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_rubrics;
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_row from public.pp_rubrics r where r.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status <> 'draft' then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  if not private.pp_text_ok(p_review, 40, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'review'; end if;
  if not private.pp_rubric_valid(v_row.criteria) then raise exception 'invalid' using errcode = '22023', hint = 'criteria'; end if;
  update public.pp_rubrics r set status = 'approved', expert_review = btrim(p_review), approved_by = (select auth.uid()), approved_at = now()
  where r.id = p_id;
  perform private.audit('practice.rubric_approved', 'practice_rubric', p_id::text, jsonb_build_object('code', v_row.code, 'version', v_row.version));
end;
$$;

create function public.pp_retire_rubric(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  update public.pp_rubrics r set status = 'retired' where r.id = p_id and r.status = 'approved';
  if not found then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  perform private.audit('practice.rubric_retired', 'practice_rubric', p_id::text, '{}'::jsonb);
end;
$$;

-- Ballar: har bir mezon kodi uchun 1..4 (butun). Foiz — barcha mezonlar baholanganda: Σ vazn × ball / 4.
create function private.pp_assessment_percent(p_criteria jsonb, p_scores jsonb) returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when exists (select 1 from jsonb_array_elements(p_criteria) c where not (p_scores ? (c ->> 'code'))) then null
    else round((select sum((c ->> 'weight')::numeric * (p_scores ->> (c ->> 'code'))::numeric / 4) from jsonb_array_elements(p_criteria) c), 2)
  end;
$$;

create function public.pp_save_assessment(
  p_enrollment uuid,
  p_revision integer,
  p_rubric uuid,
  p_scores jsonb,
  p_notes jsonb,
  p_summary text,
  p_recommendations text
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rubric public.pp_rubrics;
  v_row public.pp_assessments;
  v_codes text[];
begin
  perform private.pp_require_reviewer(p_enrollment);
  select * into v_rubric from public.pp_rubrics r where r.id = p_rubric and r.status = 'approved';
  if not found then raise exception 'invalid' using errcode = '22023', hint = 'rubric'; end if;
  select array_agg(c ->> 'code') into v_codes from jsonb_array_elements(v_rubric.criteria) c;
  if p_scores is null or jsonb_typeof(p_scores) <> 'object' or exists (
    select 1 from jsonb_each(p_scores) kv
    where not (kv.key = any (v_codes)) or jsonb_typeof(kv.value) <> 'number' or kv.value::text !~ '^[1-4]$'
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'scores';
  end if;
  if p_notes is null or jsonb_typeof(p_notes) <> 'object' or exists (
    select 1 from jsonb_each(p_notes) kv
    where not (kv.key = any (v_codes)) or jsonb_typeof(kv.value) <> 'string' or char_length(kv.value #>> '{}') > 1000
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'notes';
  end if;
  if not private.pp_text_max(p_summary, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'summary'; end if;
  if not private.pp_text_max(p_recommendations, 4000) then raise exception 'invalid' using errcode = '22023', hint = 'recommendations'; end if;

  select * into v_row from public.pp_assessments a where a.enrollment_id = p_enrollment for update;
  if not found then
    if p_revision is not null then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
    begin
      insert into public.pp_assessments (enrollment_id, rubric_id, scores, notes, percent, summary, recommendations, assessed_by)
      values (p_enrollment, p_rubric, p_scores, p_notes, private.pp_assessment_percent(v_rubric.criteria, p_scores),
        btrim(coalesce(p_summary, '')), btrim(coalesce(p_recommendations, '')), (select auth.uid()))
      returning * into v_row;
    exception
      when unique_violation then raise exception 'stale' using errcode = 'PL002', hint = 'revision';
    end;
    perform private.pp_log(p_enrollment, 'assessment_started', 'assessment', v_row.id);
    return v_row.revision;
  end if;
  if v_row.status not in ('draft', 'returned') then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pp_assessments a set rubric_id = p_rubric, scores = p_scores, notes = p_notes,
    percent = private.pp_assessment_percent(v_rubric.criteria, p_scores), summary = btrim(coalesce(p_summary, '')),
    recommendations = btrim(coalesce(p_recommendations, '')), assessed_by = (select auth.uid()), status = 'draft', revision = a.revision + 1
  where a.id = v_row.id returning * into v_row;
  return v_row.revision;
end;
$$;

create function public.pp_submit_assessment(p_enrollment uuid, p_revision integer) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_assessments;
begin
  perform private.pp_require_reviewer(p_enrollment);
  select * into v_row from public.pp_assessments a where a.enrollment_id = p_enrollment for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status not in ('draft', 'returned') then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  if v_row.percent is null or char_length(v_row.summary) < 20 then raise exception 'invalid' using errcode = '22023', hint = 'incomplete'; end if;
  update public.pp_assessments a set status = 'submitted', submitted_at = now(), return_note = null, revision = a.revision + 1
  where a.id = v_row.id returning * into v_row;
  perform private.pp_log(p_enrollment, 'assessment_submitted', 'assessment', v_row.id);
  perform private.audit('practice.assessment_submitted', 'practice_assessment', v_row.id::text, jsonb_build_object('percent', v_row.percent));
  return v_row.revision;
end;
$$;

-- Rasmiy natija: faqat Admin (inson) tasdiqlaydi. Yakuniy hisobot qabul qilingan bo'lishi shart. Tasdiqlangach baho
-- o'zgarmaydi, amaliyot yakunlanadi. AI fikri bu yerda ishtirok etmaydi.
create function public.pp_confirm_assessment(p_enrollment uuid, p_revision integer, p_decision text, p_note text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pp_assessments;
begin
  perform private.pp_require_reviewer(p_enrollment);
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_decision is null or p_decision not in ('confirm', 'return') then raise exception 'invalid' using errcode = '22023', hint = 'decision'; end if;
  select * into v_row from public.pp_assessments a where a.enrollment_id = p_enrollment for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status <> 'submitted' then raise exception 'transition' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  -- Vazifalar ajratilgan: bahoni qo'ygan kishi uni o'zi tasdiqlamaydi (qaytara oladi).
  if p_decision = 'confirm' and v_row.assessed_by = (select auth.uid()) then raise exception 'own' using errcode = 'PL003'; end if;
  if p_decision = 'return' then
    if not private.pp_text_ok(p_note, 5, 2000) then raise exception 'invalid' using errcode = '22023', hint = 'note'; end if;
    update public.pp_assessments a set status = 'returned', return_note = btrim(p_note), revision = a.revision + 1 where a.id = v_row.id;
    perform private.pp_log(p_enrollment, 'assessment_returned', 'assessment', v_row.id);
    perform private.audit('practice.assessment_returned', 'practice_assessment', v_row.id::text, '{}'::jsonb);
    return;
  end if;
  if not exists (select 1 from public.pp_reports r where r.enrollment_id = p_enrollment and r.status = 'accepted') then
    raise exception 'incomplete' using errcode = 'PL002', hint = 'report';
  end if;
  update public.pp_assessments a set status = 'confirmed', confirmed_by = (select auth.uid()), confirmed_at = now(), revision = a.revision + 1
  where a.id = v_row.id;
  update public.pp_enrollments e set status = 'completed', revision = e.revision + 1 where e.id = p_enrollment;
  perform private.pp_log(p_enrollment, 'assessment_confirmed', 'assessment', v_row.id, jsonb_build_object('percent', v_row.percent));
  perform private.audit('practice.assessment_confirmed', 'practice_assessment', v_row.id::text,
    jsonb_build_object('enrollment_id', p_enrollment, 'percent', v_row.percent));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 11. O'qish: rivojlanish, ko'rib chiqish navbati, statistika va eksport (eksport audit qilinadi), shaxsiy ma'lumotlar.
-- ---------------------------------------------------------------------------------------------
-- Rivojlanish: talaba — qoralamalari bilan; rahbar/Admin — faqat yuborilganlar.
create function public.pp_progress(p_enrollment uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner boolean;
  v_period public.pp_periods;
  v_result jsonb;
begin
  if not private.pp_can_see(p_enrollment) then raise exception 'not found' using errcode = 'PL001'; end if;
  v_owner := private.pp_is_owner(p_enrollment);
  select p.* into v_period from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id where e.id = p_enrollment;
  select jsonb_build_object(
    'requirements', v_period.requirements,
    'entries', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_entries x where x.enrollment_id = p_enrollment and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'observed', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_lessons x where x.enrollment_id = p_enrollment and x.kind = 'observed' and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'taught', (select jsonb_object_agg(s.status, s.n) from (
      select x.status, count(*) n from public.pp_lessons x where x.enrollment_id = p_enrollment and x.kind = 'taught' and x.deleted_at is null and (v_owner or x.status <> 'draft') group by x.status) s),
    'tasks_required', (select count(*) from public.pp_tasks t where t.period_id = v_period.id and t.required),
    'tasks_accepted', (select count(distinct s.task_id) from public.pp_submissions s join public.pp_tasks t on t.id = s.task_id
      where s.enrollment_id = p_enrollment and s.status = 'accepted' and t.required),
    'tasks_overdue', (select count(*) from public.pp_tasks t where t.period_id = v_period.id and t.required and t.status = 'active'
      and t.due_on < current_date and not exists (
        select 1 from public.pp_submissions s where s.task_id = t.id and s.enrollment_id = p_enrollment and s.status in ('submitted', 'accepted'))),
    'tasks_late', (select count(distinct s.task_id) from public.pp_submissions s join public.pp_tasks t on t.id = s.task_id
      where s.enrollment_id = p_enrollment and s.attempt = 1 and s.submitted_at is not null and t.due_on is not null
        and s.submitted_at::date > t.due_on),
    'portfolio', (select count(*) from public.pp_portfolio_items x where x.enrollment_id = p_enrollment and x.deleted_at is null and (v_owner or x.status <> 'draft')),
    'files', (select count(*) from public.pp_files f where f.enrollment_id = p_enrollment and f.removed_at is null),
    'report', (select r.status from public.pp_reports r where r.enrollment_id = p_enrollment and (v_owner or r.current_version > 0)),
    'assessment', (select jsonb_build_object('status', a.status, 'percent', a.percent) from public.pp_assessments a
      where a.enrollment_id = p_enrollment and (not v_owner or a.status = 'confirmed'))
  ) into v_result;
  return v_result;
end;
$$;

-- Ko'rib chiqish navbati: chaqiruvchiga ko'rinadigan, yuborilgan (kutayotgan) ishlar, eskisi birinchi.
create function public.pp_review_queue(p_period uuid default null)
returns table (target_type text, target_id uuid, enrollment_id uuid, student_name text, group_name text, title text, submitted_at timestamptz, revision integer)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select e.id, e.period_id, btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')) as student_name, s.group_name
    from public.pp_enrollments e join public.profiles s on s.id = e.student_id
    where (p_period is null or e.period_id = p_period) and e.student_id <> (select auth.uid()) and private.pp_can_review(e.id)
  )
  select * from (
    select 'entry'::text, x.id, m.id, m.student_name, m.group_name, to_char(x.entry_date, 'YYYY-MM-DD'), x.submitted_at, x.revision
    from public.pp_entries x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'lesson', x.id, m.id, m.student_name, m.group_name, x.topic, x.submitted_at, x.revision
    from public.pp_lessons x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'submission', x.id, m.id, m.student_name, m.group_name, t.title, x.submitted_at, x.revision
    from public.pp_submissions x join mine m on m.id = x.enrollment_id join public.pp_tasks t on t.id = x.task_id where x.status = 'submitted'
    union all
    select 'portfolio', x.id, m.id, m.student_name, m.group_name, x.title, x.submitted_at, x.revision
    from public.pp_portfolio_items x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and x.deleted_at is null
    union all
    select 'report', x.id, m.id, m.student_name, m.group_name, null, x.updated_at, x.revision
    from public.pp_reports x join mine m on m.id = x.enrollment_id where x.status = 'submitted'
    union all
    select 'assessment', x.id, m.id, m.student_name, m.group_name, null, x.submitted_at, x.revision
    from public.pp_assessments x join mine m on m.id = x.enrollment_id where x.status = 'submitted' and private.pp_can_manage()
  ) q
  order by 7 asc nulls last
  limit 500;
$$;

-- Statistika (talaba bo'yicha qator; guruh yig'indisi interfeysda). Admin — davrdagi hamma; rahbar — faqat o'z talabalari.
-- Login (username) faqat Adminga. `p_export` — CSV eksport uchun chaqirilganda audit yoziladi.
create function public.pp_stats(p_period uuid, p_export boolean default false)
returns table (
  enrollment_id uuid, student_id uuid, username text, student_name text, group_name text, course_year smallint, study_form text,
  place text, supervisor_name text, status text, entries_accepted bigint, entries_submitted bigint, observed_accepted bigint,
  taught_accepted bigint, tasks_required bigint, tasks_accepted bigint, tasks_overdue bigint, portfolio_accepted bigint,
  report_status text, assessment_status text, assessment_percent numeric
)
language plpgsql
-- `volatile`: eksportda audit yoziladi; `stable` funksiyani PostgREST faqat o'qish tranzaksiyasida chaqiradi (25006).
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.pp_periods p where p.id = p_period) or not private.pp_can_see_period(p_period) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if coalesce(p_export, false) then
    perform private.audit('practice.exported', 'practice_period', p_period::text, '{}'::jsonb);
  end if;
  return query
    select e.id, e.student_id, case when private.pp_can_manage() then s.username::text end, btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')), s.group_name,
      s.course_year::smallint, e.study_form, coalesce(pl.name, nullif(e.place_other, '')),
      nullif(btrim(coalesce(sv.last_name, '') || ' ' || coalesce(sv.first_name, '')), ''), e.status,
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select count(*) from public.pp_entries x where x.enrollment_id = e.id and x.deleted_at is null and x.status <> 'draft'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'observed' and x.status = 'accepted'),
      (select count(*) from public.pp_lessons x where x.enrollment_id = e.id and x.deleted_at is null and x.kind = 'taught' and x.status = 'accepted'),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required),
      (select count(distinct x.task_id) from public.pp_submissions x join public.pp_tasks t on t.id = x.task_id
        where x.enrollment_id = e.id and x.status = 'accepted' and t.required),
      (select count(*) from public.pp_tasks t where t.period_id = e.period_id and t.required and t.status = 'active' and t.due_on < current_date
        and not exists (select 1 from public.pp_submissions x where x.task_id = t.id and x.enrollment_id = e.id and x.status in ('submitted', 'accepted'))),
      (select count(*) from public.pp_portfolio_items x where x.enrollment_id = e.id and x.deleted_at is null and x.status = 'accepted'),
      (select r.status from public.pp_reports r where r.enrollment_id = e.id and r.current_version > 0),
      a.status, a.percent
    from public.pp_enrollments e
    join public.profiles s on s.id = e.student_id
    left join public.pp_places pl on pl.id = e.place_id
    left join public.profiles sv on sv.id = e.supervisor_id
    left join public.pp_assessments a on a.enrollment_id = e.id
    where e.period_id = p_period and e.student_id <> (select auth.uid()) and private.pp_can_review(e.id)
    order by s.group_name nulls last, 4;
end;
$$;

-- Talabaning o'z ma'lumotlari (hamma amaliyotlari) — yuklab olish uchun. Baho faqat tasdiqlangan bo'lsa. Audit yoziladi.
create function public.pp_my_export() returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if not private.is_active() or not private.mfa_satisfied() then raise exception 'not found' using errcode = 'PL001'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'period', jsonb_build_object('title', p.title, 'academic_year', p.academic_year, 'starts_on', p.starts_on, 'ends_on', p.ends_on),
    'enrollment', jsonb_build_object('place', coalesce(pl.name, e.place_other), 'class_label', e.class_label, 'mentor_name', e.mentor_name,
      'mentor_position', e.mentor_position, 'study_form', e.study_form, 'status', e.status),
    'entries', (select coalesce(jsonb_agg(to_jsonb(x) - 'enrollment_id' - 'decided_by' order by x.entry_date), '[]') from public.pp_entries x
      where x.enrollment_id = e.id and x.deleted_at is null),
    'lessons', (select coalesce(jsonb_agg(to_jsonb(x) - 'enrollment_id' - 'decided_by' order by x.lesson_date), '[]') from public.pp_lessons x
      where x.enrollment_id = e.id and x.deleted_at is null),
    'submissions', (select coalesce(jsonb_agg((to_jsonb(x) - 'enrollment_id' - 'decided_by') || jsonb_build_object('task', t.title) order by t.title, x.attempt), '[]')
      from public.pp_submissions x join public.pp_tasks t on t.id = x.task_id where x.enrollment_id = e.id),
    'portfolio', (select coalesce(jsonb_agg(to_jsonb(x) - 'enrollment_id' - 'decided_by' order by x.position), '[]') from public.pp_portfolio_items x
      where x.enrollment_id = e.id and x.deleted_at is null),
    'report_versions', (select coalesce(jsonb_agg(jsonb_build_object('version', v.version_no, 'sections', v.sections, 'submitted_at', v.submitted_at,
      'decision', v.decision, 'decision_note', v.decision_note) order by v.version_no), '[]')
      from public.pp_report_versions v join public.pp_reports r on r.id = v.report_id where r.enrollment_id = e.id),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('target_type', c.target_type, 'target_id', c.target_id, 'kind', c.kind, 'body', c.body,
      'created_at', c.created_at, 'mine', c.author_id = v_uid) order by c.created_at), '[]') from public.pp_comments c where c.enrollment_id = e.id
      and (c.target_type <> 'assessment' or exists (select 1 from public.pp_assessments a where a.enrollment_id = e.id and a.status = 'confirmed'))),
    'files', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.file_name, 'mime_type', f.mime_type, 'size', f.size_bytes,
      'sha256', f.sha256, 'kind', f.kind, 'created_at', f.created_at) order by f.created_at), '[]') from public.pp_files f
      where f.enrollment_id = e.id and f.removed_at is null),
    'assessment', (select jsonb_build_object('percent', a.percent, 'scores', a.scores, 'notes', a.notes, 'summary', a.summary,
      'recommendations', a.recommendations, 'confirmed_at', a.confirmed_at) from public.pp_assessments a
      where a.enrollment_id = e.id and a.status = 'confirmed')
  ) order by p.starts_on), '[]'::jsonb)
  into v_result
  from public.pp_enrollments e join public.pp_periods p on p.id = e.period_id left join public.pp_places pl on pl.id = e.place_id
  -- Tayyorlanayotgan (qoralama) davr talabaga ko'rinmaydi — RLS bilan bir xil.
  where e.student_id = v_uid and p.status <> 'draft';
  perform private.audit('practice.self_exported', 'profile', v_uid::text, '{}'::jsonb);
  return jsonb_build_object('exported_at', now(), 'practice', v_result);
end;
$$;

-- AI tavsiyasi (A-3 tayyorgarlik): faqat server (maxfiy kalit) yozadi, faqat yordamchi fikr — rasmiy baho emas.
-- AI xizmati ulanmagan bo'lsa, bu funksiya chaqirilmaydi; modul AI'siz to'liq ishlaydi.
create function public.pp_record_ai_feedback(
  p_user uuid,
  p_enrollment uuid,
  p_target_type text,
  p_target_id uuid,
  p_provider text,
  p_model text,
  p_prompt_code text,
  p_prompt_version text,
  p_body jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_user is null or not exists (select 1 from public.pp_enrollments e where e.id = p_enrollment) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_target_type is null or p_target_type not in ('entry', 'lesson', 'submission', 'portfolio', 'report') or p_target_id is null
     or not exists (select 1 from private.pp_work_of(p_target_type, p_target_id) w where w.enrollment_id = p_enrollment) then
    raise exception 'invalid' using errcode = '22023', hint = 'target';
  end if;
  if not exists (select 1 from public.pp_enrollments e where e.id = p_enrollment and (e.student_id = p_user or e.supervisor_id = p_user))
     and not exists (select 1 from public.user_roles r where r.user_id = p_user and r.role_code = 'admin' and r.revoked_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not private.pp_text_ok(p_provider, 2, 40) or not private.pp_text_ok(p_model, 2, 80)
     or not private.pp_text_ok(p_prompt_code, 2, 60) or not private.pp_text_ok(p_prompt_version, 1, 20) then
    raise exception 'invalid' using errcode = '22023', hint = 'meta';
  end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object' or octet_length(p_body::text) > 32768 then
    raise exception 'invalid' using errcode = '22023', hint = 'body';
  end if;
  insert into public.pp_ai_feedback (enrollment_id, target_type, target_id, requested_by, provider, model, prompt_code, prompt_version, body)
  values (p_enrollment, p_target_type, p_target_id, p_user, p_provider, p_model, p_prompt_code, p_prompt_version, p_body)
  returning id into v_id;
  return v_id;
end;
$$;

-- Biriktirish kartochkasi: davr, joy, mentor, talaba va rahbar ismi (ism-familiya — profilga to'g'ridan-to'g'ri RLS
-- ruxsati bo'lmasa ham, faqat shu biriktirishni ko'ra oladiganlarga). Login va telefon qaytarilmaydi.
create function public.pp_enrollment_card(p_enrollment uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.pp_can_see(p_enrollment)
     or not private.pp_can_see_period((select e.period_id from public.pp_enrollments e where e.id = p_enrollment)) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select jsonb_build_object(
    'id', e.id, 'status', e.status, 'revision', e.revision, 'student_id', e.student_id, 'supervisor_id', e.supervisor_id,
    'student_name', btrim(coalesce(s.last_name, '') || ' ' || coalesce(s.first_name, '')), 'group_name', s.group_name, 'course_year', s.course_year,
    'supervisor_name', nullif(btrim(coalesce(sv.last_name, '') || ' ' || coalesce(sv.first_name, '')), ''),
    'place_id', e.place_id, 'place', pl.name, 'place_address', nullif(btrim(concat_ws(', ', nullif(pl.region, ''), nullif(pl.district, ''), nullif(pl.address, ''))), ''),
    'place_other', e.place_other, 'class_label', e.class_label, 'mentor_name', e.mentor_name, 'mentor_position', e.mentor_position,
    'study_form', e.study_form, 'institution', i.name,
    'period', jsonb_build_object('id', p.id, 'title', p.title, 'academic_year', p.academic_year, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
      'status', p.status, 'requirements', p.requirements),
    'viewer', case when e.student_id = (select auth.uid()) then 'student' when private.pp_can_manage() then 'admin' else 'supervisor' end
  ) into v_result
  from public.pp_enrollments e
  join public.pp_periods p on p.id = e.period_id
  join public.profiles s on s.id = e.student_id
  left join public.profiles sv on sv.id = e.supervisor_id
  left join public.pp_places pl on pl.id = e.place_id
  left join public.institutions i on i.id = s.institution_id
  where e.id = p_enrollment;
  return v_result;
end;
$$;

-- Rahbar nomzodlari (Admin uchun): `practice_portfolio` bo'yicha faol biriktirishi bor faol Expert'lar.
create function public.pp_experts() returns table (id uuid, name text, institution_id uuid, group_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.pp_can_manage() then raise exception 'not found' using errcode = 'PL001'; end if;
  return query
    select p.id, btrim(coalesce(p.last_name, '') || ' ' || coalesce(p.first_name, '')), a.institution_id, a.group_name
    from public.expert_assignments a
    join public.profiles p on p.id = a.expert_id
    where a.module_code = 'practice_portfolio' and a.revoked_at is null and p.status = 'active'
      and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role_code = 'expert' and r.revoked_at is null and r.scope_type is null)
    order by 2, 3
    limit 500;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 12. Huquqlar: hamma funksiyalar avval hammadan olinadi; foydalanuvchi funksiyalari — `authenticated`,
--     server funksiyalari — faqat `service_role`.
-- ---------------------------------------------------------------------------------------------
revoke all on function
  private.pp_text_ok(text, integer, integer), private.pp_text_max(text, integer), private.pp_mime_for_ext(text), private.pp_can_manage(),
  private.pp_expert_covers(uuid, uuid), private.pp_is_owner(uuid), private.pp_is_supervisor(uuid), private.pp_can_review(uuid),
  private.pp_can_see(uuid), private.pp_student_can_write(uuid), private.pp_can_see_period(uuid), private.pp_can_see_file(uuid),
  private.pp_editable(text), private.pp_log(uuid, text, text, uuid, jsonb), private.pp_rubric_valid(jsonb), private.pp_report_enrollment(uuid),
  private.pp_work_of(text, uuid), private.pp_work_visible(text, uuid), private.pp_assessment_confirmed(uuid),
  private.pp_event_visible(uuid, text, text, uuid), private.pp_is_practice_expert(),
  private.pp_report_versions_guard(), private.pp_rubrics_guard(), private.pp_assessments_guard(), private.pp_files_guard(),
  private.pp_enrollment_of_object(text), private.pp_can_read_object(text), private.pp_object_deletable(text),
  private.pp_requirements_ok(jsonb), private.pp_student_fits(uuid, uuid),
  private.pp_check_enrollment_fields(uuid, text, text, text, text, text), private.pp_require_writer(uuid),
  private.pp_report_sections_ok(jsonb), private.pp_module_item_title(text, uuid, uuid), private.pp_source_ok(uuid, text, uuid),
  private.pp_target_for_attach(text, uuid), private.pp_require_reviewer(uuid), private.pp_assessment_percent(jsonb, jsonb)
from public;

-- RLS va Storage siyosatlari foydalanuvchi nomidan chaqiradigan yordamchilar.
grant execute on function
  private.pp_is_owner(uuid), private.pp_is_supervisor(uuid), private.pp_can_review(uuid), private.pp_can_see(uuid),
  private.pp_can_manage(), private.pp_can_see_period(uuid), private.pp_can_see_file(uuid), private.pp_can_read_object(text),
  private.pp_object_deletable(text), private.pp_report_enrollment(uuid), private.pp_work_visible(text, uuid),
  private.pp_assessment_confirmed(uuid), private.pp_event_visible(uuid, text, text, uuid), private.pp_is_practice_expert()
to authenticated;

revoke all on function
  public.pp_save_place(uuid, text, text, text, text, boolean),
  public.pp_save_period(uuid, integer, text, text, date, date, smallint[], uuid, jsonb),
  public.pp_set_period_status(uuid, text),
  public.pp_enroll_student(uuid, text, uuid, text, text, text, text, text, uuid),
  public.pp_enroll_group(uuid, uuid, smallint, text, text, uuid, uuid),
  public.pp_update_enrollment(uuid, integer, uuid, text, text, text, text, text, uuid, text),
  public.pp_save_task(uuid, uuid, text, text, text, date, boolean, text),
  public.pp_settings(),
  public.pp_set_settings(boolean, boolean, bigint, bigint, integer),
  public.pp_can_upload(uuid, boolean, bigint),
  public.pp_save_entry(uuid, uuid, integer, date, text, text, text, text, text),
  public.pp_save_lesson(uuid, uuid, integer, text, date, text, text, text, text, text, text, text, uuid),
  public.pp_save_submission(uuid, integer, text),
  public.pp_save_report(uuid, integer, jsonb),
  public.pp_save_portfolio_item(uuid, uuid, integer, text, uuid, text, text, text),
  public.pp_move_portfolio_item(uuid, integer),
  public.pp_submit(text, uuid, integer),
  public.pp_delete_draft(text, uuid),
  public.pp_module_items(uuid),
  public.pp_register_upload(uuid, text, text, text, bigint),
  public.pp_add_file(uuid, uuid, text, text, text, boolean),
  public.pp_update_file(uuid, text, boolean),
  public.pp_remove_file(uuid),
  public.pp_attach(text, uuid, uuid),
  public.pp_detach(text, uuid, uuid),
  public.pp_review(text, uuid, integer, text, text),
  public.pp_add_comment(uuid, text, uuid, text, text),
  public.pp_flag_file(uuid, boolean, text),
  public.pp_save_rubric(uuid, text, jsonb, jsonb),
  public.pp_approve_rubric(uuid, text),
  public.pp_retire_rubric(uuid),
  public.pp_save_assessment(uuid, integer, uuid, jsonb, jsonb, text, text),
  public.pp_submit_assessment(uuid, integer),
  public.pp_confirm_assessment(uuid, integer, text, text),
  public.pp_progress(uuid),
  public.pp_review_queue(uuid),
  public.pp_stats(uuid, boolean),
  public.pp_my_export(),
  public.pp_enrollment_card(uuid),
  public.pp_experts(),
  public.pp_record_ai_feedback(uuid, uuid, text, uuid, text, text, text, text, jsonb)
from public, anon;

grant execute on function
  public.pp_save_place(uuid, text, text, text, text, boolean),
  public.pp_save_period(uuid, integer, text, text, date, date, smallint[], uuid, jsonb),
  public.pp_set_period_status(uuid, text),
  public.pp_enroll_student(uuid, text, uuid, text, text, text, text, text, uuid),
  public.pp_enroll_group(uuid, uuid, smallint, text, text, uuid, uuid),
  public.pp_update_enrollment(uuid, integer, uuid, text, text, text, text, text, uuid, text),
  public.pp_save_task(uuid, uuid, text, text, text, date, boolean, text),
  public.pp_settings(),
  public.pp_set_settings(boolean, boolean, bigint, bigint, integer),
  public.pp_can_upload(uuid, boolean, bigint),
  public.pp_save_entry(uuid, uuid, integer, date, text, text, text, text, text),
  public.pp_save_lesson(uuid, uuid, integer, text, date, text, text, text, text, text, text, text, uuid),
  public.pp_save_submission(uuid, integer, text),
  public.pp_save_report(uuid, integer, jsonb),
  public.pp_save_portfolio_item(uuid, uuid, integer, text, uuid, text, text, text),
  public.pp_move_portfolio_item(uuid, integer),
  public.pp_submit(text, uuid, integer),
  public.pp_delete_draft(text, uuid),
  public.pp_module_items(uuid),
  public.pp_add_file(uuid, uuid, text, text, text, boolean),
  public.pp_update_file(uuid, text, boolean),
  public.pp_remove_file(uuid),
  public.pp_attach(text, uuid, uuid),
  public.pp_detach(text, uuid, uuid),
  public.pp_review(text, uuid, integer, text, text),
  public.pp_add_comment(uuid, text, uuid, text, text),
  public.pp_flag_file(uuid, boolean, text),
  public.pp_save_rubric(uuid, text, jsonb, jsonb),
  public.pp_approve_rubric(uuid, text),
  public.pp_retire_rubric(uuid),
  public.pp_save_assessment(uuid, integer, uuid, jsonb, jsonb, text, text),
  public.pp_submit_assessment(uuid, integer),
  public.pp_confirm_assessment(uuid, integer, text, text),
  public.pp_progress(uuid),
  public.pp_review_queue(uuid),
  public.pp_stats(uuid, boolean),
  public.pp_my_export(),
  public.pp_enrollment_card(uuid),
  public.pp_experts()
to authenticated;

grant execute on function
  public.pp_register_upload(uuid, text, text, text, bigint),
  public.pp_record_ai_feedback(uuid, uuid, text, uuid, text, text, text, text, jsonb),
  public.pp_can_upload(uuid, boolean, bigint)
to service_role;

-- ---------------------------------------------------------------------------------------------
-- 13. Boshlang'ich ma'lumot: sozlama qatori va mezonlar to'plami qoralamasi (AI tayyorlagan, Admin/ekspert tasdiqlashi
--     shart — tasdiqlanmaguncha baholashda ishlatilmaydi, D-63).
-- ---------------------------------------------------------------------------------------------
insert into private.pp_settings (id) values (true) on conflict (id) do nothing;

insert into public.pp_rubrics (code, version, title, criteria, status, source)
values (
  'practice-core', 1,
  jsonb_build_object('uz', 'Pedagogik amaliyot: yakuniy baholash mezonlari', 'ru', 'Педагогическая практика: критерии итоговой оценки',
    'en', 'Teaching practice: final assessment criteria'),
  jsonb_build_array(
    jsonb_build_object('code', 'practical_skills', 'weight', 15,
      'title', jsonb_build_object('uz', 'Amaliy ko''nikmalar', 'ru', 'Практические навыки', 'en', 'Practical skills'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Asosiy pedagogik amallarni faqat yordam bilan bajaradi.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Oddiy vaziyatlarda mustaqil, murakkablarida yordam kerak.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Ko''pchilik vaziyatlarda mustaqil va to''g''ri ishlaydi.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Har xil vaziyatda ishonchli, o''z yechimlarini asoslaydi.'))
      )),
    jsonb_build_object('code', 'lesson_planning', 'weight', 15,
      'title', jsonb_build_object('uz', 'Darsni rejalashtirish', 'ru', 'Планирование урока', 'en', 'Lesson planning'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Reja to''liq emas, maqsad va bosqichlar bog''lanmagan.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Reja bor, lekin maqsad va baholash qisman mos.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Maqsad, bosqichlar va baholash o''zaro mos.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Reja puxta, o''quvchilar ehtiyojiga moslashtirilgan.'))
      )),
    jsonb_build_object('code', 'classroom_management', 'weight', 12,
      'title', jsonb_build_object('uz', 'Sinfni boshqarish', 'ru', 'Управление классом', 'en', 'Classroom management'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Tartib va vaqtni boshqarishda jiddiy qiyinchilik bor.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Tartib saqlanadi, lekin vaqt va faollik notekis.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Sinf tartibli, vaqt samarali taqsimlanadi.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Ijobiy muhit yaratadi, muammoni oldindan ko''radi.'))
      )),
    jsonb_build_object('code', 'pedagogical_methods', 'weight', 15,
      'title', jsonb_build_object('uz', 'Pedagogik metodika', 'ru', 'Педагогическая методика', 'en', 'Teaching methods'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Bir xil usul, mavzuga mos kelmaydi.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Bir nechta usul, tanlov har doim ham asoslanmagan.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Usullar mavzu va maqsadga mos tanlangan.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Interfaol usullarni ijodiy va asosli qo''llaydi.'))
      )),
    jsonb_build_object('code', 'working_with_students', 'weight', 12,
      'title', jsonb_build_object('uz', 'O''quvchilar bilan ishlash', 'ru', 'Работа с учащимися', 'en', 'Working with pupils'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'O''quvchilar bilan muloqot kam, javoblarga e''tibor yo''q.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Muloqot bor, farqlangan yondashuv kam.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Har xil o''quvchilarni jalb qiladi, fikr-mulohaza beradi.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Har bir o''quvchi ehtiyojini hisobga oladi, qo''llab-quvvatlaydi.'))
      )),
    jsonb_build_object('code', 'reflection', 'weight', 10,
      'title', jsonb_build_object('uz', 'Refleksiya', 'ru', 'Рефлексия', 'en', 'Reflection'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Faqat nima qilinganini sanaydi, tahlil yo''q.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Yutuq va kamchiliklarni umumiy tarzda ko''rsatadi.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Sabablarni tahlil qiladi, aniq xulosa chiqaradi.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Tahlil asosida o''z rivojlanish rejasini tuzadi.'))
      )),
    jsonb_build_object('code', 'documentation', 'weight', 8,
      'title', jsonb_build_object('uz', 'Hujjatlar', 'ru', 'Документация', 'en', 'Documentation'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Hujjatlar to''liq emas yoki tartibsiz.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Asosiy hujjatlar bor, ayrimlari to''liq emas.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Hujjatlar to''liq va tartibli.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Hujjatlar namunali, dalillar bilan boyitilgan.'))
      )),
    jsonb_build_object('code', 'timeliness', 'weight', 5,
      'title', jsonb_build_object('uz', 'Topshiriqlarni o''z vaqtida bajarish', 'ru', 'Своевременность выполнения заданий', 'en', 'Timely completion of tasks'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Ko''p topshiriq kechikkan yoki bajarilmagan.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Ayrim topshiriqlar kechikkan.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Deyarli hammasi muddatida bajarilgan.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Hammasi muddatida va sifatli bajarilgan.'))
      )),
    jsonb_build_object('code', 'supervisor_final', 'weight', 8,
      'title', jsonb_build_object('uz', 'Rahbarning yakuniy bahosi', 'ru', 'Итоговая оценка руководителя', 'en', 'Supervisor''s overall judgement'),
      'levels', jsonb_build_array(
        jsonb_build_object('level', 1, 'descriptor', jsonb_build_object('uz', 'Amaliyot maqsadlariga erishilmagan.')),
        jsonb_build_object('level', 2, 'descriptor', jsonb_build_object('uz', 'Maqsadlarga qisman erishilgan.')),
        jsonb_build_object('level', 3, 'descriptor', jsonb_build_object('uz', 'Maqsadlarga erishilgan.')),
        jsonb_build_object('level', 4, 'descriptor', jsonb_build_object('uz', 'Maqsadlardan yuqori natija ko''rsatilgan.'))
      ))
  ),
  'draft', 'ai_draft'
)
on conflict (code, version) do nothing;

notify pgrst, 'reload schema';
