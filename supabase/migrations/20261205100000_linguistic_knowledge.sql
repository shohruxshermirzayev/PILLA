-- L moduli — Lingvistik bilimlarni mustahkamlash (docs/MODULE_SPECIFICATIONS.md, L; 3-faza qismi, imtihon
-- simulyatorisiz — ticket 09 qarori kutilmoqda). Birinchi versiya (L-1, egasi tanlovi 2026-12-04):
--   * 8 bo'lim: fonetika, leksikologiya, morfemika, so'z yasalishi, morfologiya, sintaksis, imlo, punktuatsiya;
--   * ma'ruzalar va mashqlar — Admin va modulga biriktirilgan Expert qoralama tayyorlaydi, nashrni Admin qiladi (D-62);
--   * mashq manbai belgisi (rasmiy ochiq material, litsenziyali, ekspert yozgan, AI yaratgan). AI yoki ekspert savoli
--     hech qachon «rasmiy» deb belgilanmaydi — `official_open` faqat manba havolasi bilan;
--   * talaba mashqi: javobdan keyin to'g'ri javob va izoh; shaxsiy xatolar daftari; bo'lim bo'yicha o'zlashtirish.
-- Kontent o'ylab topilmaydi (B-11): migratsiyada seed yo'q, Admin/Expert kiritguncha bo'sh.
--
-- Kodlar: baza `linguistic_knowledge`, interfeys `linguistics`, jadval prefiksi `lg_`. Yozish faqat funksiyalar orqali,
-- har biri auditda. To'g'ri javoblar alohida jadvalda (`lg_exercise_keys`) — API rollarida unga hech qanday huquq yo'q:
-- talaba kalitni faqat o'zi javob bergach `lg_answer` natijasida ko'radi.
--
-- Holatlar (ma'ruza va mashq): draft → published → (draft | archived); archived → draft. Tahrirlash faqat draft'da;
-- draft'ni o'chirish mumkin (hech qachon nashr qilinmagan bo'lsa). Nashr va holat o'zgarishi — faqat Admin.

-- ---------------------------------------------------------------------------------------------
-- 1. Ma'lumotnomalar va ruxsat yordamchilari.
-- ---------------------------------------------------------------------------------------------
create function private.lg_sections() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['phonetics', 'lexicology', 'morphemics', 'word_formation', 'morphology', 'syntax', 'orthography', 'punctuation']::text[];
$$;

create function private.lg_source_types() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['official_open', 'licensed', 'expert', 'ai']::text[];
$$;

-- Kontentni nashr qilish va holatini o'zgartirish: faqat Admin.
create function private.lg_can_manage() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('content.manage', 'all');
$$;

-- Qoralama tayyorlash: Admin yoki L moduliga biriktirilgan Expert (D-62).
create function private.lg_can_edit() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.lg_can_manage()
    or (
      private.has_permission('assessments.grade', 'assigned')
      and exists (
        select 1 from public.expert_assignments a
        where a.expert_id = (select auth.uid()) and a.revoked_at is null and a.module_code = 'linguistic_knowledge'
      )
    );
$$;

-- Matnli javobni solishtirish uchun: kichik harf, bo'shliqlar bitta, tutuq/apostrof belgilari bir xil.
create function private.lg_normalize(p_value text) returns text
language sql
immutable
set search_path = ''
as $$
  select lower(regexp_replace(btrim(translate(coalesce(p_value, ''), 'ʻʼ‘’`´', repeat(chr(39), 6))), '\s+', ' ', 'g'));
$$;

-- Mashq variantlari: 2–8 ta bo'sh bo'lmagan satr (≤ 300 belgi); matnli mashqda — bo'sh massiv.
create function private.lg_options_valid(p_kind text, p_options jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if p_options is null or jsonb_typeof(p_options) <> 'array' then
    return false;
  end if;
  if p_kind = 'text' then
    return jsonb_array_length(p_options) = 0;
  end if;
  if jsonb_array_length(p_options) not between 2 and 8 then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 300 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- To'g'ri javob variantlarga mos: single — bitta indeks; multiple — kamida bitta, takrorsiz, o'sish tartibida;
-- text — 1–10 ta qabul qilinadigan javob (har biri 1–200 belgi).
create function private.lg_answer_key_valid(p_kind text, p_options jsonb, p_key jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_count integer := coalesce(jsonb_array_length(p_options), 0);
  v_item jsonb;
  v_prev integer := -1;
  v_index integer;
begin
  if p_key is null then
    return false;
  end if;
  if p_kind = 'single' then
    return jsonb_typeof(p_key) = 'number' and (p_key #>> '{}')::numeric = trunc((p_key #>> '{}')::numeric)
      and (p_key #>> '{}')::integer between 0 and v_count - 1;
  end if;
  if jsonb_typeof(p_key) <> 'array' or jsonb_array_length(p_key) = 0 then
    return false;
  end if;
  if p_kind = 'multiple' then
    for v_item in select value from jsonb_array_elements(p_key) loop
      if jsonb_typeof(v_item) <> 'number' then
        return false;
      end if;
      v_index := (v_item #>> '{}')::integer;
      if v_index <= v_prev or v_index >= v_count then
        return false;
      end if;
      v_prev := v_index;
    end loop;
    return true;
  end if;
  if p_kind = 'text' then
    if jsonb_array_length(p_key) > 10 then
      return false;
    end if;
    for v_item in select value from jsonb_array_elements(p_key) loop
      if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 200 then
        return false;
      end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

revoke all on function private.lg_sections() from public;
revoke all on function private.lg_source_types() from public;
revoke all on function private.lg_can_manage() from public;
revoke all on function private.lg_can_edit() from public;
revoke all on function private.lg_normalize(text) from public;
revoke all on function private.lg_options_valid(text, jsonb) from public;
revoke all on function private.lg_answer_key_valid(text, jsonb, jsonb) from public;
grant execute on function private.lg_can_edit() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Jadvallar.
-- ---------------------------------------------------------------------------------------------
create table public.lg_lectures (
  id uuid primary key default gen_random_uuid(),
  section text not null,
  title text not null,
  body text not null,
  position integer not null default 0,
  status text not null default 'draft',
  revision integer not null default 0,
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  first_published_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lg_lectures_section check (section = any (private.lg_sections())),
  constraint lg_lectures_title check (char_length(btrim(title)) between 3 and 200),
  constraint lg_lectures_body check (char_length(btrim(body)) between 1 and 50000),
  constraint lg_lectures_position check (position between 0 and 999),
  constraint lg_lectures_status check (status in ('draft', 'published', 'archived')),
  constraint lg_lectures_revision check (revision >= 0)
);

create table public.lg_exercises (
  id uuid primary key default gen_random_uuid(),
  section text not null,
  kind text not null,
  prompt text not null,
  options jsonb not null default '[]'::jsonb,
  explanation text not null default '',
  difficulty smallint not null default 1,
  source_type text not null,
  source_ref text not null default '',
  status text not null default 'draft',
  revision integer not null default 0,
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  first_published_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lg_exercises_section check (section = any (private.lg_sections())),
  constraint lg_exercises_kind check (kind in ('single', 'multiple', 'text')),
  constraint lg_exercises_prompt check (char_length(btrim(prompt)) between 3 and 2000),
  constraint lg_exercises_options check (private.lg_options_valid(kind, options)),
  constraint lg_exercises_explanation check (char_length(explanation) <= 2000),
  constraint lg_exercises_difficulty check (difficulty between 1 and 3),
  constraint lg_exercises_source_type check (source_type = any (private.lg_source_types())),
  constraint lg_exercises_source_ref check (char_length(source_ref) <= 300),
  -- Rasmiy ochiq material va litsenziyali manba — manba ko'rsatilmasa saqlanmaydi.
  constraint lg_exercises_source_required check (source_type not in ('official_open', 'licensed') or char_length(btrim(source_ref)) >= 3),
  constraint lg_exercises_status check (status in ('draft', 'published', 'archived')),
  constraint lg_exercises_revision check (revision >= 0)
);

-- To'g'ri javoblar: API rollariga hech qanday huquq yo'q (kalit faqat funksiyalar orqali).
create table public.lg_exercise_keys (
  exercise_id uuid primary key references public.lg_exercises (id) on delete cascade,
  answer jsonb not null
);

create table public.lg_attempts (
  id uuid primary key default gen_random_uuid(),
  -- Tartib raqami: «oxirgi javob» aniqlanadi (bir tranzaksiyadagi created_at bir xil bo'lishi mumkin).
  seq bigint generated always as identity,
  exercise_id uuid not null references public.lg_exercises (id) on delete cascade,
  student_id uuid not null references public.profiles (id),
  answer jsonb not null,
  correct boolean not null,
  created_at timestamptz not null default now(),
  constraint lg_attempts_answer_size check (octet_length(answer::text) <= 2000)
);

comment on table public.lg_lectures is 'L moduli: bo''lim ma''ruzasi (Admin/Expert qoralama, Admin nashr).';
comment on table public.lg_exercises is 'L moduli: mashq (variantlar, izoh, qiyinlik, manba belgisi). To''g''ri javob lg_exercise_keys da.';
comment on table public.lg_exercise_keys is 'L moduli: mashqning to''g''ri javobi. API rollariga yopiq; faqat funksiyalar orqali.';
comment on table public.lg_attempts is 'L moduli: talabaning mashqqa javobi (xatolar daftari va o''zlashtirish manbai).';

create index lg_lectures_section_idx on public.lg_lectures (section, position, created_at);
create index lg_exercises_section_idx on public.lg_exercises (section, status, created_at);
create index lg_attempts_student_idx on public.lg_attempts (student_id, exercise_id, seq desc);

alter table public.lg_lectures enable row level security;
alter table public.lg_exercises enable row level security;
alter table public.lg_exercise_keys enable row level security;
alter table public.lg_attempts enable row level security;

create policy lg_lectures_select on public.lg_lectures for select to authenticated
  using ((status = 'published' and (select private.is_active())) or (select private.lg_can_edit()));
create policy lg_exercises_select on public.lg_exercises for select to authenticated
  using ((status = 'published' and (select private.is_active())) or (select private.lg_can_edit()));
create policy lg_attempts_select_own on public.lg_attempts for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_active()));

revoke all on public.lg_lectures, public.lg_exercises, public.lg_exercise_keys, public.lg_attempts from anon, authenticated;
grant select on public.lg_lectures, public.lg_exercises, public.lg_attempts to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Yozuvchi funksiyalar. Xato kodlari: PL001 — topilmadi yoki ruxsat yo'q (bir xil javob), PL002 — holat mos
-- emas (hint `stale` — boshqa oynada o'zgartirilgan), 22023 — noto'g'ri qiymat (hint — maydon nomi).
-- ---------------------------------------------------------------------------------------------
create function public.lg_save_lecture(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_title text,
  p_body text,
  p_position integer
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_lectures;
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 50000 then
    raise exception 'invalid' using errcode = '22023', hint = 'body';
  end if;
  if coalesce(p_position, 0) not between 0 and 999 then
    raise exception 'invalid' using errcode = '22023', hint = 'position';
  end if;
  if p_id is null then
    insert into public.lg_lectures (section, title, body, position, created_by, updated_by)
    values (p_section, btrim(p_title), btrim(p_body), coalesce(p_position, 0), v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.lecture_created', 'lg_lecture', v_row.id::text, jsonb_build_object('section', p_section));
  else
    select * into v_row from public.lg_lectures l where l.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_lectures l
       set section = p_section, title = btrim(p_title), body = btrim(p_body), position = coalesce(p_position, 0),
           updated_by = v_user, revision = l.revision + 1, updated_at = now()
     where l.id = p_id
     returning * into v_row;
    perform private.audit('linguistics.lecture_updated', 'lg_lecture', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Holat: draft → published, published → draft | archived, archived → draft. Faqat Admin.
create function public.lg_set_lecture_status(p_id uuid, p_status text) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_lectures;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_lectures l where l.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  update public.lg_lectures l
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else l.published_by end,
         published_at = case when p_status = 'published' then now() else l.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(l.first_published_at, now()) else l.first_published_at end,
         revision = l.revision + 1, updated_at = now()
   where l.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.lecture_status', 'lg_lecture', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;

-- Qoralamani o'chirish: hech qachon nashr qilinmagan bo'lsa (Admin yoki biriktirilgan Expert).
create function public.lg_delete_lecture(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_lectures;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_lectures l where l.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'draft' or v_row.first_published_at is not null then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.lg_lectures l where l.id = p_id;
  perform private.audit('linguistics.lecture_deleted', 'lg_lecture', p_id::text, jsonb_build_object('section', v_row.section));
end;
$$;

create function public.lg_save_exercise(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_kind text,
  p_prompt text,
  p_options jsonb,
  p_answer jsonb,
  p_explanation text,
  p_difficulty integer,
  p_source_type text,
  p_source_ref text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_exercises;
  v_options jsonb := coalesce(p_options, '[]'::jsonb);
  v_ref text := btrim(coalesce(p_source_ref, ''));
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if p_kind is null or p_kind not in ('single', 'multiple', 'text') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if char_length(btrim(coalesce(p_prompt, ''))) not between 3 and 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'prompt';
  end if;
  if not private.lg_options_valid(p_kind, v_options) then
    raise exception 'invalid' using errcode = '22023', hint = 'options';
  end if;
  if not private.lg_answer_key_valid(p_kind, v_options, p_answer) then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  if char_length(coalesce(p_explanation, '')) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'explanation';
  end if;
  if coalesce(p_difficulty, 0) not between 1 and 3 then
    raise exception 'invalid' using errcode = '22023', hint = 'difficulty';
  end if;
  if p_source_type is null or not (p_source_type = any (private.lg_source_types())) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_type';
  end if;
  if char_length(v_ref) > 300 or (p_source_type in ('official_open', 'licensed') and char_length(v_ref) < 3) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_ref';
  end if;
  if p_id is null then
    insert into public.lg_exercises (section, kind, prompt, options, explanation, difficulty, source_type, source_ref, created_by, updated_by)
    values (p_section, p_kind, btrim(p_prompt), v_options, coalesce(p_explanation, ''), p_difficulty, p_source_type, v_ref, v_user, v_user)
    returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer);
    perform private.audit('linguistics.exercise_created', 'lg_exercise', v_row.id::text, jsonb_build_object('section', p_section, 'source_type', p_source_type));
  else
    select * into v_row from public.lg_exercises e where e.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_exercises e
       set section = p_section, kind = p_kind, prompt = btrim(p_prompt), options = v_options,
           explanation = coalesce(p_explanation, ''), difficulty = p_difficulty, source_type = p_source_type, source_ref = v_ref,
           updated_by = v_user, revision = e.revision + 1, updated_at = now()
     where e.id = p_id
     returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer)
      on conflict (exercise_id) do update set answer = excluded.answer;
    perform private.audit('linguistics.exercise_updated', 'lg_exercise', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

create function public.lg_set_exercise_status(p_id uuid, p_status text) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_exercises;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_exercises e where e.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  update public.lg_exercises e
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else e.published_by end,
         published_at = case when p_status = 'published' then now() else e.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(e.first_published_at, now()) else e.first_published_at end,
         revision = e.revision + 1, updated_at = now()
   where e.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.exercise_status', 'lg_exercise', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;

create function public.lg_delete_exercise(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_exercises;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_exercises e where e.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'draft' or v_row.first_published_at is not null then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.lg_exercises e where e.id = p_id;
  perform private.audit('linguistics.exercise_deleted', 'lg_exercise', p_id::text, jsonb_build_object('section', v_row.section));
end;
$$;

-- Muharrir uchun: mashqning to'g'ri javobi (faqat Admin yoki biriktirilgan Expert).
create function public.lg_exercise_key(p_id uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_answer jsonb;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select k.answer into v_answer from public.lg_exercise_keys k where k.exercise_id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return v_answer;
end;
$$;

-- Talabaning javobi: nashr qilingan mashqqa; natija — to'g'rimi, to'g'ri javob va izoh (javobdan keyin ko'rsatiladi).
-- Har javob saqlanadi (xatolar daftari va o'zlashtirish shu yozuvlardan). Bir mashqqa daqiqasiga ko'pi bilan 20 javob.
create function public.lg_answer(p_exercise uuid, p_answer jsonb)
returns table (correct boolean, correct_answer jsonb, explanation text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ex public.lg_exercises;
  v_key jsonb;
  v_correct boolean := false;
  v_item jsonb;
  v_index integer;
  v_prev integer := -1;
  v_count integer;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_ex from public.lg_exercises e where e.id = p_exercise and e.status = 'published';
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_answer is null or octet_length(p_answer::text) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  if (select count(*) from public.lg_attempts a where a.student_id = v_user and a.exercise_id = p_exercise and a.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many attempts' using errcode = 'PL002', hint = 'rate';
  end if;
  v_count := jsonb_array_length(v_ex.options);
  -- Javob shakli mashq turiga mos bo'lishi shart (aks holda 22023, urinish yozilmaydi).
  if v_ex.kind = 'single' then
    if jsonb_typeof(p_answer) <> 'number' or (p_answer #>> '{}')::numeric <> trunc((p_answer #>> '{}')::numeric)
       or (p_answer #>> '{}')::integer not between 0 and v_count - 1 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
  elsif v_ex.kind = 'multiple' then
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) = 0 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if jsonb_typeof(v_item) <> 'number' then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      end if;
      v_index := (v_item #>> '{}')::integer;
      if v_index <= v_prev or v_index >= v_count then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      end if;
      v_prev := v_index;
    end loop;
  else
    if jsonb_typeof(p_answer) <> 'string' or char_length(btrim(p_answer #>> '{}')) not between 1 and 200 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
  end if;
  select k.answer into v_key from public.lg_exercise_keys k where k.exercise_id = p_exercise;
  if v_ex.kind in ('single', 'multiple') then
    v_correct := p_answer = v_key;
  else
    v_correct := exists (
      select 1 from jsonb_array_elements_text(v_key) accepted
      where private.lg_normalize(accepted) = private.lg_normalize(p_answer #>> '{}')
    );
  end if;
  insert into public.lg_attempts (exercise_id, student_id, answer, correct) values (p_exercise, v_user, p_answer, v_correct);
  return query select v_correct, v_key, v_ex.explanation;
end;
$$;

-- O'zlashtirish: bo'lim bo'yicha nashr qilingan mashqlar, urinilganlari va oxirgi javobi to'g'ri bo'lganlari.
create function public.lg_progress()
returns table (section text, published integer, attempted integer, mastered integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published'
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select s.section,
         (select count(*)::integer from public.lg_exercises e where e.section = s.section and e.status = 'published'),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section and l.correct)
  from unnest(private.lg_sections()) with ordinality as s(section, ord)
  where (select private.is_active())
  order by s.ord;
$$;

-- Xatolar daftari: oxirgi javobi noto'g'ri bo'lgan nashr qilingan mashqlar (to'g'ri javob berilgach daftardan chiqadi).
create function public.lg_mistakes()
returns table (exercise_id uuid, section text, prompt text, last_answer jsonb, answered_at timestamptz, wrong_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct, a.answer, a.created_at
    from public.lg_attempts a
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select l.exercise_id, e.section, e.prompt, l.answer, l.created_at,
         (select count(*)::integer from public.lg_attempts a where a.student_id = (select auth.uid()) and a.exercise_id = l.exercise_id and not a.correct)
  from latest l
  join public.lg_exercises e on e.id = l.exercise_id and e.status = 'published'
  where not l.correct and (select private.is_active())
  order by l.created_at desc
  limit 200;
$$;

revoke all on function public.lg_save_lecture(uuid, integer, text, text, text, integer) from public;
revoke all on function public.lg_set_lecture_status(uuid, text) from public;
revoke all on function public.lg_delete_lecture(uuid) from public;
revoke all on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text) from public;
revoke all on function public.lg_set_exercise_status(uuid, text) from public;
revoke all on function public.lg_delete_exercise(uuid) from public;
revoke all on function public.lg_exercise_key(uuid) from public;
revoke all on function public.lg_answer(uuid, jsonb) from public;
revoke all on function public.lg_progress() from public;
revoke all on function public.lg_mistakes() from public;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer) to authenticated;
grant execute on function public.lg_set_lecture_status(uuid, text) to authenticated;
grant execute on function public.lg_delete_lecture(uuid) to authenticated;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text) to authenticated;
grant execute on function public.lg_set_exercise_status(uuid, text) to authenticated;
grant execute on function public.lg_delete_exercise(uuid) to authenticated;
grant execute on function public.lg_exercise_key(uuid) to authenticated;
grant execute on function public.lg_answer(uuid, jsonb) to authenticated;
grant execute on function public.lg_progress() to authenticated;
grant execute on function public.lg_mistakes() to authenticated;
