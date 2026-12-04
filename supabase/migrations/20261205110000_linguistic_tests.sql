-- L moduli, ikkinchi bosqich (L-2): sinovlar va yangi mashq turi (docs/MODULE_SPECIFICATIONS.md, L — 3-faza).
--   * Moslashtirish mashqi (`matching`): chap ustundagi har bir bandga o'ng ustundan javob tanlanadi (bir javob bir
--     necha bandga mos kelishi mumkin — tasniflash topshiriqlari uchun ham). Variantlar: {"left": [...], "right": [...]},
--     to'g'ri javob — har bir chap band uchun o'ng ustun indeksi.
--   * Mashqning qo'llanish doirasi (`audience`): `practice` — bo'lim mashqlarida va sinovlarda; `test` — faqat
--     sinovlarda (talabaga bo'lim sahifasida ko'rinmaydi, oldindan javobini bilib bo'lmaydi; pre/post shakllar uchun).
--   * Sinovlar: Admin yoki biriktirilgan Expert nashr qilingan mashqlardan sinov tuzadi (qoralama), Admin nashr qiladi
--     (D-62). Maqsadi: mashq, mavzu diagnostikasi, dastlabki (pre) yoki yakuniy (post) sinov — pre/post bir marta
--     topshiriladi. Vaqt chegarasi ixtiyoriy (1–300 daqiqa) va serverda tekshiriladi. Natija: to'g'ri javoblar soni,
--     har savol bo'yicha to'g'ri javob va izoh. Bu BMBA bali yoki darajasi EMAS — rasmiy format egasi tasdig'ini
--     kutadi (D-60, ticket 09).
--   * Sinovdagi mashq javoblari (mashq doirasidagilari) xatolar daftari va o'zlashtirishga ham yoziladi.
-- Mavjud ma'lumot o'zgarmaydi: yangi ustun standart qiymat bilan (`practice`), yangi jadvallar bo'sh.
-- Orqaga qaytarish: supabase/rollback/20261205110000_linguistic_tests.down.sql.

-- ---------------------------------------------------------------------------------------------
-- 1. Javob shakli va baholash yordamchilari (moslashtirish turi qo'shildi).
-- ---------------------------------------------------------------------------------------------
create or replace function private.lg_options_valid(p_kind text, p_options jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_side text;
begin
  if p_kind = 'matching' then
    if p_options is null or jsonb_typeof(p_options) <> 'object'
       or jsonb_typeof(p_options -> 'left') is distinct from 'array' or jsonb_typeof(p_options -> 'right') is distinct from 'array'
       or (select count(*) from jsonb_object_keys(p_options)) <> 2 then
      return false;
    end if;
    if jsonb_array_length(p_options -> 'left') not between 2 and 8 or jsonb_array_length(p_options -> 'right') not between 2 and 10 then
      return false;
    end if;
    foreach v_side in array array['left', 'right'] loop
      for v_item in select value from jsonb_array_elements(p_options -> v_side) loop
        if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 300 then
          return false;
        end if;
      end loop;
    end loop;
    -- O'ng ustunda bir xil javob ikki marta bo'lmaydi.
    return (select count(distinct value) from jsonb_array_elements_text(p_options -> 'right')) = jsonb_array_length(p_options -> 'right');
  end if;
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

-- Butun son indeks [0, p_count) oralig'ida.
create function private.lg_index_valid(p_value jsonb, p_count integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and jsonb_typeof(p_value) = 'number'
    and (p_value #>> '{}')::numeric = trunc((p_value #>> '{}')::numeric)
    and (p_value #>> '{}')::numeric >= 0 and (p_value #>> '{}')::numeric < p_count;
$$;

-- Talaba javobi mashq turiga mos: single — indeks; multiple — takrorsiz, o'sish tartibidagi indekslar (kamida bitta);
-- text — 1–200 belgili matn; matching — har bir chap band uchun o'ng ustun indeksi.
create function private.lg_answer_valid(p_kind text, p_options jsonb, p_answer jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_prev numeric := -1;
  v_count integer;
begin
  if p_answer is null or octet_length(p_answer::text) > 2000 then
    return false;
  end if;
  if p_kind = 'single' then
    return private.lg_index_valid(p_answer, jsonb_array_length(p_options));
  elsif p_kind = 'multiple' then
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) = 0 then
      return false;
    end if;
    v_count := jsonb_array_length(p_options);
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if not private.lg_index_valid(v_item, v_count) or (v_item #>> '{}')::numeric <= v_prev then
        return false;
      end if;
      v_prev := (v_item #>> '{}')::numeric;
    end loop;
    return true;
  elsif p_kind = 'text' then
    return jsonb_typeof(p_answer) = 'string' and char_length(btrim(p_answer #>> '{}')) between 1 and 200;
  elsif p_kind = 'matching' then
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) <> jsonb_array_length(p_options -> 'left') then
      return false;
    end if;
    v_count := jsonb_array_length(p_options -> 'right');
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if not private.lg_index_valid(v_item, v_count) then
        return false;
      end if;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

-- To'g'ri javob (kalit) variantlarga mos. single/multiple/matching — talaba javobi qoidasi bilan bir xil;
-- text — 1–10 ta qabul qilinadigan javob (har biri 1–200 belgi).
create or replace function private.lg_answer_key_valid(p_kind text, p_options jsonb, p_key jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
begin
  if p_key is null or not private.lg_options_valid(p_kind, p_options) then
    return false;
  end if;
  if p_kind in ('single', 'multiple', 'matching') then
    return private.lg_answer_valid(p_kind, p_options, p_key);
  end if;
  if p_kind = 'text' then
    if jsonb_typeof(p_key) <> 'array' or jsonb_array_length(p_key) not between 1 and 10 then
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

-- Baholash: matnli javob normallashtirib solishtiriladi, qolganlari kalit bilan aynan teng bo'lishi kerak.
create function private.lg_grade(p_kind text, p_key jsonb, p_answer jsonb) returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_answer is null or p_key is null then false
    when p_kind = 'text' then jsonb_typeof(p_answer) = 'string' and exists (
      select 1 from jsonb_array_elements_text(p_key) accepted
      where private.lg_normalize(accepted) = private.lg_normalize(p_answer #>> '{}')
    )
    else p_answer = p_key
  end;
$$;

revoke all on function private.lg_index_valid(jsonb, integer) from public;
revoke all on function private.lg_answer_valid(text, jsonb, jsonb) from public;
revoke all on function private.lg_grade(text, jsonb, jsonb) from public;

-- ---------------------------------------------------------------------------------------------
-- 2. Mashq: yangi tur va qo'llanish doirasi.
-- ---------------------------------------------------------------------------------------------
alter table public.lg_exercises add column audience text not null default 'practice';
alter table public.lg_exercises add constraint lg_exercises_audience check (audience in ('practice', 'test'));
alter table public.lg_exercises drop constraint lg_exercises_kind;
alter table public.lg_exercises add constraint lg_exercises_kind check (kind in ('single', 'multiple', 'text', 'matching'));
comment on column public.lg_exercises.audience is 'practice — bo''lim mashqlarida va sinovlarda; test — faqat sinovlarda (talabaga oldindan ko''rinmaydi).';

-- Talaba faqat mashq doirasidagi nashr qilingan mashqlarni ko'radi; sinov savollari — faqat sinov ichida (funksiya orqali).
drop policy lg_exercises_select on public.lg_exercises;
create policy lg_exercises_select on public.lg_exercises for select to authenticated
  using ((status = 'published' and audience = 'practice' and (select private.is_active())) or (select private.lg_can_edit()));

-- ---------------------------------------------------------------------------------------------
-- 3. Sinov jadvallari.
-- ---------------------------------------------------------------------------------------------
create table public.lg_tests (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  purpose text not null default 'practice',
  time_limit_minutes integer,
  status text not null default 'draft',
  revision integer not null default 0,
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  first_published_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lg_tests_title check (char_length(btrim(title)) between 3 and 200),
  constraint lg_tests_description check (char_length(description) <= 2000),
  constraint lg_tests_purpose check (purpose in ('practice', 'diagnostic', 'pre', 'post')),
  constraint lg_tests_time_limit check (time_limit_minutes is null or time_limit_minutes between 1 and 300),
  constraint lg_tests_status check (status in ('draft', 'published', 'archived')),
  constraint lg_tests_revision check (revision >= 0)
);

create table public.lg_test_items (
  test_id uuid not null references public.lg_tests (id) on delete cascade,
  exercise_id uuid not null references public.lg_exercises (id) on delete restrict,
  position integer not null,
  primary key (test_id, exercise_id),
  constraint lg_test_items_position check (position between 1 and 100)
);

create table public.lg_test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.lg_tests (id) on delete restrict,
  student_id uuid not null references public.profiles (id),
  status text not null default 'in_progress',
  started_at timestamptz not null default now(),
  -- Vaqt chegarasi bo'lsa — boshlangan vaqt + chegara; javoblar shu vaqtgacha (15 soniya tarmoq kechikishi bilan) qabul qilinadi.
  deadline timestamptz,
  submitted_at timestamptz,
  score integer,
  total integer,
  constraint lg_test_attempts_status check (status in ('in_progress', 'submitted')),
  constraint lg_test_attempts_result check ((status = 'submitted') = (submitted_at is not null and score is not null and total is not null))
);

create table public.lg_test_answers (
  attempt_id uuid not null references public.lg_test_attempts (id) on delete cascade,
  exercise_id uuid not null references public.lg_exercises (id) on delete restrict,
  answer jsonb not null,
  -- Sinov yakunlangach to'ldiriladi (topshirilguncha natija hech kimga ko'rinmaydi).
  correct boolean,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, exercise_id),
  constraint lg_test_answers_size check (octet_length(answer::text) <= 2000)
);

comment on table public.lg_tests is 'L moduli: sinov (mashq, diagnostika, pre/post). BMBA formati emas — D-60, ticket 09.';
comment on table public.lg_test_items is 'L moduli: sinov savollari (nashr qilingan mashqlar) va tartibi.';
comment on table public.lg_test_attempts is 'L moduli: talabaning sinov urinishi (vaqt chegarasi serverda).';
comment on table public.lg_test_answers is 'L moduli: sinov urinishidagi javoblar; to''g''riligi yakunlangach yoziladi.';

create index lg_test_items_exercise_idx on public.lg_test_items (exercise_id);
create index lg_test_attempts_student_idx on public.lg_test_attempts (student_id, test_id, started_at desc);
create index lg_test_attempts_test_idx on public.lg_test_attempts (test_id, status);
-- Bir sinovda bir vaqtda bitta tugallanmagan urinish.
create unique index lg_test_attempts_active_idx on public.lg_test_attempts (test_id, student_id) where status = 'in_progress';

alter table public.lg_tests enable row level security;
alter table public.lg_test_items enable row level security;
alter table public.lg_test_attempts enable row level security;
alter table public.lg_test_answers enable row level security;

create policy lg_test_attempts_select_own on public.lg_test_attempts for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_active()));
create policy lg_test_answers_select_own on public.lg_test_answers for select to authenticated
  using ((select private.is_active()) and exists (
    select 1 from public.lg_test_attempts a where a.id = lg_test_answers.attempt_id and a.student_id = (select auth.uid())
  ));
-- Nashr qilingan sinov — faol foydalanuvchiga; arxivdagi sinov — unda urinishi bor talabaga (natijalari uchun); hammasi — tahrirlovchiga.
create policy lg_tests_select on public.lg_tests for select to authenticated
  using ((select private.lg_can_edit()) or ((select private.is_active()) and (
    status = 'published' or exists (select 1 from public.lg_test_attempts a where a.test_id = lg_tests.id and a.student_id = (select auth.uid()))
  )));
create policy lg_test_items_select on public.lg_test_items for select to authenticated
  using ((select private.lg_can_edit()) or ((select private.is_active()) and exists (
    select 1 from public.lg_tests t where t.id = lg_test_items.test_id and t.status = 'published'
  )));

revoke all on public.lg_tests, public.lg_test_items, public.lg_test_attempts, public.lg_test_answers from anon, authenticated;
grant select on public.lg_tests, public.lg_test_items, public.lg_test_attempts, public.lg_test_answers to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Mashq funksiyalari (yangilangan): moslashtirish turi, qo'llanish doirasi, sinov bilan bog'liqlik.
-- ---------------------------------------------------------------------------------------------
drop function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text);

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
  p_source_ref text,
  p_audience text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_exercises;
  v_options jsonb := coalesce(p_options, case when p_kind = 'matching' then '{}'::jsonb else '[]'::jsonb end);
  v_ref text := btrim(coalesce(p_source_ref, ''));
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if p_kind is null or p_kind not in ('single', 'multiple', 'text', 'matching') then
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
  if p_audience is null or p_audience not in ('practice', 'test') then
    raise exception 'invalid' using errcode = '22023', hint = 'audience';
  end if;
  if p_id is null then
    insert into public.lg_exercises (section, kind, prompt, options, explanation, difficulty, source_type, source_ref, audience, created_by, updated_by)
    values (p_section, p_kind, btrim(p_prompt), v_options, coalesce(p_explanation, ''), p_difficulty, p_source_type, v_ref, p_audience, v_user, v_user)
    returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer);
    perform private.audit('linguistics.exercise_created', 'lg_exercise', v_row.id::text, jsonb_build_object('section', p_section, 'source_type', p_source_type, 'audience', p_audience));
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
           audience = p_audience, updated_by = v_user, revision = e.revision + 1, updated_at = now()
     where e.id = p_id
     returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer)
      on conflict (exercise_id) do update set answer = excluded.answer;
    perform private.audit('linguistics.exercise_updated', 'lg_exercise', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Holat: L-1 qoidalari + nashr qilingan yoki arxivdagi sinovdagi mashq nashrdan olinmaydi (natijalar o'zgarmasligi uchun).
create or replace function public.lg_set_exercise_status(p_id uuid, p_status text) returns integer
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
  if v_row.status = 'published' and exists (
    select 1 from public.lg_test_items i join public.lg_tests t on t.id = i.test_id
    where i.exercise_id = p_id and t.status <> 'draft'
  ) then
    raise exception 'used in test' using errcode = 'PL002', hint = 'in_test';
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

-- Mashq javobi: faqat mashq doirasidagi nashr qilingan mashqqa. Talaba boshlagan (tugamagan) sinovdagi mashq sinov
-- yakunlanguncha tekshirilmaydi (hint `in_test`) — aks holda sinov javobini mashqda bilib olish mumkin edi.
create or replace function public.lg_answer(p_exercise uuid, p_answer jsonb)
returns table (correct boolean, correct_answer jsonb, explanation text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ex public.lg_exercises;
  v_key jsonb;
  v_correct boolean;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_ex from public.lg_exercises e where e.id = p_exercise and e.status = 'published' and e.audience = 'practice';
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_answer is null or octet_length(p_answer::text) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  if exists (
    select 1 from public.lg_test_attempts t
    join public.lg_test_items i on i.test_id = t.test_id and i.exercise_id = p_exercise
    where t.student_id = v_user and t.status = 'in_progress' and (t.deadline is null or now() <= t.deadline + interval '15 seconds')
  ) then
    raise exception 'exercise is in an open test' using errcode = 'PL002', hint = 'in_test';
  end if;
  if (select count(*) from public.lg_attempts a where a.student_id = v_user and a.exercise_id = p_exercise and a.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many attempts' using errcode = 'PL002', hint = 'rate';
  end if;
  -- Javob shakli mashq turiga mos bo'lishi shart (aks holda 22023, urinish yozilmaydi).
  if not private.lg_answer_valid(v_ex.kind, v_ex.options, p_answer) then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  select k.answer into v_key from public.lg_exercise_keys k where k.exercise_id = p_exercise;
  v_correct := private.lg_grade(v_ex.kind, v_key, p_answer);
  insert into public.lg_attempts (exercise_id, student_id, answer, correct) values (p_exercise, v_user, p_answer, v_correct);
  return query select v_correct, v_key, v_ex.explanation;
end;
$$;

-- O'zlashtirish va xatolar daftari: faqat mashq doirasidagi nashr qilingan mashqlar.
create or replace function public.lg_progress()
returns table (section text, published integer, attempted integer, mastered integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published' and e.audience = 'practice'
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select s.section,
         (select count(*)::integer from public.lg_exercises e where e.section = s.section and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section and l.correct)
  from unnest(private.lg_sections()) with ordinality as s(section, ord)
  where (select private.is_active())
  order by s.ord;
$$;

create or replace function public.lg_mistakes()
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
  join public.lg_exercises e on e.id = l.exercise_id and e.status = 'published' and e.audience = 'practice'
  where not l.correct and (select private.is_active())
  order by l.created_at desc
  limit 200;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Sinov funksiyalari. Xato kodlari L-1 bilan bir xil; qo'shimcha hint'lar: `items` (savollar), `attempts` (urinishi
-- bor sinov qoralamaga qaytmaydi), `once` (pre/post bir marta), `expired` (vaqt tugagan), `submitted` (yakunlangan).
-- ---------------------------------------------------------------------------------------------
create function public.lg_save_test(
  p_id uuid,
  p_revision integer,
  p_title text,
  p_description text,
  p_purpose text,
  p_time_limit integer,
  p_items uuid[]
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_tests;
  v_items uuid[] := coalesce(p_items, '{}'::uuid[]);
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if char_length(coalesce(p_description, '')) > 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'description';
  end if;
  if p_purpose is null or p_purpose not in ('practice', 'diagnostic', 'pre', 'post') then
    raise exception 'invalid' using errcode = '22023', hint = 'purpose';
  end if;
  if p_time_limit is not null and p_time_limit not between 1 and 300 then
    raise exception 'invalid' using errcode = '22023', hint = 'time_limit';
  end if;
  -- Savollar: 0–100 ta, takrorsiz, har biri nashr qilingan mashq (qoralamada savolsiz saqlash mumkin, nashrda — yo'q).
  if cardinality(v_items) > 100 or array_position(v_items, null) is not null
     or (select count(distinct item) from unnest(v_items) item) <> cardinality(v_items)
     or (select count(*) from public.lg_exercises e where e.id = any (v_items) and e.status = 'published') <> cardinality(v_items) then
    raise exception 'invalid' using errcode = '22023', hint = 'items';
  end if;
  if p_id is null then
    insert into public.lg_tests (title, description, purpose, time_limit_minutes, created_by, updated_by)
    values (btrim(p_title), coalesce(p_description, ''), p_purpose, p_time_limit, v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.test_created', 'lg_test', v_row.id::text, jsonb_build_object('purpose', p_purpose, 'items', cardinality(v_items)));
  else
    select * into v_row from public.lg_tests t where t.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_tests t
       set title = btrim(p_title), description = coalesce(p_description, ''), purpose = p_purpose, time_limit_minutes = p_time_limit,
           updated_by = v_user, revision = t.revision + 1, updated_at = now()
     where t.id = p_id
     returning * into v_row;
    delete from public.lg_test_items i where i.test_id = v_row.id;
    perform private.audit('linguistics.test_updated', 'lg_test', v_row.id::text, jsonb_build_object('revision', v_row.revision, 'items', cardinality(v_items)));
  end if;
  insert into public.lg_test_items (test_id, exercise_id, position)
  select v_row.id, item.exercise_id, item.ord::integer from unnest(v_items) with ordinality as item(exercise_id, ord);
  return query select v_row.id, v_row.revision;
end;
$$;

-- Holat (faqat Admin): draft → published (kamida bitta savol, hammasi nashr qilingan); published → archived;
-- archived → published; published/archived → draft — faqat hali hech kim topshirmagan bo'lsa.
create function public.lg_set_test_status(p_id uuid, p_status text) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_tests;
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_tests t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not ((v_row.status = 'draft' and p_status = 'published')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status in ('draft', 'published'))) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  if p_status = 'published' and (
    not exists (select 1 from public.lg_test_items i where i.test_id = p_id)
    or exists (select 1 from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id where i.test_id = p_id and e.status <> 'published')
  ) then
    raise exception 'test has no publishable items' using errcode = 'PL002', hint = 'items';
  end if;
  if p_status = 'draft' and exists (select 1 from public.lg_test_attempts a where a.test_id = p_id) then
    raise exception 'test has attempts' using errcode = 'PL002', hint = 'attempts';
  end if;
  update public.lg_tests t
     set status = p_status,
         published_by = case when p_status = 'published' then (select auth.uid()) else t.published_by end,
         published_at = case when p_status = 'published' then now() else t.published_at end,
         first_published_at = case when p_status = 'published' then coalesce(t.first_published_at, now()) else t.first_published_at end,
         revision = t.revision + 1, updated_at = now()
   where t.id = p_id
   returning * into v_row;
  perform private.audit('linguistics.test_status', 'lg_test', p_id::text, jsonb_build_object('status', p_status));
  return v_row.revision;
end;
$$;

create function public.lg_delete_test(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_tests;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_tests t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'draft' or v_row.first_published_at is not null then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.lg_tests t where t.id = p_id;
  perform private.audit('linguistics.test_deleted', 'lg_test', p_id::text, jsonb_build_object('purpose', v_row.purpose));
end;
$$;

-- Urinishni yakunlash: javoblar baholanadi, natija yoziladi; mashq doirasidagi savollar javobi xatolar daftari va
-- o'zlashtirishga qo'shiladi. Faqat ichki chaqiruv (API'ga ochiq emas).
create function private.lg_finalize_attempt(p_attempt uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.lg_test_attempts;
  v_total integer;
  v_score integer;
begin
  select * into v_attempt from public.lg_test_attempts a where a.id = p_attempt for update;
  if not found or v_attempt.status <> 'in_progress' then
    return;
  end if;
  update public.lg_test_answers ans
     set correct = private.lg_grade(e.kind, k.answer, ans.answer)
    from public.lg_exercises e, public.lg_exercise_keys k
   where ans.attempt_id = p_attempt and e.id = ans.exercise_id and k.exercise_id = ans.exercise_id;
  select count(*)::integer into v_total from public.lg_test_items i where i.test_id = v_attempt.test_id;
  select count(*)::integer into v_score
    from public.lg_test_answers ans
    join public.lg_test_items i on i.test_id = v_attempt.test_id and i.exercise_id = ans.exercise_id
   where ans.attempt_id = p_attempt and ans.correct;
  update public.lg_test_attempts a
     set status = 'submitted', submitted_at = clock_timestamp(), score = v_score, total = v_total
   where a.id = p_attempt;
  insert into public.lg_attempts (exercise_id, student_id, answer, correct)
  select ans.exercise_id, v_attempt.student_id, ans.answer, ans.correct
    from public.lg_test_answers ans
    join public.lg_test_items i on i.test_id = v_attempt.test_id and i.exercise_id = ans.exercise_id
    join public.lg_exercises e on e.id = ans.exercise_id and e.audience = 'practice' and e.status = 'published'
   where ans.attempt_id = p_attempt
   order by i.position;
end;
$$;

-- Vaqti tugagan (va 15 soniyalik kechikish ham o'tgan) tugallanmagan urinishlarni yakunlash.
create function private.lg_expire_attempts(p_student uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select a.id from public.lg_test_attempts a
    where a.student_id = p_student and a.status = 'in_progress' and a.deadline is not null and now() > a.deadline + interval '15 seconds'
  loop
    perform private.lg_finalize_attempt(v_id);
  end loop;
end;
$$;

revoke all on function private.lg_finalize_attempt(uuid) from public;
revoke all on function private.lg_expire_attempts(uuid) from public;

-- Nashr qilingan sinovlar ro'yxati va joriy foydalanuvchining holati (vaqti tugagan urinishlar avval yakunlanadi).
create function public.lg_tests_overview()
returns table (
  id uuid, title text, description text, purpose text, time_limit_minutes integer, items integer,
  active_attempt uuid, submitted integer, last_score integer, last_total integer, can_start boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active() then
    return;
  end if;
  perform private.lg_expire_attempts(v_user);
  return query
  select t.id, t.title, t.description, t.purpose, t.time_limit_minutes,
         (select count(*)::integer from public.lg_test_items i where i.test_id = t.id),
         (select a.id from public.lg_test_attempts a where a.test_id = t.id and a.student_id = v_user and a.status = 'in_progress'),
         (select count(*)::integer from public.lg_test_attempts a where a.test_id = t.id and a.student_id = v_user and a.status = 'submitted'),
         last.score, last.total,
         t.purpose not in ('pre', 'post') or not exists (
           select 1 from public.lg_test_attempts a where a.test_id = t.id and a.student_id = v_user and a.status = 'submitted'
         )
    from public.lg_tests t
    left join lateral (
      select a.score, a.total from public.lg_test_attempts a
      where a.test_id = t.id and a.student_id = v_user and a.status = 'submitted'
      order by a.submitted_at desc limit 1
    ) last on true
   where t.status = 'published'
   order by t.published_at desc nulls last, t.created_at desc;
end;
$$;

-- Sinovni boshlash yoki tugallanmagan urinishni davom ettirish. Pre/post — bir marta; bir sinovga soatiga ≤ 10 urinish.
create function public.lg_start_test(p_test uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_test public.lg_tests;
  v_id uuid;
  -- Haqiqiy vaqt (bir tranzaksiyadagi urinishlar ham tartiblanadi).
  v_now timestamptz := clock_timestamp();
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_test from public.lg_tests t where t.id = p_test and t.status = 'published';
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_expire_attempts(v_user);
  select a.id into v_id from public.lg_test_attempts a where a.test_id = p_test and a.student_id = v_user and a.status = 'in_progress';
  if found then
    return v_id;
  end if;
  if v_test.purpose in ('pre', 'post') and exists (
    select 1 from public.lg_test_attempts a where a.test_id = p_test and a.student_id = v_user and a.status = 'submitted'
  ) then
    raise exception 'already taken' using errcode = 'PL002', hint = 'once';
  end if;
  if (select count(*) from public.lg_test_attempts a where a.test_id = p_test and a.student_id = v_user and a.started_at > v_now - interval '1 hour') >= 10 then
    raise exception 'too many attempts' using errcode = 'PL002', hint = 'rate';
  end if;
  insert into public.lg_test_attempts (test_id, student_id, started_at, deadline)
  values (p_test, v_user, v_now, case when v_test.time_limit_minutes is null then null else v_now + make_interval(mins => v_test.time_limit_minutes) end)
  on conflict (test_id, student_id) where status = 'in_progress' do nothing
  returning lg_test_attempts.id into v_id;
  if v_id is null then
    select a.id into v_id from public.lg_test_attempts a where a.test_id = p_test and a.student_id = v_user and a.status = 'in_progress';
  end if;
  return v_id;
end;
$$;

-- Urinish (faqat egasi): sinov ma'lumoti, savollar va saqlangan javoblar. To'g'ri javob va izoh — faqat yakunlangach.
create function public.lg_test_attempt(p_attempt uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_attempt public.lg_test_attempts;
  v_test public.lg_tests;
  v_done boolean;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_attempt from public.lg_test_attempts a where a.id = p_attempt and a.student_id = v_user;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_attempt.status = 'in_progress' and v_attempt.deadline is not null and now() > v_attempt.deadline + interval '15 seconds' then
    perform private.lg_finalize_attempt(p_attempt);
    select * into v_attempt from public.lg_test_attempts a where a.id = p_attempt;
  end if;
  select * into v_test from public.lg_tests t where t.id = v_attempt.test_id;
  v_done := v_attempt.status = 'submitted';
  return jsonb_build_object(
    'id', v_attempt.id,
    'test_id', v_test.id,
    'title', v_test.title,
    'description', v_test.description,
    'purpose', v_test.purpose,
    'time_limit_minutes', v_test.time_limit_minutes,
    'status', v_attempt.status,
    'started_at', v_attempt.started_at,
    'deadline', v_attempt.deadline,
    'submitted_at', v_attempt.submitted_at,
    'score', v_attempt.score,
    'total', v_attempt.total,
    'now', now(),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'exercise_id', e.id, 'position', i.position, 'section', e.section, 'kind', e.kind, 'prompt', e.prompt,
          'options', e.options, 'difficulty', e.difficulty, 'source_type', e.source_type, 'source_ref', e.source_ref,
          'answer', ans.answer
        ) || case when v_done then jsonb_build_object('correct', coalesce(ans.correct, false), 'correct_answer', k.answer, 'explanation', e.explanation) else '{}'::jsonb end
        order by i.position)
      from public.lg_test_items i
      join public.lg_exercises e on e.id = i.exercise_id
      left join public.lg_exercise_keys k on k.exercise_id = e.id
      left join public.lg_test_answers ans on ans.attempt_id = v_attempt.id and ans.exercise_id = e.id
      where i.test_id = v_test.id
    ), '[]'::jsonb)
  );
end;
$$;

-- Bitta javobni saqlash (sinov davomida, avtomatik). `null` — javobni olib tashlash.
create function public.lg_save_test_answer(p_attempt uuid, p_exercise uuid, p_answer jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_attempt public.lg_test_attempts;
  v_ex public.lg_exercises;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_attempt from public.lg_test_attempts a where a.id = p_attempt and a.student_id = v_user for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'submitted' using errcode = 'PL002', hint = 'submitted';
  end if;
  if v_attempt.deadline is not null and now() > v_attempt.deadline + interval '15 seconds' then
    raise exception 'expired' using errcode = 'PL002', hint = 'expired';
  end if;
  select e.* into v_ex from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id
   where i.test_id = v_attempt.test_id and i.exercise_id = p_exercise;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_answer is null or jsonb_typeof(p_answer) = 'null' then
    delete from public.lg_test_answers ans where ans.attempt_id = p_attempt and ans.exercise_id = p_exercise;
    return;
  end if;
  if not private.lg_answer_valid(v_ex.kind, v_ex.options, p_answer) then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  insert into public.lg_test_answers (attempt_id, exercise_id, answer) values (p_attempt, p_exercise, p_answer)
    on conflict (attempt_id, exercise_id) do update set answer = excluded.answer, correct = null, updated_at = now();
end;
$$;

-- Yakunlash: berilgan javoblar ({"<mashq id>": javob | null}) vaqt tugamagan bo'lsa saqlanadi, keyin baholanadi.
-- Takroriy chaqiruv (ikki marta bosish) xato emas — mavjud natija qaytadi.
create function public.lg_submit_test(p_attempt uuid, p_answers jsonb) returns table (score integer, total integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_attempt public.lg_test_attempts;
  v_entry record;
  v_ex public.lg_exercises;
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_attempt from public.lg_test_attempts a where a.id = p_attempt and a.student_id = v_user for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_attempt.status = 'in_progress' and p_answers is not null and jsonb_typeof(p_answers) <> 'null'
     and (v_attempt.deadline is null or now() <= v_attempt.deadline + interval '15 seconds') then
    if jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 200000 then
      raise exception 'invalid' using errcode = '22023', hint = 'answer';
    end if;
    for v_entry in select key, value from jsonb_each(p_answers) loop
      if v_entry.key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      end if;
      select e.* into v_ex from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id
       where i.test_id = v_attempt.test_id and i.exercise_id = v_entry.key::uuid;
      if not found then
        raise exception 'not found' using errcode = 'PL001';
      end if;
      if jsonb_typeof(v_entry.value) = 'null' then
        delete from public.lg_test_answers ans where ans.attempt_id = p_attempt and ans.exercise_id = v_ex.id;
      elsif not private.lg_answer_valid(v_ex.kind, v_ex.options, v_entry.value) then
        raise exception 'invalid' using errcode = '22023', hint = 'answer';
      else
        insert into public.lg_test_answers (attempt_id, exercise_id, answer) values (p_attempt, v_ex.id, v_entry.value)
          on conflict (attempt_id, exercise_id) do update set answer = excluded.answer, correct = null, updated_at = now();
      end if;
    end loop;
  end if;
  perform private.lg_finalize_attempt(p_attempt);
  return query select a.score, a.total from public.lg_test_attempts a where a.id = p_attempt;
end;
$$;

-- Sinov statistikasi (faqat Admin): yakunlangan urinishlar, o'rtacha natija va har savol bo'yicha to'g'ri javoblar.
create function public.lg_test_stats(p_test uuid) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not exists (select 1 from public.lg_tests t where t.id = p_test) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return jsonb_build_object(
    'submitted', (select count(*) from public.lg_test_attempts a where a.test_id = p_test and a.status = 'submitted'),
    'in_progress', (select count(*) from public.lg_test_attempts a where a.test_id = p_test and a.status = 'in_progress'),
    'students', (select count(distinct a.student_id) from public.lg_test_attempts a where a.test_id = p_test and a.status = 'submitted'),
    'average_percent', (
      select round(avg(a.score * 100.0 / nullif(a.total, 0)), 1) from public.lg_test_attempts a where a.test_id = p_test and a.status = 'submitted'
    ),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'exercise_id', i.exercise_id, 'position', i.position, 'section', e.section, 'prompt', e.prompt,
        'answered', (select count(*) from public.lg_test_answers ans join public.lg_test_attempts a on a.id = ans.attempt_id
                      where a.test_id = p_test and a.status = 'submitted' and ans.exercise_id = i.exercise_id),
        'correct', (select count(*) from public.lg_test_answers ans join public.lg_test_attempts a on a.id = ans.attempt_id
                     where a.test_id = p_test and a.status = 'submitted' and ans.exercise_id = i.exercise_id and ans.correct)
      ) order by i.position)
      from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id
      where i.test_id = p_test
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text) from public;
revoke all on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[]) from public;
revoke all on function public.lg_set_test_status(uuid, text) from public;
revoke all on function public.lg_delete_test(uuid) from public;
revoke all on function public.lg_tests_overview() from public;
revoke all on function public.lg_start_test(uuid) from public;
revoke all on function public.lg_test_attempt(uuid) from public;
revoke all on function public.lg_save_test_answer(uuid, uuid, jsonb) from public;
revoke all on function public.lg_submit_test(uuid, jsonb) from public;
revoke all on function public.lg_test_stats(uuid) from public;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text) to authenticated;
grant execute on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[]) to authenticated;
grant execute on function public.lg_set_test_status(uuid, text) to authenticated;
grant execute on function public.lg_delete_test(uuid) to authenticated;
grant execute on function public.lg_tests_overview() to authenticated;
grant execute on function public.lg_start_test(uuid) to authenticated;
grant execute on function public.lg_test_attempt(uuid) to authenticated;
grant execute on function public.lg_save_test_answer(uuid, uuid, jsonb) to authenticated;
grant execute on function public.lg_submit_test(uuid, jsonb) to authenticated;
grant execute on function public.lg_test_stats(uuid) to authenticated;
