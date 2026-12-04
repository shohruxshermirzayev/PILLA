-- P moduli — Pedagogik kuzatuv (docs/modules/pedagogical-observation/; egasining topshirig'i 2026-12-02, D-68).
--
-- Talaba namunaviy dars videosini ko'radi, video vaqtiga bog'langan qaydlar yozadi, diagnostik kuzatuv xaritasini
-- to'ldiradi va topshiradi; Admin yoki biriktirilgan Expert rubrika bo'yicha baholaydi va fikr bildiradi.
--
-- Tuzilish:
--   po_maps, po_rubrics       — diagnostik xarita va baholash rubrikasi, VERSIYALI. Qoralama → Admin tasdiqlaydi.
--                               Tasdiqlangan versiya o'zgarmaydi (yangisi yangi versiya). Pedagogik mazmun mutaxassis
--                               tasdig'isiz yakuniy emas (D-63 tamoyili): dars faqat tasdiqlangan versiyalar bilan e'lon qilinadi.
--   po_lessons                — dars (namunaviy video) va kuzatuv topshirig'i. Qoralama → e'lon (Admin) → arxiv.
--                               E'lon uchun: video, tasdiqlangan xarita va rubrika, voyaga yetmaganlar ko'ringan video
--                               uchun rozilik Admin tomonidan tasdiqlangani (D-66, B-05).
--   po_observations           — talabaning shu dars bo'yicha ishi (javoblar, oxirgi ko'rilgan vaqt, holat).
--   po_notes                  — video vaqtiga bog'langan qaydlar (ixtiyoriy ravishda xarita bo'limiga bog'lanadi: dalil).
--   po_submissions            — topshirish: javob va qaydlarning o'zgarmas nusxasi (qayta topshirishda tarix qoladi).
--   po_reviews                — baholash: mezonlar bo'yicha daraja, foiz, natija darajasi, fikr; o'zgarmas, tarix qoladi.
--
-- Rollar o'zgarmaydi: Admin (content.manage, assessments.grade all), Expert (assessments.grade assigned; modulga
-- biriktirilgan Expert kontent qoralamasini ham tayyorlaydi — D-62), talaba (faol hisob).
-- Yozish faqat funksiyalar orqali, muhim amallar auditda. Video `observation-media` yopiq bucket'ida, server orqali.

-- ---------------------------------------------------------------------------------------------
-- 1. Ruxsat yordamchilari.
-- ---------------------------------------------------------------------------------------------
create function private.po_is_module_expert() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('assessments.grade', 'assigned')
    and exists (
      select 1 from public.expert_assignments a
      where a.expert_id = (select auth.uid()) and a.revoked_at is null and a.module_code = 'pedagogical_observation'
    );
$$;

-- Kontentni boshqarish (e'lon, tasdiqlash, arxiv): faqat Admin.
create function private.po_can_manage() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('content.manage', 'all');
$$;

-- Kontent qoralamasini tayyorlash: Admin yoki modulga biriktirilgan Expert (D-62).
create function private.po_can_edit() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.po_can_manage() or private.po_is_module_expert();
$$;

-- Talaba ishini ko'rish va baholash: Admin (barcha) yoki shu talabaga shu modul bo'yicha biriktirilgan Expert (D-64).
create function private.po_can_review(p_student uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_student is distinct from (select auth.uid())
    and (private.has_permission('assessments.grade', 'all') or private.is_assigned_expert(p_student, 'pedagogical_observation'));
$$;

revoke all on function private.po_is_module_expert() from public;
revoke all on function private.po_can_manage() from public;
revoke all on function private.po_can_edit() from public;
revoke all on function private.po_can_review(uuid) from public;
grant execute on function private.po_can_edit() to authenticated;
grant execute on function private.po_can_review(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Xarita va rubrika (versiyali).
-- ---------------------------------------------------------------------------------------------
create table public.po_maps (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  version integer not null,
  title jsonb not null,
  structure jsonb not null,
  status text not null default 'draft',
  created_by uuid references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  -- Ekspert ko'rigi: kim, qachon ko'rib chiqdi va xulosasi (Admin tasdiqlashda yozadi). Pedagogik mazmun ekspert
  -- ko'rigisiz tasdiqlanmaydi (egasining qarori, 2026-12-02).
  expert_review text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_maps_code_format check (code ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint po_maps_version_positive check (version > 0),
  constraint po_maps_status_known check (status in ('draft', 'approved', 'retired')),
  constraint po_maps_title_object check (jsonb_typeof(title) = 'object' and title ? 'uz'),
  constraint po_maps_sections check (jsonb_typeof(structure -> 'sections') = 'array' and jsonb_array_length(structure -> 'sections') between 1 and 40),
  constraint po_maps_size check (octet_length(structure::text) < 300000),
  constraint po_maps_approval check ((status = 'draft') = (approved_at is null)),
  constraint po_maps_expert_review check ((status = 'draft') or char_length(btrim(coalesce(expert_review, ''))) between 10 and 2000),
  unique (code, version)
);

create table public.po_rubrics (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  version integer not null,
  title jsonb not null,
  structure jsonb not null,
  status text not null default 'draft',
  created_by uuid references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  -- Ekspert ko'rigi: kim, qachon ko'rib chiqdi va xulosasi (Admin tasdiqlashda yozadi). Pedagogik mazmun ekspert
  -- ko'rigisiz tasdiqlanmaydi (egasining qarori, 2026-12-02).
  expert_review text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_rubrics_code_format check (code ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint po_rubrics_version_positive check (version > 0),
  constraint po_rubrics_status_known check (status in ('draft', 'approved', 'retired')),
  constraint po_rubrics_title_object check (jsonb_typeof(title) = 'object' and title ? 'uz'),
  constraint po_rubrics_criteria check (jsonb_typeof(structure -> 'criteria') = 'array' and jsonb_array_length(structure -> 'criteria') between 1 and 20),
  constraint po_rubrics_bands check (jsonb_typeof(structure -> 'bands') = 'array' and jsonb_array_length(structure -> 'bands') between 1 and 10),
  constraint po_rubrics_size check (octet_length(structure::text) < 200000),
  constraint po_rubrics_approval check ((status = 'draft') = (approved_at is null)),
  constraint po_rubrics_expert_review check ((status = 'draft') or char_length(btrim(coalesce(expert_review, ''))) between 10 and 2000),
  unique (code, version)
);

create trigger po_maps_set_updated_at before update on public.po_maps for each row execute function private.set_updated_at();
create trigger po_rubrics_set_updated_at before update on public.po_rubrics for each row execute function private.set_updated_at();

-- Rubrika tuzilishining qat'iy tekshiruvi: mezonlar (kod, butun vazn > 0, yig'indi 100), darajalar 1..4, bandlar
-- kamayish tartibida va oxirgisi 0. Baholashdagi hisob shunga tayanadi.
-- Ko'p tilli matn (ilovadagi localizedTextSchema bilan bir xil): obyekt; `uz` — bo'sh bo'lmagan satr; `ru`, `en`, `uz-Cyrl`
-- bo'lsa — satr; hammasi 3000 belgigacha. `p_uz_required = false` — `uz` ham ixtiyoriy (yo'riqnoma, izoh).
create function private.po_text_ok(p_text jsonb, p_uz_required boolean default true) returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_typeof(p_text), '') = 'object'
    and (case when p_text ? 'uz' then jsonb_typeof(p_text -> 'uz') = 'string' and char_length(p_text ->> 'uz') between (case when p_uz_required then 1 else 0 end) and 3000
              else not p_uz_required end)
    and not exists (
      select 1 from jsonb_each(p_text) e
      where e.key in ('ru', 'en', 'uz-Cyrl') and (jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > 3000)
    );
$$;

revoke all on function private.po_text_ok(jsonb, boolean) from public;

create function private.po_rubric_valid(p_structure jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_sum integer := 0;
  v_codes text[] := '{}';
  v_criterion jsonb;
  v_prev integer := null;
  v_band jsonb;
  v_levels integer[];
begin
  if coalesce(jsonb_typeof(p_structure -> 'criteria'), '') <> 'array' or coalesce(jsonb_typeof(p_structure -> 'bands'), '') <> 'array'
     or coalesce(jsonb_typeof(p_structure -> 'levels'), '') <> 'array' then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(p_structure -> 'levels') l where coalesce(jsonb_typeof(l -> 'value'), '') <> 'number' or not private.po_text_ok(l -> 'label'))
     or jsonb_array_length(p_structure -> 'criteria') not between 1 and 20
     or jsonb_array_length(p_structure -> 'bands') not between 1 and 10
     or exists (select 1 from jsonb_array_elements(p_structure -> 'criteria') c
                where not private.po_text_ok(c -> 'title') or (c ? 'focus' and not private.po_text_ok(c -> 'focus', false))
                   or (c ? 'descriptors' and (jsonb_typeof(c -> 'descriptors') <> 'object'
                       or exists (select 1 from jsonb_each(c -> 'descriptors') d where not private.po_text_ok(d.value)))))
     or exists (select 1 from jsonb_array_elements(p_structure -> 'bands') b
                where not private.po_text_ok(b -> 'label') or (b ? 'summary' and not private.po_text_ok(b -> 'summary', false))) then
    return false;
  end if;
  select array_agg((l ->> 'value')::numeric::integer order by (l ->> 'value')::numeric) into v_levels from jsonb_array_elements(p_structure -> 'levels') l;
  if v_levels is distinct from array[1, 2, 3, 4] then
    return false;
  end if;
  for v_criterion in select * from jsonb_array_elements(p_structure -> 'criteria') loop
    if coalesce(v_criterion ->> 'code', '') !~ '^[a-z][a-z0-9_]{2,40}$' or (v_criterion ->> 'code') = any(v_codes)
       or coalesce(jsonb_typeof(v_criterion -> 'weight'), '') <> 'number' then
      return false;
    end if;
    if (v_criterion ->> 'weight')::numeric <> floor((v_criterion ->> 'weight')::numeric)
       or (v_criterion ->> 'weight')::numeric not between 1 and 100 then
      return false;
    end if;
    v_codes := v_codes || (v_criterion ->> 'code');
    v_sum := v_sum + (v_criterion ->> 'weight')::integer;
  end loop;
  if v_sum is distinct from 100 then
    return false;
  end if;
  for v_band in select * from jsonb_array_elements(p_structure -> 'bands') loop
    if coalesce(jsonb_typeof(v_band -> 'min'), '') <> 'number' then
      return false;
    end if;
    if (v_band ->> 'min')::numeric < 0 or (v_band ->> 'min')::numeric > 100
       or (v_prev is not null and (v_band ->> 'min')::numeric >= v_prev) then
      return false;
    end if;
    v_prev := (v_band ->> 'min')::numeric;
  end loop;
  return coalesce(v_prev = 0, false);
end;
$$;

-- Xarita tuzilishi: bo'lim kodlari va ko'rsatkich kodlari noyob, minChars va evidence.min chegarada.
create function private.po_map_valid(p_structure jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_sections text[] := '{}';
  v_indicators text[] := '{}';
  v_section jsonb;
  v_indicator jsonb;
begin
  if coalesce(jsonb_typeof(p_structure -> 'sections'), '') <> 'array' or jsonb_array_length(p_structure -> 'sections') not between 1 and 40
     or (p_structure ? 'intro' and not private.po_text_ok(p_structure -> 'intro')) then
    return false;
  end if;
  for v_section in select * from jsonb_array_elements(p_structure -> 'sections') loop
    -- Tur tekshiruvi kastdan oldin: noto'g'ri qiymat xato emas, false qaytaradi.
    if coalesce(jsonb_typeof(v_section -> 'analysis' -> 'required'), '') <> 'boolean'
       or coalesce(jsonb_typeof(v_section -> 'analysis' -> 'minChars'), '') <> 'number'
       or coalesce(jsonb_typeof(v_section -> 'evidence' -> 'required'), '') <> 'boolean'
       or coalesce(jsonb_typeof(v_section -> 'evidence' -> 'min'), '') <> 'number'
       or coalesce(v_section ->> 'group', '') not in ('observation', 'synthesis')
       or not private.po_text_ok(v_section -> 'title')
       or not private.po_text_ok(v_section -> 'analysis' -> 'prompt')
       or (v_section ? 'guidance' and not private.po_text_ok(v_section -> 'guidance', false)) then
      return false;
    end if;
    if coalesce(v_section ->> 'code', '') !~ '^[a-z][a-z0-9_]{2,40}$' or (v_section ->> 'code') = any(v_sections) then
      return false;
    end if;
    v_sections := v_sections || (v_section ->> 'code');
    if jsonb_typeof(coalesce(v_section -> 'indicators', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(v_section -> 'indicators', '[]'::jsonb)) > 12 then
      return false;
    end if;
    for v_indicator in select * from jsonb_array_elements(coalesce(v_section -> 'indicators', '[]'::jsonb)) loop
      if coalesce(v_indicator ->> 'code', '') !~ '^[a-z][a-z0-9_]{2,40}$' or (v_indicator ->> 'code') = any(v_indicators)
         or not private.po_text_ok(v_indicator -> 'text') then
        return false;
      end if;
      v_indicators := v_indicators || (v_indicator ->> 'code');
    end loop;
    if (v_section -> 'analysis' ->> 'minChars')::numeric not between 0 and 2000
       or (v_section -> 'analysis' ->> 'minChars')::numeric <> floor((v_section -> 'analysis' ->> 'minChars')::numeric)
       or (v_section -> 'evidence' ->> 'min')::numeric not between 0 and 20
       or (v_section -> 'evidence' ->> 'min')::numeric <> floor((v_section -> 'evidence' ->> 'min')::numeric) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function private.po_rubric_valid(jsonb) from public;
revoke all on function private.po_map_valid(jsonb) from public;

-- ---------------------------------------------------------------------------------------------
-- 3. Darslar.
-- ---------------------------------------------------------------------------------------------
create table public.po_lessons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text not null default 'Ona tili',
  grade smallint not null,
  topic text not null,
  lesson_type text not null,
  objective text not null,
  description text,
  instructions text,
  duration_seconds integer,
  -- Darsning kutilgan davomiyligi (daqiqa, ixtiyoriy; Admin kiritadi): video davomiyligi bilan solishtiriladi — farq katta
  -- bo'lsa Admin'ga ogohlantirish (kesilgan video, TD-5). E'lonni to'xtatmaydi.
  expected_duration_minutes smallint,
  video_path text,
  video_size_bytes bigint,
  poster_path text,
  map_id uuid references public.po_maps (id),
  rubric_id uuid references public.po_rubrics (id),
  status text not null default 'draft',
  consent_confirmed_by uuid references public.profiles (id),
  consent_confirmed_at timestamptz,
  -- Videoda voyaga yetmaganlar ko'rinadimi (Admin aniq belgilaydi; null — belgilanmagan). Huquqiy talablar (B-05)
  -- hal qilinmaguncha faqat `false` bo'lgan dars e'lon qilinadi. Video almashtirilsa qayta belgilanadi.
  minors_visible boolean,
  published_at timestamptz,
  -- Birinchi e'lon vaqti: shundan keyin video, xarita va rubrika qotadi (talabalar ishi shularga bog'langan).
  first_published_at timestamptz,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_lessons_title_length check (char_length(btrim(title)) between 3 and 200),
  constraint po_lessons_subject_length check (char_length(btrim(subject)) between 2 and 80),
  constraint po_lessons_grade_range check (grade between 1 and 4),
  constraint po_lessons_topic_length check (char_length(btrim(topic)) between 2 and 200),
  constraint po_lessons_type_known check (lesson_type in ('new_knowledge', 'reinforcement', 'repetition', 'assessment', 'combined', 'non_traditional')),
  constraint po_lessons_objective_length check (char_length(btrim(objective)) between 10 and 1000),
  constraint po_lessons_description_length check (description is null or char_length(description) <= 3000),
  constraint po_lessons_instructions_length check (instructions is null or char_length(instructions) <= 3000),
  constraint po_lessons_duration check (duration_seconds is null or duration_seconds between 1 and 21600),
  constraint po_lessons_expected_duration check (expected_duration_minutes is null or expected_duration_minutes between 5 and 240),
  constraint po_lessons_video_path check (
    video_path is null or video_path = 'lessons/' || id::text || '/' || split_part(video_path, '/', 3)
    and split_part(video_path, '/', 3) ~ '^video-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$'
  ),
  constraint po_lessons_poster_path check (
    poster_path is null or poster_path = 'lessons/' || id::text || '/' || split_part(poster_path, '/', 3)
    and split_part(poster_path, '/', 3) ~ '^poster-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ),
  constraint po_lessons_status_known check (status in ('draft', 'published', 'archived')),
  constraint po_lessons_consent_pair check ((consent_confirmed_by is null) = (consent_confirmed_at is null)),
  constraint po_lessons_publish_ready check (
    status <> 'published' or (video_path is not null and map_id is not null and rubric_id is not null
      and consent_confirmed_at is not null and published_at is not null and minors_visible is false)
  )
);

create index po_lessons_published_idx on public.po_lessons (grade, published_at desc) where status = 'published';
create trigger po_lessons_set_updated_at before update on public.po_lessons for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------------------------
-- 4. Talaba ishi: kuzatuv, qaydlar, topshirishlar, baholashlar.
-- ---------------------------------------------------------------------------------------------
create table public.po_observations (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.po_lessons (id),
  student_id uuid not null references public.profiles (id),
  status text not null default 'in_progress',
  answers jsonb not null default '{}'::jsonb,
  -- Javoblar versiyasi: har saqlashda +1. Eski nusxa (boshqa oyna yoki qurilma) yangi javoblarni ustidan yozmasligi uchun.
  answers_revision integer not null default 0,
  last_position_seconds integer not null default 0,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  constraint po_observations_status_known check (status in ('in_progress', 'submitted', 'returned', 'graded')),
  constraint po_observations_answers_object check (jsonb_typeof(answers) = 'object'),
  constraint po_observations_answers_size check (octet_length(answers::text) < 200000),
  constraint po_observations_position check (last_position_seconds between 0 and 21600),
  constraint po_observations_revision check (answers_revision >= 0),
  unique (lesson_id, student_id)
);

create index po_observations_student_idx on public.po_observations (student_id, updated_at desc);
-- Baholovchi navbati va sanoq: faqat topshirilgan, baholangan va qaytarilgan kuzatuvlar.
create index po_observations_review_idx on public.po_observations (status, student_id) where status in ('submitted', 'graded', 'returned');
create trigger po_observations_set_updated_at before update on public.po_observations for each row execute function private.set_updated_at();

create table public.po_notes (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null references public.po_observations (id) on delete cascade,
  at_seconds integer not null,
  section_code text,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_notes_time check (at_seconds between 0 and 21600),
  constraint po_notes_section check (section_code is null or section_code ~ '^[a-z][a-z0-9_]{2,40}$'),
  constraint po_notes_body_length check (char_length(btrim(body)) between 1 and 1000)
);

create index po_notes_observation_idx on public.po_notes (observation_id, at_seconds);
create trigger po_notes_set_updated_at before update on public.po_notes for each row execute function private.set_updated_at();

create table public.po_submissions (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null references public.po_observations (id),
  attempt integer not null,
  map_id uuid not null references public.po_maps (id),
  rubric_id uuid not null references public.po_rubrics (id),
  answers jsonb not null,
  notes jsonb not null,
  submitted_at timestamptz not null default now(),
  constraint po_submissions_attempt check (attempt between 1 and 50),
  unique (observation_id, attempt)
);

create table public.po_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.po_submissions (id),
  reviewer_id uuid not null references public.profiles (id),
  decision text not null,
  scores jsonb not null,
  percent numeric(5, 2) not null,
  band_index integer not null,
  strengths text,
  improvements text,
  recommendations text,
  created_at timestamptz not null default now(),
  constraint po_reviews_decision check (decision in ('graded', 'returned')),
  constraint po_reviews_percent check (percent between 0 and 100),
  constraint po_reviews_band check (band_index between 0 and 9),
  constraint po_reviews_text_lengths check (
    coalesce(char_length(strengths), 0) <= 3000 and coalesce(char_length(improvements), 0) <= 3000
    and coalesce(char_length(recommendations), 0) <= 3000
  )
);

create index po_reviews_submission_idx on public.po_reviews (submission_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- 5. RLS: faqat o'qish siyosatlari; yozish — funksiyalar orqali.
-- ---------------------------------------------------------------------------------------------
alter table public.po_maps enable row level security;
alter table public.po_rubrics enable row level security;
alter table public.po_lessons enable row level security;
alter table public.po_observations enable row level security;
alter table public.po_notes enable row level security;
alter table public.po_submissions enable row level security;
alter table public.po_reviews enable row level security;

grant select on public.po_maps, public.po_rubrics, public.po_lessons, public.po_observations, public.po_notes,
  public.po_submissions, public.po_reviews to authenticated;

-- Kuzatuvni o'qish huquqi: egasi (faol hisob) yoki baholovchi.
create function private.po_can_read_observation(p_observation uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.po_observations o
    where o.id = p_observation
      and ((o.student_id = (select auth.uid()) and private.is_active()) or private.po_can_review(o.student_id))
  );
$$;

revoke all on function private.po_can_read_observation(uuid) from public;
grant execute on function private.po_can_read_observation(uuid) to authenticated;

-- Foydalanishdan chiqarilgan xarita yoki rubrika ham o'qiladi, agar u foydalanuvchi ko'ra oladigan topshirishda
-- ishlatilgan bo'lsa (talaba eski natijasini, baholovchi eski urinishni mezon nomlari bilan ko'radi).
create function private.po_map_in_readable_submission(p_map uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.po_submissions s where s.map_id = p_map and private.po_can_read_observation(s.observation_id));
$$;

create function private.po_rubric_in_readable_submission(p_rubric uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.po_submissions s where s.rubric_id = p_rubric and private.po_can_read_observation(s.observation_id));
$$;

revoke all on function private.po_map_in_readable_submission(uuid) from public;
revoke all on function private.po_rubric_in_readable_submission(uuid) from public;
grant execute on function private.po_map_in_readable_submission(uuid) to authenticated;
grant execute on function private.po_rubric_in_readable_submission(uuid) to authenticated;

-- Arxivdagi dars: unda o'z ishi bor faol talabaga va shu darsdagi biror ishni baholay oladiganlarga ko'rinadi.
create function private.po_archived_lesson_visible(p_lesson uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.po_observations o
    where o.lesson_id = p_lesson
      and ((o.student_id = (select auth.uid()) and private.is_active()) or private.po_can_review(o.student_id))
  );
$$;

revoke all on function private.po_archived_lesson_visible(uuid) from public;
grant execute on function private.po_archived_lesson_visible(uuid) to authenticated;

create policy po_maps_select on public.po_maps for select to authenticated
  using ((status = 'approved' and (select private.is_active())) or (select private.po_can_edit()) or private.po_map_in_readable_submission(id));
create policy po_rubrics_select on public.po_rubrics for select to authenticated
  using ((status = 'approved' and (select private.is_active())) or (select private.po_can_edit()) or private.po_rubric_in_readable_submission(id));

-- E'lon qilingan darslar faol foydalanuvchilarga; arxivdagisi — unda ishi bor talabaga va baholovchilarga;
-- qoralamalar — kontent tayyorlovchilarga.
create policy po_lessons_select on public.po_lessons for select to authenticated
  using (
    (status = 'published' and (select private.is_active()))
    or (select private.po_can_edit())
    or (status = 'archived' and private.po_archived_lesson_visible(id))
  );

create policy po_observations_select on public.po_observations for select to authenticated
  using ((student_id = (select auth.uid()) and (select private.is_active())) or private.po_can_review(student_id));
create policy po_notes_select on public.po_notes for select to authenticated
  using (private.po_can_read_observation(observation_id));
create policy po_submissions_select on public.po_submissions for select to authenticated
  using (private.po_can_read_observation(observation_id));
create policy po_reviews_select on public.po_reviews for select to authenticated
  using (exists (select 1 from public.po_submissions s where s.id = submission_id and private.po_can_read_observation(s.observation_id)));

-- ---------------------------------------------------------------------------------------------
-- 6. Storage: `observation-media` (yopiq). Yo'l: lessons/<lesson_id>/video-<uuid>.mp4 | poster-<uuid>.(jpg|png|webp).
--    Hajm chegarasi bucket'da 2 GiB; amalda Storage xizmatining umumiy chegarasi ham amal qiladi (config.jsonc).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('observation-media', 'observation-media', false, 2147483648, array['video/mp4', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false;

create function private.po_media_lesson(p_name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^lessons/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(video-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4|poster-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp))$'
      then split_part(p_name, '/', 2)::uuid
  end;
$$;

-- Storage so'rovi faylni o'qish (yuklab olish, Range bilan ham) uchunmi. Storage har amal uchun `storage.operation`
-- ni o'rnatadi (masalan, `storage.object.get_authenticated`, `storage.object.sign`). Talaba fayl ruxsatidan foydalanib
-- muddatsiz imzolangan havola (`/object/sign`) yarata olmasligi kerak: bunday havola rozilik bekor qilingandan yoki
-- dars yopilgandan keyin ham ishlaydi (Storage imzolangan havolada ruxsatni qayta tekshirmaydi).
-- Sozlama yo'q bo'lsa (eski Storage) — rad etiladi.
create function private.po_storage_download() returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('storage.operation', true), '') in ('storage.object.get_authenticated', 'object.get_authenticated');
$$;

-- Faylni o'qish:
-- * Admin — hammasini;
-- * modul Experti (kontent tayyorlovchi) — voyaga yetmaganlar ko'rinadi deb belgilangan darsdan tashqari hammasini (B-05);
-- * boshqalar — faqat yuklab olish amali bilan, dars ko'rinadigan bo'lsa (RLS'dagi qoida bilan bir xil) va fayl darsning
--   JORIY video yoki muqovasi bo'lsa.
create function private.po_media_readable(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.po_lessons l
    where l.id = private.po_media_lesson(p_name)
      and (
        private.po_can_manage()
        or (private.po_can_edit() and l.minors_visible is not true)
        or ((l.video_path = p_name or l.poster_path = p_name)
          and l.consent_confirmed_at is not null
          -- B-05: voyaga yetmaganlar ko'rinmasligi Admin tomonidan aniq belgilangan bo'lishi shart (arxivdagi darsda ham).
          and l.minors_visible is false
          and private.is_active()
          and (l.status = 'published' or (l.status = 'archived' and private.po_archived_lesson_visible(l.id)))
          and private.po_storage_download())
      )
  );
$$;

revoke all on function private.po_media_lesson(text) from public;
revoke all on function private.po_storage_download() from public;
revoke all on function private.po_media_readable(text) from public;
grant execute on function private.po_media_lesson(text) to authenticated;
grant execute on function private.po_media_readable(text) to authenticated;

-- Yuklash: qoralama darsga — kontent tayyorlovchi; e'lon qilingan yoki arxivdagi darsga — faqat Admin va faqat muqova.
create function private.po_media_writable(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.po_lessons l
    where l.id = private.po_media_lesson(p_name)
      and ((l.status = 'draft' and l.first_published_at is null and private.po_can_edit())
        or (split_part(p_name, '/', 3) like 'poster-%' and private.po_can_manage()))
  );
$$;

-- O'chirish: joriy video yoki muqova emas bo'lsa (almashtirilgandan keyingi eski fayl) — yuqoridagi kabi; e'lon
-- qilingan darsning joriy fayllarini hech kim to'g'ridan-to'g'ri o'chira olmaydi.
create function private.po_media_deletable(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.po_lessons l
    where l.id = private.po_media_lesson(p_name)
      and (
        (l.status = 'draft' and l.first_published_at is null and private.po_can_edit())
        or (private.po_can_manage() and p_name is distinct from l.video_path and p_name is distinct from l.poster_path)
      )
  );
$$;

revoke all on function private.po_media_writable(text) from public;
revoke all on function private.po_media_deletable(text) from public;
grant execute on function private.po_media_writable(text) to authenticated;
grant execute on function private.po_media_deletable(text) to authenticated;

create policy po_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'observation-media' and private.po_media_lesson(name) is not null and private.po_media_writable(name));
create policy po_media_select on storage.objects for select to authenticated
  using (bucket_id = 'observation-media' and private.po_media_readable(name));
create policy po_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'observation-media' and private.po_media_deletable(name));

-- ---------------------------------------------------------------------------------------------
-- 7. Kontent funksiyalari: xarita va rubrika versiyalari.
-- ---------------------------------------------------------------------------------------------
create function public.po_create_map_version(p_code text, p_title jsonb, p_structure jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_version integer;
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_code is null or p_title is null or p_structure is null or not coalesce(private.po_map_valid(p_structure), false) then
    raise exception 'invalid map structure' using errcode = 'invalid_parameter_value';
  end if;
  perform pg_advisory_xact_lock(hashtext('po_maps:' || coalesce(p_code, '')));
  select coalesce(max(version), 0) + 1 into v_version from public.po_maps where code = p_code;
  begin
    insert into public.po_maps (code, version, title, structure, created_by)
    values (p_code, v_version, p_title, p_structure, (select auth.uid()))
    returning id into v_id;
  exception when check_violation then
    raise exception 'invalid map' using errcode = 'invalid_parameter_value';
  end;
  perform private.audit('po.map_created', 'po_map', v_id::text, jsonb_build_object('code', p_code, 'version', v_version));
  return v_id;
end;
$$;

create function public.po_update_map_draft(p_id uuid, p_title jsonb, p_structure jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_title is null or p_structure is null or not coalesce(private.po_map_valid(p_structure), false) then
    raise exception 'invalid map structure' using errcode = 'invalid_parameter_value';
  end if;
  begin
    update public.po_maps set title = p_title, structure = p_structure where id = p_id and status = 'draft';
  exception when check_violation then
    raise exception 'invalid map' using errcode = 'invalid_parameter_value';
  end;
  if not found then
    if exists (select 1 from public.po_maps where id = p_id) then
      raise exception 'only drafts can be edited' using errcode = 'PL002';
    end if;
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('po.map_updated', 'po_map', p_id::text, '{}'::jsonb);
end;
$$;

create function public.po_create_rubric_version(p_code text, p_title jsonb, p_structure jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_version integer;
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_code is null or p_title is null or p_structure is null or not coalesce(private.po_rubric_valid(p_structure), false) then
    raise exception 'invalid rubric structure' using errcode = 'invalid_parameter_value';
  end if;
  perform pg_advisory_xact_lock(hashtext('po_rubrics:' || coalesce(p_code, '')));
  select coalesce(max(version), 0) + 1 into v_version from public.po_rubrics where code = p_code;
  begin
    insert into public.po_rubrics (code, version, title, structure, created_by)
    values (p_code, v_version, p_title, p_structure, (select auth.uid()))
    returning id into v_id;
  exception when check_violation then
    raise exception 'invalid rubric' using errcode = 'invalid_parameter_value';
  end;
  perform private.audit('po.rubric_created', 'po_rubric', v_id::text, jsonb_build_object('code', p_code, 'version', v_version));
  return v_id;
end;
$$;

create function public.po_update_rubric_draft(p_id uuid, p_title jsonb, p_structure jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_title is null or p_structure is null or not coalesce(private.po_rubric_valid(p_structure), false) then
    raise exception 'invalid rubric structure' using errcode = 'invalid_parameter_value';
  end if;
  begin
    update public.po_rubrics set title = p_title, structure = p_structure where id = p_id and status = 'draft';
  exception when check_violation then
    raise exception 'invalid rubric' using errcode = 'invalid_parameter_value';
  end;
  if not found then
    if exists (select 1 from public.po_rubrics where id = p_id) then
      raise exception 'only drafts can be edited' using errcode = 'PL002';
    end if;
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('po.rubric_updated', 'po_rubric', p_id::text, '{}'::jsonb);
end;
$$;

-- Tasdiqlash yoki iste'moldan chiqarish: faqat Admin. Tasdiqlangan versiya o'zgarmaydi.
create function public.po_set_map_status(p_id uuid, p_status text, p_expert_review text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_maps;
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_maps where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'approved') or (v_row.status = 'approved' and p_status = 'retired')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  if p_status = 'retired' and exists (select 1 from public.po_lessons where map_id = p_id and status = 'published') then
    raise exception 'used by a published lesson' using errcode = 'PL002';
  end if;
  if p_status = 'approved' and char_length(btrim(coalesce(p_expert_review, ''))) not between 10 and 2000 then
    raise exception 'expert review is required' using errcode = 'invalid_parameter_value';
  end if;
  update public.po_maps set status = p_status,
    expert_review = case when p_status = 'approved' then btrim(p_expert_review) else expert_review end,
    approved_by = case when p_status = 'approved' then (select auth.uid()) else approved_by end,
    approved_at = case when p_status = 'approved' then now() else approved_at end
  where id = p_id;
  perform private.audit('po.map_status', 'po_map', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

create function public.po_set_rubric_status(p_id uuid, p_status text, p_expert_review text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_rubrics;
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_rubrics where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'approved') or (v_row.status = 'approved' and p_status = 'retired')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  if p_status = 'retired' and exists (select 1 from public.po_lessons where rubric_id = p_id and status = 'published') then
    raise exception 'used by a published lesson' using errcode = 'PL002';
  end if;
  if p_status = 'approved' and char_length(btrim(coalesce(p_expert_review, ''))) not between 10 and 2000 then
    raise exception 'expert review is required' using errcode = 'invalid_parameter_value';
  end if;
  update public.po_rubrics set status = p_status,
    expert_review = case when p_status = 'approved' then btrim(p_expert_review) else expert_review end,
    approved_by = case when p_status = 'approved' then (select auth.uid()) else approved_by end,
    approved_at = case when p_status = 'approved' then now() else approved_at end
  where id = p_id;
  perform private.audit('po.rubric_status', 'po_rubric', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 8. Darslar: yaratish, tahrirlash, fayl biriktirish, rozilik, holat.
-- ---------------------------------------------------------------------------------------------
create function public.po_save_lesson(
  p_id uuid,
  p_title text,
  p_subject text,
  p_grade integer,
  p_topic text,
  p_lesson_type text,
  p_objective text,
  p_description text,
  p_instructions text,
  p_map_id uuid,
  p_rubric_id uuid,
  p_expected_minutes integer default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_lessons;
  v_id uuid := p_id;
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_grade is null or p_grade not between 1 and 4 then
    raise exception 'invalid grade' using errcode = 'invalid_parameter_value';
  end if;
  if p_map_id is not null and not exists (select 1 from public.po_maps where id = p_map_id and status <> 'retired') then
    raise exception 'unknown map' using errcode = 'invalid_parameter_value';
  end if;
  if p_rubric_id is not null and not exists (select 1 from public.po_rubrics where id = p_rubric_id and status <> 'retired') then
    raise exception 'unknown rubric' using errcode = 'invalid_parameter_value';
  end if;

  if v_id is null then
    begin
      insert into public.po_lessons (title, subject, grade, topic, lesson_type, objective, description, instructions, map_id, rubric_id,
        expected_duration_minutes, created_by)
      values (btrim(coalesce(p_title, '')), btrim(coalesce(nullif(p_subject, ''), 'Ona tili')), p_grade, btrim(coalesce(p_topic, '')), p_lesson_type,
        btrim(coalesce(p_objective, '')), nullif(btrim(coalesce(p_description, '')), ''), nullif(btrim(coalesce(p_instructions, '')), ''),
        p_map_id, p_rubric_id, p_expected_minutes, (select auth.uid()))
      returning id into v_id;
    exception when check_violation or not_null_violation then
      raise exception 'invalid lesson' using errcode = 'invalid_parameter_value';
    end;
    perform private.audit('po.lesson_created', 'po_lesson', v_id::text, '{}'::jsonb);
    return v_id;
  end if;

  select * into v_row from public.po_lessons where id = v_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- E'lon qilingan yoki arxivdagi darsni faqat Admin tahrirlaydi; xarita va rubrikani esa faqat qoralamada almashtirish
  -- mumkin (topshirilgan ishlar shu versiyalar bilan baholanadi).
  if v_row.status <> 'draft' and not private.po_can_manage() then
    raise exception 'only drafts can be edited' using errcode = 'PL002';
  end if;
  if (v_row.status <> 'draft' or v_row.first_published_at is not null)
     and (p_map_id is distinct from v_row.map_id or p_rubric_id is distinct from v_row.rubric_id) then
    raise exception 'map and rubric are fixed after publishing' using errcode = 'PL002';
  end if;
  begin
    update public.po_lessons set
      title = btrim(coalesce(p_title, '')),
      subject = btrim(coalesce(nullif(p_subject, ''), 'Ona tili')),
      grade = p_grade,
      topic = btrim(coalesce(p_topic, '')),
      lesson_type = p_lesson_type,
      objective = btrim(coalesce(p_objective, '')),
      description = nullif(btrim(coalesce(p_description, '')), ''),
      instructions = nullif(btrim(coalesce(p_instructions, '')), ''),
      map_id = p_map_id,
      rubric_id = p_rubric_id,
      expected_duration_minutes = p_expected_minutes
    where id = v_id;
  exception when check_violation or not_null_violation then
    raise exception 'invalid lesson' using errcode = 'invalid_parameter_value';
  end;
  -- Qaysi maydonlar o'zgargani (qiymatlarsiz): e'lon qilingan darsdagi o'zgarishlarni kuzatish uchun.
  perform private.audit('po.lesson_updated', 'po_lesson', v_id::text, jsonb_build_object(
    'status', v_row.status,
    'changed', to_jsonb(array_remove(array[
      case when l.title is distinct from v_row.title then 'title' end,
      case when l.subject is distinct from v_row.subject then 'subject' end,
      case when l.grade is distinct from v_row.grade then 'grade' end,
      case when l.topic is distinct from v_row.topic then 'topic' end,
      case when l.lesson_type is distinct from v_row.lesson_type then 'lesson_type' end,
      case when l.objective is distinct from v_row.objective then 'objective' end,
      case when l.description is distinct from v_row.description then 'description' end,
      case when l.instructions is distinct from v_row.instructions then 'instructions' end,
      case when l.map_id is distinct from v_row.map_id then 'map' end,
      case when l.rubric_id is distinct from v_row.rubric_id then 'rubric' end,
      case when l.expected_duration_minutes is distinct from v_row.expected_duration_minutes then 'expected_duration' end
    ], null))))
  from public.po_lessons l where l.id = v_id;
  return v_id;
end;
$$;

-- Fayl Storage'ga (server orqali, foydalanuvchi seansi bilan) yuklangach biriktiriladi. Eski yo'l qaytariladi —
-- server eski faylni o'chiradi. E'lon qilingan darsning videosi almashtirilmaydi (qaydlardagi vaqtlar buziladi).
create function public.po_attach_lesson_media(p_id uuid, p_kind text, p_path text, p_size bigint, p_duration integer default null) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_lessons;
  v_old text;
  v_meta jsonb;
begin
  if not private.po_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_lessons where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind not in ('video', 'poster') or private.po_media_lesson(p_path) is distinct from p_id
     or (p_kind = 'video' and split_part(p_path, '/', 3) !~ '^video-') or (p_kind = 'poster' and split_part(p_path, '/', 3) !~ '^poster-')
     or p_size is null or p_size <= 0 then
    raise exception 'invalid media' using errcode = 'invalid_parameter_value';
  end if;
  select o.metadata into v_meta from storage.objects o where o.bucket_id = 'observation-media' and o.name = p_path;
  if not found then
    raise exception 'file not uploaded' using errcode = 'PL001';
  end if;
  if (v_meta ->> 'size') ~ '^[0-9]+$' and (v_meta ->> 'size')::bigint <> p_size then
    raise exception 'size does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;
  if (p_kind = 'video' and coalesce(v_meta ->> 'mimetype', 'video/mp4') <> 'video/mp4')
     or (p_kind = 'poster' and coalesce(v_meta ->> 'mimetype', 'image/jpeg') not in ('image/jpeg', 'image/png', 'image/webp')) then
    raise exception 'type does not match the stored object' using errcode = 'invalid_parameter_value';
  end if;
  if p_kind = 'video' and (v_row.status <> 'draft' or v_row.first_published_at is not null) then
    raise exception 'video of a published lesson cannot be replaced' using errcode = 'PL002';
  end if;
  if v_row.status <> 'draft' and not private.po_can_manage() then
    raise exception 'only drafts can be edited' using errcode = 'PL002';
  end if;

  if p_kind = 'video' then
    v_old := v_row.video_path;
    begin
      -- Rozilik aniq bir video uchun: video almashsa, rozilik qayta tasdiqlanadi.
      update public.po_lessons set video_path = p_path, video_size_bytes = p_size, duration_seconds = p_duration,
        consent_confirmed_by = null, consent_confirmed_at = null, minors_visible = null
      where id = p_id;
    exception when check_violation then
      raise exception 'invalid media' using errcode = 'invalid_parameter_value';
    end;
  else
    v_old := v_row.poster_path;
    -- Qoralamada muqova ham video kabi: rozilik va voyaga yetmaganlar belgisi qayta tasdiqlanadi (muqovada ham bolalar
    -- ko'rinishi mumkin). E'lon qilingan darsning muqovasini faqat Admin almashtiradi (yuqorida), interfeys ogohlantiradi.
    update public.po_lessons set poster_path = p_path,
      consent_confirmed_by = case when v_row.status = 'draft' then null else consent_confirmed_by end,
      consent_confirmed_at = case when v_row.status = 'draft' then null else consent_confirmed_at end,
      minors_visible = case when v_row.status = 'draft' then null else minors_visible end
    where id = p_id;
  end if;
  perform private.audit('po.lesson_media', 'po_lesson', p_id::text, jsonb_build_object('kind', p_kind, 'size_bytes', p_size));
  return v_old;
end;
$$;

-- Voyaga yetmaganlar ko'ringan video uchun rozilik: Admin tasdiqlaydi (kim va qachon saqlanadi). Olib tashlansa,
-- e'lon qilingan dars qoralamaga qaytadi.
create function public.po_set_lesson_consent(p_id uuid, p_confirmed boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_lessons;
  v_confirmed boolean := coalesce(p_confirmed, false);
  v_status text;
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_lessons where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_confirmed and v_row.video_path is null then
    raise exception 'no video to confirm' using errcode = 'PL002';
  end if;
  -- Rozilik olib tashlansa dars darhol yopiladi: bir marta e'lon qilingan bo'lsa — arxivga (talabalar ishi va tarixi
  -- saqlanadi, video endi talabaga berilmaydi; e'lon qilingan dars qoralamaga qaytmaydi), aks holda — qoralamaga.
  v_status := case
    when v_confirmed or v_row.status = 'draft' then v_row.status
    when v_row.first_published_at is not null or exists (select 1 from public.po_observations where lesson_id = p_id) then 'archived'
    else 'draft'
  end;
  update public.po_lessons set
    consent_confirmed_by = case when v_confirmed then (select auth.uid()) end,
    consent_confirmed_at = case when v_confirmed then now() end,
    status = v_status,
    published_at = case when v_status = 'draft' then null else published_at end
  where id = p_id;
  perform private.audit('po.lesson_consent', 'po_lesson', p_id::text, jsonb_build_object('confirmed', v_confirmed, 'status', v_status));
end;
$$;

-- B-05: Admin videoda voyaga yetmaganlar ko'rinadimi-yo'qligini belgilaydi. `true` — dars e'lon qilinmaydi; e'lon
-- qilingan bo'lsa darhol arxivga o'tadi (e'lon qilingan dars qoralamaga qaytmaydi), fayllar o'chirilmaydi.
create function public.po_set_lesson_minors(p_id uuid, p_visible boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_lessons;
  v_status text;
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_visible is null then
    raise exception 'value required' using errcode = 'invalid_parameter_value';
  end if;
  select * into v_row from public.po_lessons where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.video_path is null then
    raise exception 'no video' using errcode = 'PL002';
  end if;
  v_status := case
    when not p_visible or v_row.status <> 'published' then v_row.status
    when v_row.first_published_at is not null or exists (select 1 from public.po_observations where lesson_id = p_id) then 'archived'
    else 'draft'
  end;
  update public.po_lessons set minors_visible = p_visible, status = v_status,
    published_at = case when v_status = 'draft' then null else published_at end
  where id = p_id;
  perform private.audit('po.lesson_minors', 'po_lesson', p_id::text, jsonb_build_object('minors_visible', p_visible, 'status', v_status));
end;
$$;

create function public.po_set_lesson_status(p_id uuid, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_lessons;
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_lessons where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status not in ('draft', 'published', 'archived') then
    raise exception 'unknown status' using errcode = 'invalid_parameter_value';
  end if;
  if v_row.status = p_status then
    return;
  end if;
  if p_status = 'published' then
    -- Xarita va rubrika qatorlari qulflanadi: e'lon paytida ular parallel ravishda iste'moldan chiqarilmasin.
    perform 1 from public.po_maps where id = v_row.map_id and status = 'approved' for share;
    if not found then
      raise exception 'lesson is not ready to publish' using errcode = 'PL002';
    end if;
    perform 1 from public.po_rubrics where id = v_row.rubric_id and status = 'approved' for share;
    if not found or v_row.video_path is null or v_row.consent_confirmed_at is null then
      raise exception 'lesson is not ready to publish' using errcode = 'PL002';
    end if;
    -- B-05: voyaga yetmaganlar ko'rinmasligi aniq belgilanmagan yoki ko'rinadi — e'lon qilinmaydi.
    if v_row.minors_visible is distinct from false then
      raise exception 'minors visibility not cleared' using errcode = 'PL002';
    end if;
  end if;
  -- Bir marta e'lon qilingan darsni qoralamaga qaytarib bo'lmaydi (faqat arxivga): video, xarita va rubrika qotgan.
  if p_status = 'draft' and (v_row.first_published_at is not null or exists (select 1 from public.po_observations where lesson_id = p_id)) then
    raise exception 'lesson was published' using errcode = 'PL002';
  end if;
  update public.po_lessons set status = p_status,
    published_at = case when p_status = 'published' then now() when p_status = 'draft' then null else published_at end,
    first_published_at = case when p_status = 'published' then coalesce(first_published_at, now()) else first_published_at end
  where id = p_id;
  perform private.audit('po.lesson_status', 'po_lesson', p_id::text, jsonb_build_object('status', p_status));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 9. Talaba: kuzatuvni boshlash, saqlash, qaydlar, topshirish.
-- ---------------------------------------------------------------------------------------------
create function public.po_start_observation(p_lesson uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform 1 from public.po_lessons where id = p_lesson and status = 'published' for share;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  insert into public.po_observations (lesson_id, student_id) values (p_lesson, (select auth.uid()))
  on conflict (lesson_id, student_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.po_observations where lesson_id = p_lesson and student_id = (select auth.uid());
  else
    perform private.audit('po.observation_started', 'po_observation', v_id::text, jsonb_build_object('lesson_id', p_lesson));
  end if;
  return v_id;
end;
$$;

-- Talabaning o'z, tahrirlanadigan (jarayondagi yoki qaytarilgan) kuzatuvi. Bo'lmasa PL001 yoki PL002.
create function private.po_own_editable_observation(p_id uuid) returns public.po_observations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_observations;
begin
  if not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.po_observations where id = p_id and student_id = (select auth.uid()) for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status not in ('in_progress', 'returned') then
    raise exception 'observation is submitted' using errcode = 'PL002';
  end if;
  if not exists (select 1 from public.po_lessons where id = v_row.lesson_id and status = 'published') then
    raise exception 'lesson is not available' using errcode = 'PL002';
  end if;
  return v_row;
end;
$$;

revoke all on function private.po_own_editable_observation(uuid) from public;

-- Javoblar (null — o'zgarmaydi) va oxirgi ko'rilgan vaqt. Javoblar `p_revision` (talaba oxirgi ko'rgan versiya) mos
-- kelsagina yoziladi: boshqa oyna yoki qurilmada saqlangan yangi javoblar eski nusxa bilan o'chib ketmaydi
-- (PL002, hint `stale`). Yangi versiya qaytariladi. Tuzilma ilovada xaritaga moslab tozalanadi; bu yerda — bo'lim
-- kodlari, shakl, baholar va matn uzunligi (to'g'ridan-to'g'ri API chaqiruvidan himoya).
create function public.po_save_observation(p_id uuid, p_answers jsonb, p_position integer, p_revision integer) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.po_observations;
  v_map jsonb;
  v_key text;
  v_value jsonb;
  v_revision integer;
begin
  v_row := private.po_own_editable_observation(p_id);
  if p_answers is null then
    begin
      update public.po_observations set last_position_seconds = coalesce(p_position, last_position_seconds) where id = p_id;
    exception when check_violation then
      raise exception 'invalid observation' using errcode = 'invalid_parameter_value';
    end;
    return v_row.answers_revision;
  end if;
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception 'answers must be an object' using errcode = 'invalid_parameter_value';
  end if;
  if p_revision is distinct from v_row.answers_revision then
    raise exception 'answers were changed elsewhere' using errcode = 'PL002', hint = 'stale';
  end if;
  select m.structure into v_map from public.po_lessons l join public.po_maps m on m.id = l.map_id where l.id = v_row.lesson_id;
  for v_key, v_value in select e.key, e.value from jsonb_each(p_answers) e loop
    if not exists (select 1 from jsonb_array_elements(v_map -> 'sections') sec where sec ->> 'code' = v_key)
       or jsonb_typeof(v_value) <> 'object'
       or (v_value ? 'analysis' and (jsonb_typeof(v_value -> 'analysis') <> 'string' or char_length(v_value ->> 'analysis') > 5000))
       or (v_value ? 'skipped' and jsonb_typeof(v_value -> 'skipped') <> 'boolean')
       or (v_value ? 'indicators' and (jsonb_typeof(v_value -> 'indicators') <> 'object'
         or exists (select 1 from jsonb_each(v_value -> 'indicators') r
                    where jsonb_typeof(r.value) <> 'string' or r.value #>> '{}' not in ('observed', 'partial', 'not_observed', 'not_applicable')))) then
      raise exception 'invalid answers' using errcode = 'invalid_parameter_value';
    end if;
  end loop;
  begin
    update public.po_observations set
      answers = p_answers,
      answers_revision = answers_revision + 1,
      last_position_seconds = coalesce(p_position, last_position_seconds)
    where id = p_id
    returning answers_revision into v_revision;
  exception when check_violation then
    raise exception 'invalid observation' using errcode = 'invalid_parameter_value';
  end;
  return v_revision;
end;
$$;

-- Oxirgi ko'rilgan vaqt — har qanday holatda (topshirilgandan keyin ham videoni qayta ko'rish mumkin).
create function public.po_save_position(p_id uuid, p_position integer) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_position is null or p_position not between 0 and 21600 then
    raise exception 'invalid position' using errcode = 'invalid_parameter_value';
  end if;
  update public.po_observations set last_position_seconds = p_position where id = p_id and student_id = (select auth.uid());
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
end;
$$;

create function private.po_valid_section(p_observation uuid, p_section text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_section is null or exists (
    select 1
    from public.po_observations o
    join public.po_lessons l on l.id = o.lesson_id
    join public.po_maps m on m.id = l.map_id
    cross join lateral jsonb_array_elements(m.structure -> 'sections') s
    where o.id = p_observation and s ->> 'code' = p_section
  );
$$;

revoke all on function private.po_valid_section(uuid, text) from public;

create function public.po_add_note(p_observation uuid, p_at integer, p_body text, p_section text default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.po_own_editable_observation(p_observation);
  if not private.po_valid_section(p_observation, p_section) then
    raise exception 'unknown section' using errcode = 'invalid_parameter_value';
  end if;
  if (select count(*) from public.po_notes where observation_id = p_observation) >= 300 then
    raise exception 'too many notes' using errcode = 'PL002';
  end if;
  begin
    insert into public.po_notes (observation_id, at_seconds, body, section_code)
    values (p_observation, p_at, btrim(coalesce(p_body, '')), p_section)
    returning id into v_id;
  exception when check_violation or not_null_violation then
    raise exception 'invalid note' using errcode = 'invalid_parameter_value';
  end;
  return v_id;
end;
$$;

create function public.po_update_note(p_id uuid, p_at integer, p_body text, p_section text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_observation uuid;
begin
  select observation_id into v_observation from public.po_notes where id = p_id;
  if v_observation is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.po_own_editable_observation(v_observation);
  if not private.po_valid_section(v_observation, p_section) then
    raise exception 'unknown section' using errcode = 'invalid_parameter_value';
  end if;
  begin
    update public.po_notes set at_seconds = p_at, body = btrim(coalesce(p_body, '')), section_code = p_section where id = p_id;
  exception when check_violation or not_null_violation then
    raise exception 'invalid note' using errcode = 'invalid_parameter_value';
  end;
end;
$$;

create function public.po_delete_note(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_observation uuid;
begin
  select observation_id into v_observation from public.po_notes where id = p_id;
  if v_observation is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.po_own_editable_observation(v_observation);
  delete from public.po_notes where id = p_id;
end;
$$;

-- To'ldirilmagan majburiy bo'limlar kodlari (xarita bo'yicha): ko'rsatkichlar baholanmagan, tahlil qisqa yoki dalil
-- (shu bo'limga bog'langan qaydlar) yetarli emas. Bo'sh massiv — topshirish mumkin.
create function private.po_missing_sections(p_observation uuid) returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_obs public.po_observations;
  v_structure jsonb;
  v_section jsonb;
  v_indicator jsonb;
  v_answer jsonb;
  v_code text;
  v_missing text[] := '{}';
  v_ok boolean;
begin
  select * into v_obs from public.po_observations where id = p_observation;
  select m.structure into v_structure from public.po_lessons l join public.po_maps m on m.id = l.map_id where l.id = v_obs.lesson_id;
  if v_structure is null then
    return array['map'];
  end if;
  for v_section in select * from jsonb_array_elements(v_structure -> 'sections') loop
    v_code := v_section ->> 'code';
    v_answer := coalesce(v_obs.answers -> v_code, '{}'::jsonb);
    v_ok := true;
    -- Kuzatuv bo'limidagi bosqich darsda bo'lmagan bo'lsa (talaba belgilaydi): ko'rsatkich va dalil talab qilinmaydi,
    -- lekin nima uchun bo'lmagani va kerak edimi-yo'qmi — kamida 40 belgili asoslash (shared.ts SKIP_REASON_MIN).
    if v_section ->> 'group' = 'observation' and v_answer -> 'skipped' = 'true'::jsonb then
      if char_length(btrim(coalesce(v_answer ->> 'analysis', ''))) < 40 then
        v_missing := v_missing || v_code;
      end if;
      continue;
    end if;
    for v_indicator in select * from jsonb_array_elements(coalesce(v_section -> 'indicators', '[]'::jsonb)) loop
      if coalesce(v_answer -> 'indicators' ->> (v_indicator ->> 'code'), '') not in ('observed', 'partial', 'not_observed', 'not_applicable') then
        v_ok := false;
      end if;
    end loop;
    if coalesce((v_section -> 'analysis' ->> 'required')::boolean, false)
       and char_length(btrim(coalesce(v_answer ->> 'analysis', ''))) < greatest(coalesce((v_section -> 'analysis' ->> 'minChars')::integer, 0), 1) then
      v_ok := false;
    end if;
    if coalesce((v_section -> 'evidence' ->> 'required')::boolean, false)
       and (select count(*) from public.po_notes n where n.observation_id = p_observation and n.section_code = v_code)
           < greatest(coalesce((v_section -> 'evidence' ->> 'min')::integer, 0), 1) then
      v_ok := false;
    end if;
    if not v_ok then
      v_missing := v_missing || v_code;
    end if;
  end loop;
  return v_missing;
end;
$$;

revoke all on function private.po_missing_sections(uuid) from public;

create function public.po_submit_observation(p_id uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_obs public.po_observations;
  v_lesson public.po_lessons;
  v_missing text[];
  v_attempt integer;
  v_id uuid;
begin
  v_obs := private.po_own_editable_observation(p_id);
  select * into v_lesson from public.po_lessons where id = v_obs.lesson_id;
  v_missing := private.po_missing_sections(p_id);
  if cardinality(v_missing) > 0 then
    raise exception 'observation is incomplete' using errcode = 'PL002', hint = array_to_string(v_missing, ',');
  end if;
  select coalesce(max(attempt), 0) + 1 into v_attempt from public.po_submissions where observation_id = p_id;
  if v_attempt > 50 then
    raise exception 'too many attempts' using errcode = 'PL002';
  end if;
  insert into public.po_submissions (observation_id, attempt, map_id, rubric_id, answers, notes)
  values (
    p_id, v_attempt, v_lesson.map_id, v_lesson.rubric_id, v_obs.answers,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'at_seconds', n.at_seconds, 'section_code', n.section_code, 'body', n.body) order by n.at_seconds, n.created_at)
      from public.po_notes n where n.observation_id = p_id
    ), '[]'::jsonb)
  )
  returning id into v_id;
  update public.po_observations set status = 'submitted', submitted_at = now() where id = p_id;
  perform private.audit('po.observation_submitted', 'po_observation', p_id::text, jsonb_build_object('attempt', v_attempt, 'submission_id', v_id));
  return v_id;
end;
$$;

-- Talaba uchun: topshirishdan oldin nima yetishmayapti (o'z kuzatuvi).
create function public.po_observation_missing(p_id uuid) returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.po_observations where id = p_id and student_id = (select auth.uid())) or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return private.po_missing_sections(p_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 10. Baholash: Admin yoki biriktirilgan Expert. Hisob: foiz = Σ vazn × (daraja / 4); natija darajasi — rubrikadagi
--     birinchi band (min kamayish tartibida), foiz ≥ min. Qaytarilganda talaba tahrirlab qayta topshiradi.
-- ---------------------------------------------------------------------------------------------
create function public.po_review_submission(
  p_submission uuid,
  p_scores jsonb,
  p_decision text,
  p_strengths text,
  p_improvements text,
  p_recommendations text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.po_submissions;
  v_obs public.po_observations;
  v_rubric jsonb;
  v_criterion jsonb;
  v_level integer;
  v_percent numeric := 0;
  v_band integer := 0;
  v_index integer := 0;
  v_b jsonb;
  v_id uuid;
begin
  select * into v_sub from public.po_submissions where id = p_submission;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_obs from public.po_observations where id = v_sub.observation_id for update;
  if not private.po_can_review(v_obs.student_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_obs.status <> 'submitted' or v_sub.attempt <> (select max(attempt) from public.po_submissions where observation_id = v_obs.id) then
    raise exception 'submission is not awaiting review' using errcode = 'PL002';
  end if;
  if p_decision not in ('graded', 'returned') or p_scores is null or jsonb_typeof(p_scores) <> 'object' then
    raise exception 'invalid review' using errcode = 'invalid_parameter_value';
  end if;
  select structure into v_rubric from public.po_rubrics where id = v_sub.rubric_id;
  if exists (
    select 1 from jsonb_object_keys(p_scores) k
    where not exists (select 1 from jsonb_array_elements(v_rubric -> 'criteria') c where c ->> 'code' = k)
  ) then
    raise exception 'unknown criteria in scores' using errcode = 'invalid_parameter_value';
  end if;
  for v_criterion in select * from jsonb_array_elements(v_rubric -> 'criteria') loop
    if coalesce(jsonb_typeof(p_scores -> (v_criterion ->> 'code')), '') <> 'number'
       or (p_scores ->> (v_criterion ->> 'code'))::numeric not in (1, 2, 3, 4) then
      raise exception 'every criterion must be scored 1..4' using errcode = 'invalid_parameter_value';
    end if;
    v_level := (p_scores ->> (v_criterion ->> 'code'))::numeric::integer;
    v_percent := v_percent + (v_criterion ->> 'weight')::numeric * v_level / 4;
  end loop;
  v_percent := round(v_percent, 2);
  for v_b in select * from jsonb_array_elements(v_rubric -> 'bands') loop
    if v_percent >= (v_b ->> 'min')::numeric then
      v_band := v_index;
      exit;
    end if;
    v_index := v_index + 1;
  end loop;

  begin
    insert into public.po_reviews (submission_id, reviewer_id, decision, scores, percent, band_index, strengths, improvements, recommendations)
    values (p_submission, (select auth.uid()), p_decision, p_scores, v_percent, v_band,
      nullif(btrim(coalesce(p_strengths, '')), ''), nullif(btrim(coalesce(p_improvements, '')), ''), nullif(btrim(coalesce(p_recommendations, '')), ''))
    returning id into v_id;
  exception when check_violation then
    raise exception 'invalid review' using errcode = 'invalid_parameter_value';
  end;
  update public.po_observations set status = p_decision where id = v_obs.id;
  perform private.audit('po.submission_reviewed', 'po_submission', p_submission::text,
    jsonb_build_object('decision', p_decision, 'percent', v_percent, 'review_id', v_id));
  return v_id;
end;
$$;

-- Baholovchi navbati: o'zi ko'ra oladigan topshirishlar (oxirgi urinish), talaba ism-familiyasi va guruhi bilan
-- (telefon, email va boshqa shaxsiy ma'lumot yo'q — D-64). Kursor bilan sahifalanadi (cheklangan sondagi qatorlar
-- eski ishlarni yashirmasin):
-- * `waiting` — baholash kutilayotgan ishlar, eng eskisi birinchi; kursor — oxirgi ko'rsatilgan (submitted_at, id) dan keyin;
-- * `done` — ko'rib chiqilganlar (baholangan va qaytarilgan), eng yangisi birinchi; kursor — undan oldin.
-- Har bir kuzatuvning faqat oxirgi urinishi. Ruxsat — po_can_review (Admin yoki biriktirilgan Expert, o'zinikini emas).
create function public.po_review_queue(p_kind text, p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 50)
returns table (
  submission_id uuid,
  observation_id uuid,
  lesson_id uuid,
  lesson_title text,
  student_first_name text,
  student_last_name text,
  student_group text,
  attempt integer,
  status text,
  submitted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  -- private.po_can_review bilan bir xil qoida; Admin huquqi va joriy foydalanuvchi bir marta hisoblanadi.
  v_uid uuid := (select auth.uid());
  v_admin boolean := private.has_permission('assessments.grade', 'all');
begin
  if p_kind is null or p_kind not in ('waiting', 'done') or ((p_cursor_at is null) <> (p_cursor_id is null)) then
    raise exception 'invalid queue request' using errcode = 'invalid_parameter_value';
  end if;
  return query
  select s.id, o.id, l.id, l.title, p.first_name, p.last_name, p.group_name, s.attempt, o.status, s.submitted_at
  from public.po_observations o
  join public.po_submissions s on s.observation_id = o.id and s.attempt = (select max(x.attempt) from public.po_submissions x where x.observation_id = o.id)
  join public.po_lessons l on l.id = o.lesson_id
  join public.profiles p on p.id = o.student_id
  where o.student_id is distinct from v_uid
    and (v_admin or private.is_assigned_expert(o.student_id, 'pedagogical_observation'))
    and case when p_kind = 'waiting' then o.status = 'submitted' else o.status in ('graded', 'returned') end
    and (p_cursor_at is null
      or (p_kind = 'waiting' and (s.submitted_at, s.id) > (p_cursor_at, p_cursor_id))
      or (p_kind = 'done' and (s.submitted_at, s.id) < (p_cursor_at, p_cursor_id)))
  order by
    case when p_kind = 'waiting' then s.submitted_at end asc,
    case when p_kind = 'waiting' then s.id end asc,
    case when p_kind = 'done' then s.submitted_at end desc,
    case when p_kind = 'done' then s.id end desc
  limit v_limit;
end;
$$;

-- Navbatdagi ishlar soni (sarlavha uchun; sahifalashdan qat'i nazar to'liq son).
create function public.po_review_counts()
returns table (waiting integer, done integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- private.po_can_review bilan bir xil qoida; Admin huquqi va joriy foydalanuvchi bir marta hisoblanadi.
  v_uid uuid := (select auth.uid());
  v_admin boolean := private.has_permission('assessments.grade', 'all');
begin
  return query
  select (count(*) filter (where o.status = 'submitted'))::integer, (count(*) filter (where o.status in ('graded', 'returned')))::integer
  from public.po_observations o
  where o.status in ('submitted', 'graded', 'returned')
    and o.student_id is distinct from v_uid
    and (v_admin or private.is_assigned_expert(o.student_id, 'pedagogical_observation'));
end;
$$;

-- Bitta topshirish egasining ismi va guruhi (baholash sahifasi uchun; navbat chegarasidan mustaqil). Ruxsat — po_can_review.
create function public.po_submission_student(p_submission uuid)
returns table (first_name text, last_name text, group_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.first_name, p.last_name, p.group_name
  from public.po_submissions s
  join public.po_observations o on o.id = s.observation_id
  join public.profiles p on p.id = o.student_id
  where s.id = p_submission and private.po_can_review(o.student_id);
$$;

-- Bog'lanmagan (yetim) fayllar (TD-7): Storage'da bor, lekin hech bir darsning joriy videosi yoki muqovasi emas —
-- biriktirish xato berib, faylni o'chirish ham muvaffaqiyatsiz bo'lgan holatlar. Faqat Admin. Yangi fayllar
-- (`p_min_age_hours` dan yosh) ko'rsatilmaydi: yuklash va biriktirish orasidagi oraliqqa tegilmasin. Faqat o'qish.
create function public.po_media_orphans(p_min_age_hours integer default 24)
returns table (name text, size_bytes bigint, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return query
    select o.name, coalesce((o.metadata ->> 'size')::bigint, 0), o.created_at
    from storage.objects o
    where o.bucket_id = 'observation-media'
      and o.created_at < now() - make_interval(hours => greatest(1, least(coalesce(p_min_age_hours, 24), 8760)))
      and not exists (select 1 from public.po_lessons l where l.video_path = o.name or l.poster_path = o.name)
    order by o.created_at, o.name
    limit 1000;
end;
$$;

-- Yetim fayllarni tozalashdan oldin (Admin tugmasi, avtomatik emas): har bir nom SHU PAYTDA qayta tekshiriladi —
-- faqat hozir ham bog'lanmagan va 24 soatdan eski fayllar qaytadi; server faqat shularni Storage API orqali (Admin
-- seansi bilan) o'chiradi. Audit jurnaliga yoziladi.
create function public.po_record_media_cleanup(p_names text[]) returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_names text[];
begin
  if not private.po_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_names is null or cardinality(p_names) > 1000 then
    raise exception 'invalid list' using errcode = 'invalid_parameter_value';
  end if;
  select coalesce(array_agg(o.name order by o.name), '{}') into v_names
  from public.po_media_orphans(24) o
  where o.name = any (p_names);
  perform private.audit('po.media_cleanup', 'storage', 'observation-media',
    jsonb_build_object('requested', cardinality(p_names), 'verified', cardinality(v_names)));
  return v_names;
end;
$$;

-- Statistika (Admin va modul Experti): darslar, kuzatuvlar holati, o'rtacha foiz. Faqat yig'ma sonlar.
create function public.po_statistics() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (private.po_can_manage() or private.po_is_module_expert()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return jsonb_build_object(
    'lessons_published', (select count(*) from public.po_lessons where status = 'published'),
    'lessons_draft', (select count(*) from public.po_lessons where status = 'draft'),
    -- Expert — faqat o'zi baholay oladigan talabalar bo'yicha; Admin — hammasi.
    'observations_in_progress', (select count(*) from public.po_observations o where status = 'in_progress' and (private.po_can_manage() or private.po_can_review(o.student_id))),
    'observations_submitted', (select count(*) from public.po_observations o where status = 'submitted' and (private.po_can_manage() or private.po_can_review(o.student_id))),
    'observations_returned', (select count(*) from public.po_observations o where status = 'returned' and (private.po_can_manage() or private.po_can_review(o.student_id))),
    'observations_graded', (select count(*) from public.po_observations o where status = 'graded' and (private.po_can_manage() or private.po_can_review(o.student_id))),
    'average_percent', (
      select round(avg(r.percent), 1)
      from public.po_reviews r
      join public.po_submissions s on s.id = r.submission_id
      join public.po_observations o on o.id = s.observation_id
      where r.decision = 'graded' and (private.po_can_manage() or private.po_can_review(o.student_id))
        and r.created_at = (select max(x.created_at) from public.po_reviews x where x.submission_id = r.submission_id)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 11. Huquqlar: funksiyalar faqat kirgan foydalanuvchiga; ichki tekshiruvlar yuqorida.
-- ---------------------------------------------------------------------------------------------
revoke all on function public.po_create_map_version(text, jsonb, jsonb) from public;
revoke all on function public.po_update_map_draft(uuid, jsonb, jsonb) from public;
revoke all on function public.po_create_rubric_version(text, jsonb, jsonb) from public;
revoke all on function public.po_update_rubric_draft(uuid, jsonb, jsonb) from public;
revoke all on function public.po_set_map_status(uuid, text, text) from public;
revoke all on function public.po_set_rubric_status(uuid, text, text) from public;
revoke all on function public.po_save_lesson(uuid, text, text, integer, text, text, text, text, text, uuid, uuid, integer) from public;
revoke all on function public.po_attach_lesson_media(uuid, text, text, bigint, integer) from public;
revoke all on function public.po_set_lesson_consent(uuid, boolean) from public;
revoke all on function public.po_set_lesson_status(uuid, text) from public;
revoke all on function public.po_start_observation(uuid) from public;
revoke all on function public.po_save_observation(uuid, jsonb, integer, integer) from public;
revoke all on function public.po_save_position(uuid, integer) from public;
revoke all on function public.po_add_note(uuid, integer, text, text) from public;
revoke all on function public.po_update_note(uuid, integer, text, text) from public;
revoke all on function public.po_delete_note(uuid) from public;
revoke all on function public.po_submit_observation(uuid) from public;
revoke all on function public.po_observation_missing(uuid) from public;
revoke all on function public.po_review_submission(uuid, jsonb, text, text, text, text) from public;
revoke all on function public.po_review_queue(text, timestamptz, uuid, integer) from public;
revoke all on function public.po_review_counts() from public;
revoke all on function public.po_set_lesson_minors(uuid, boolean) from public;
revoke all on function public.po_submission_student(uuid) from public;
revoke all on function public.po_statistics() from public;
revoke all on function public.po_media_orphans(integer) from public;
revoke all on function public.po_record_media_cleanup(text[]) from public;

grant execute on function public.po_create_map_version(text, jsonb, jsonb) to authenticated;
grant execute on function public.po_update_map_draft(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.po_create_rubric_version(text, jsonb, jsonb) to authenticated;
grant execute on function public.po_update_rubric_draft(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.po_set_map_status(uuid, text, text) to authenticated;
grant execute on function public.po_set_rubric_status(uuid, text, text) to authenticated;
grant execute on function public.po_save_lesson(uuid, text, text, integer, text, text, text, text, text, uuid, uuid, integer) to authenticated;
grant execute on function public.po_attach_lesson_media(uuid, text, text, bigint, integer) to authenticated;
grant execute on function public.po_set_lesson_consent(uuid, boolean) to authenticated;
grant execute on function public.po_set_lesson_status(uuid, text) to authenticated;
grant execute on function public.po_start_observation(uuid) to authenticated;
grant execute on function public.po_save_observation(uuid, jsonb, integer, integer) to authenticated;
grant execute on function public.po_save_position(uuid, integer) to authenticated;
grant execute on function public.po_add_note(uuid, integer, text, text) to authenticated;
grant execute on function public.po_update_note(uuid, integer, text, text) to authenticated;
grant execute on function public.po_delete_note(uuid) to authenticated;
grant execute on function public.po_submit_observation(uuid) to authenticated;
grant execute on function public.po_observation_missing(uuid) to authenticated;
grant execute on function public.po_review_submission(uuid, jsonb, text, text, text, text) to authenticated;
grant execute on function public.po_review_queue(text, timestamptz, uuid, integer) to authenticated;
grant execute on function public.po_review_counts() to authenticated;
grant execute on function public.po_set_lesson_minors(uuid, boolean) to authenticated;
grant execute on function public.po_submission_student(uuid) to authenticated;
grant execute on function public.po_statistics() to authenticated;
grant execute on function public.po_media_orphans(integer) to authenticated;
grant execute on function public.po_record_media_cleanup(text[]) to authenticated;
