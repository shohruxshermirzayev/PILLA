-- I moduli — Fanlararo integratsiya (integratsiyalashgan darslar). Konseptual yondashuv: innovatsion va
-- integratsion yondashuv. Birinchi versiya AI'siz (D-63): talaba integratsiyalashgan dars rejasini o'zi tuzadi,
-- Admin yoki modulga biriktirilgan Expert ko'rib chiqadi (tasdiqlaydi yoki izoh bilan qaytaradi).
-- Baholash rubrikasi mijoz yoki vakolatli mutaxassis tasdiqlamaguncha yo'q (D-63): ko'rib chiqish — qaror va izoh.
--
-- Kodlar o'zgarmaydi: baza `innovative_lessons`, interfeys `integration`. Jadval prefiksi `il_` (COORDINATOR-AUDIT 10,
-- taklif). Yozish faqat funksiyalar orqali, har biri auditda. Fayl saqlash yo'q: materiallar — nom, havola, izoh.
--
-- Holatlar: draft → submitted → (returned → submitted)* → approved. Muallif faqat draft va returned holatida
-- tahrirlaydi; draft holatida o'chira oladi. Tasdiqlangan reja o'zgarmaydi.

-- ---------------------------------------------------------------------------------------------
-- 1. Ma'lumotnomalar va tekshiruv yordamchilari.
-- ---------------------------------------------------------------------------------------------
create function private.il_subjects() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'mother_tongue', 'reading', 'mathematics', 'natural_science', 'world_around', 'upbringing', 'fine_arts',
    'music', 'technology', 'physical_education', 'foreign_language', 'informatics', 'history', 'geography'
  ]::text[];
$$;

create function private.il_methods() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'brainstorming', 'cluster', 'venn_diagram', 'insert', 'role_play', 'didactic_game', 'project',
    'problem_situation', 'case_study', 'pair_work', 'group_work', 'experiment', 'discussion', 'demonstration'
  ]::text[];
$$;

-- Matn: bo'sh joylardan tozalangan uzunligi chegarada.
create function private.il_text_ok(p_value text, p_min integer, p_max integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and char_length(btrim(p_value)) between p_min and p_max and char_length(p_value) <= p_max * 2;
$$;

-- Bosqichlar: 0–12 ta; har biri {title 1–200, minutes 1–90, activities ≤2000, methods: ro'yxatdagi kodlar, ≤6}.
create function private.il_stages_valid(p_stages jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_stage jsonb;
  v_minutes numeric;
begin
  if p_stages is null or jsonb_typeof(p_stages) <> 'array' or jsonb_array_length(p_stages) > 12 then
    return false;
  end if;
  for v_stage in select value from jsonb_array_elements(p_stages) loop
    if jsonb_typeof(v_stage) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_stage) k where k not in ('title', 'minutes', 'activities', 'methods')) then
      return false;
    end if;
    if jsonb_typeof(v_stage -> 'title') <> 'string' or not private.il_text_ok(v_stage ->> 'title', 1, 200) then
      return false;
    end if;
    if jsonb_typeof(v_stage -> 'minutes') <> 'number' then
      return false;
    end if;
    v_minutes := (v_stage ->> 'minutes')::numeric;
    if v_minutes <> trunc(v_minutes) or v_minutes < 1 or v_minutes > 90 then
      return false;
    end if;
    if jsonb_typeof(coalesce(v_stage -> 'activities', '""'::jsonb)) <> 'string'
       or char_length(coalesce(v_stage ->> 'activities', '')) > 2000 then
      return false;
    end if;
    if jsonb_typeof(coalesce(v_stage -> 'methods', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(v_stage -> 'methods', '[]'::jsonb)) > 6
       or exists (
         select 1 from jsonb_array_elements(coalesce(v_stage -> 'methods', '[]'::jsonb)) m
         where jsonb_typeof(m) <> 'string' or not ((m #>> '{}') = any (private.il_methods()))
       ) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Materiallar: 0–20 ta; har biri {title 1–200, url (ixtiyoriy, http/https, ≤500), note ≤1000}.
create function private.il_materials_valid(p_materials jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if p_materials is null or jsonb_typeof(p_materials) <> 'array' or jsonb_array_length(p_materials) > 20 then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_materials) loop
    if jsonb_typeof(v_item) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_item) k where k not in ('title', 'url', 'note')) then
      return false;
    end if;
    if jsonb_typeof(v_item -> 'title') <> 'string' or not private.il_text_ok(v_item ->> 'title', 1, 200) then
      return false;
    end if;
    if v_item ? 'url' and v_item -> 'url' <> 'null'::jsonb and (
         jsonb_typeof(v_item -> 'url') <> 'string'
         or char_length(v_item ->> 'url') > 500
         or (v_item ->> 'url') !~ '^https?://[^\s<>"]+$'
       ) then
      return false;
    end if;
    if jsonb_typeof(coalesce(v_item -> 'note', '""'::jsonb)) <> 'string' or char_length(coalesce(v_item ->> 'note', '')) > 1000 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Fanlar: 2–5 ta, ro'yxatdagi kodlar, takrorsiz (integratsiya — kamida ikki fan).
create function private.il_subjects_valid(p_subjects text[]) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_subjects is not null
    and cardinality(p_subjects) between 2 and 5
    and p_subjects <@ private.il_subjects()
    and cardinality(p_subjects) = (select count(distinct s) from unnest(p_subjects) s);
$$;

-- Kompetensiyalar: 0–12 ta erkin matn (rasmiy ro'yxat o'ylab topilmaydi), har biri 1–200 belgi.
create function private.il_competencies_valid(p_items text[]) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_items is not null
    and cardinality(p_items) <= 12
    and not exists (select 1 from unnest(p_items) c where not private.il_text_ok(c, 1, 200));
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Ruxsat yordamchilari.
-- ---------------------------------------------------------------------------------------------
-- Ko'rib chiqish: Admin (barcha) yoki shu muallifga shu modul bo'yicha biriktirilgan Expert (D-64). O'z ishi emas.
create function private.il_can_review(p_author uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_author is distinct from (select auth.uid())
    and (private.has_permission('assessments.grade', 'all') or private.is_assigned_expert(p_author, 'innovative_lessons'));
$$;

revoke all on function private.il_subjects() from public;
revoke all on function private.il_methods() from public;
revoke all on function private.il_text_ok(text, integer, integer) from public;
revoke all on function private.il_stages_valid(jsonb) from public;
revoke all on function private.il_materials_valid(jsonb) from public;
revoke all on function private.il_subjects_valid(text[]) from public;
revoke all on function private.il_competencies_valid(text[]) from public;
revoke all on function private.il_can_review(uuid) from public;
grant execute on function private.il_can_review(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Jadval.
-- ---------------------------------------------------------------------------------------------
create table public.il_lessons (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id),
  title text not null,
  grade smallint not null,
  subjects text[] not null,
  topic text not null default '',
  objective text not null default '',
  competencies text[] not null default '{}',
  stages jsonb not null default '[]'::jsonb,
  materials jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  review_comment text,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint il_lessons_title check (private.il_text_ok(title, 3, 200)),
  constraint il_lessons_grade check (grade between 1 and 11),
  constraint il_lessons_subjects check (private.il_subjects_valid(subjects)),
  constraint il_lessons_topic check (char_length(topic) <= 300),
  constraint il_lessons_objective check (char_length(objective) <= 2000),
  constraint il_lessons_competencies check (private.il_competencies_valid(competencies)),
  constraint il_lessons_stages check (private.il_stages_valid(stages)),
  constraint il_lessons_materials check (private.il_materials_valid(materials)),
  constraint il_lessons_status check (status in ('draft', 'submitted', 'returned', 'approved')),
  constraint il_lessons_review_comment check (review_comment is null or char_length(review_comment) <= 2000),
  constraint il_lessons_submitted check ((status = 'draft') = (submitted_at is null)),
  constraint il_lessons_not_self_reviewed check (reviewed_by is distinct from author_id),
  constraint il_lessons_revision check (revision >= 0)
);

comment on table public.il_lessons is
  'I moduli: talabaning integratsiyalashgan dars rejasi (fanlar, maqsad, kompetensiyalar, bosqichlar, metodlar, materiallar) va ko''rib chiqish natijasi.';

create index il_lessons_author_idx on public.il_lessons (author_id, updated_at desc);
create index il_lessons_queue_idx on public.il_lessons (submitted_at, id) where status = 'submitted';

alter table public.il_lessons enable row level security;

create policy il_lessons_select_own on public.il_lessons
  for select to authenticated
  using (author_id = (select auth.uid()) and (select private.is_active()));

create policy il_lessons_select_reviewer on public.il_lessons
  for select to authenticated
  using (status <> 'draft' and private.il_can_review(author_id));

revoke all on public.il_lessons from anon, authenticated;
grant select on public.il_lessons to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Yozuvchi funksiyalar. Xato kodlari: PL001 — topilmadi yoki ruxsat yo'q (bir xil javob), PL002 — holat mos
-- emas (hint `stale` — boshqa oynada o'zgartirilgan), 22023 — noto'g'ri qiymat (hint — maydon nomi).
-- ---------------------------------------------------------------------------------------------
create function public.il_save_lesson(
  p_id uuid,
  p_revision integer,
  p_title text,
  p_grade integer,
  p_subjects text[],
  p_topic text,
  p_objective text,
  p_competencies text[],
  p_stages jsonb,
  p_materials jsonb
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_row public.il_lessons;
  v_subjects text[] := coalesce(p_subjects, '{}');
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Aniq maydon xatosi (jadval cheklovi bilan bir xil qoidalar).
  if not private.il_text_ok(p_title, 3, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if p_grade is null or p_grade not between 1 and 11 then raise exception 'invalid' using errcode = '22023', hint = 'grade'; end if;
  if not private.il_subjects_valid(v_subjects) then
    raise exception 'invalid' using errcode = '22023', hint = 'subjects';
  end if;
  if char_length(coalesce(p_topic, '')) > 300 then raise exception 'invalid' using errcode = '22023', hint = 'topic'; end if;
  if char_length(coalesce(p_objective, '')) > 2000 then raise exception 'invalid' using errcode = '22023', hint = 'objective'; end if;
  if not private.il_competencies_valid(coalesce(p_competencies, '{}')) then raise exception 'invalid' using errcode = '22023', hint = 'competencies'; end if;
  if not private.il_stages_valid(coalesce(p_stages, '[]'::jsonb)) then raise exception 'invalid' using errcode = '22023', hint = 'stages'; end if;
  if not private.il_materials_valid(coalesce(p_materials, '[]'::jsonb)) then raise exception 'invalid' using errcode = '22023', hint = 'materials'; end if;

  if p_id is null then
    insert into public.il_lessons (author_id, title, grade, subjects, topic, objective, competencies, stages, materials)
    values (v_user, btrim(p_title), p_grade, v_subjects, coalesce(btrim(p_topic), ''), coalesce(btrim(p_objective), ''),
            coalesce(p_competencies, '{}'), coalesce(p_stages, '[]'::jsonb), coalesce(p_materials, '[]'::jsonb))
    returning * into v_row;
    perform private.audit('integration.lesson_created', 'il_lesson', v_row.id::text, jsonb_build_object('subjects', v_subjects));
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.il_lessons l where l.id = p_id and l.author_id = v_user for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status not in ('draft', 'returned') then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  if p_revision is distinct from v_row.revision then
    raise exception 'stale' using errcode = 'PL002', hint = 'stale';
  end if;
  update public.il_lessons l
     set title = btrim(p_title), grade = p_grade, subjects = v_subjects, topic = coalesce(btrim(p_topic), ''),
         objective = coalesce(btrim(p_objective), ''), competencies = coalesce(p_competencies, '{}'),
         stages = coalesce(p_stages, '[]'::jsonb), materials = coalesce(p_materials, '[]'::jsonb),
         revision = l.revision + 1, updated_at = now()
   where l.id = p_id
   returning * into v_row;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Topshirish: maqsad yozilgan va kamida bitta bosqich bo'lishi shart.
create function public.il_submit_lesson(p_id uuid, p_revision integer) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.il_lessons;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.il_lessons l where l.id = p_id and l.author_id = v_user for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status not in ('draft', 'returned') then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  if p_revision is distinct from v_row.revision then
    raise exception 'stale' using errcode = 'PL002', hint = 'stale';
  end if;
  if char_length(btrim(v_row.objective)) < 10 then
    raise exception 'incomplete' using errcode = '22023', hint = 'objective';
  end if;
  if jsonb_array_length(v_row.stages) = 0 then
    raise exception 'incomplete' using errcode = '22023', hint = 'stages';
  end if;
  update public.il_lessons l
     set status = 'submitted', submitted_at = now(), revision = l.revision + 1, updated_at = now()
   where l.id = p_id
   returning * into v_row;
  perform private.audit('integration.lesson_submitted', 'il_lesson', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  return v_row.revision;
end;
$$;

-- Qoralamani o'chirish (faqat muallif, faqat draft — hali hech kim ko'rmagan).
create function public.il_delete_lesson(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_status text;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select l.status into v_status from public.il_lessons l where l.id = p_id and l.author_id = v_user for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status <> 'draft' then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.il_lessons l where l.id = p_id;
  perform private.audit('integration.lesson_deleted', 'il_lesson', p_id::text, '{}'::jsonb);
end;
$$;

-- Ko'rib chiqish: tasdiqlash yoki qaytarish (qaytarishda izoh majburiy, 10–2000 belgi).
create function public.il_review_lesson(p_id uuid, p_decision text, p_comment text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.il_lessons;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
begin
  if v_user is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.il_lessons l where l.id = p_id for update;
  if not found or not private.il_can_review(v_row.author_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  if p_decision not in ('approved', 'returned') then
    raise exception 'invalid' using errcode = '22023', hint = 'decision';
  end if;
  if (p_decision = 'returned' and (v_comment is null or char_length(v_comment) < 10)) or char_length(coalesce(v_comment, '')) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'comment';
  end if;
  update public.il_lessons l
     set status = p_decision, reviewed_by = v_user, reviewed_at = now(), review_comment = v_comment,
         revision = l.revision + 1, updated_at = now()
   where l.id = p_id;
  perform private.audit('integration.lesson_reviewed', 'il_lesson', p_id::text,
    jsonb_build_object('decision', p_decision, 'author_id', v_row.author_id));
end;
$$;

revoke all on function public.il_save_lesson(uuid, integer, text, integer, text[], text, text, text[], jsonb, jsonb) from public;
revoke all on function public.il_submit_lesson(uuid, integer) from public;
revoke all on function public.il_delete_lesson(uuid) from public;
revoke all on function public.il_review_lesson(uuid, text, text) from public;
grant execute on function public.il_save_lesson(uuid, integer, text, integer, text[], text, text, text[], jsonb, jsonb) to authenticated;
grant execute on function public.il_submit_lesson(uuid, integer) to authenticated;
grant execute on function public.il_delete_lesson(uuid) to authenticated;
grant execute on function public.il_review_lesson(uuid, text, text) to authenticated;
