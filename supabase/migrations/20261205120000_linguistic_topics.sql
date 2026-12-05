-- L moduli, L-3: mavzular, yangi bo'limlar va mashq turlari, o'qish progressi, sinov doirasi, Admin monitoringi.
--   * bo'limlar 11 ta: alifbo va yozuv, matn va nutq madaniyati, boshlang'ich ta'limda ona tili metodikasi qo'shildi;
--   * ma'ruza = mavzu: o'quv maqsadi, manba belgisi (mashqdagi kabi), kontent kodi (content-templates/README.md: `L-01-03`);
--   * mashq mavzuga bog'lanadi (`lecture_id`), kodi bo'ladi; yangi turlar: `ordering` (tartiblash — harf, so'z, gap qismlari),
--     `fill` (matndagi bo'sh joylarni to'ldirish, har biriga bir nechta qabul qilinadigan javob), `words` (matndagi kerakli
--     so'zlarni belgilash — xato so'z, gap bo'lagi, so'z turkumi);
--   * talaba mavzuni «o'rganildi» deb belgilaydi (`lg_lecture_progress`); mavzular ro'yxati va o'zlashtirish — `lg_topics`;
--   * sinov doirasi: mavzu testi (`lecture_id`), bo'lim yakuniy testi (`section`), umumiy nazorat (ikkalasi ham yo'q);
--   * Admin monitoringi: bo'limlar kesimida kontent va natijalar, talabalar o'zlashtirishi (`lg_admin_overview`).
-- Xavfsizlik (L-2 auditidan): mashqning to'g'ri javobi va izohi talabaga ko'rsatilmaydi, agar shu mashq uning ochiq
-- urinishida yoki u hali topshirmagan nashr qilingan kirish/chiqish sinovida bo'lsa (`private.lg_key_hidden`); kirish/chiqish
-- sinovi savollari qayta topshiriladigan (mashq, diagnostika) sinovlarda bir vaqtda ishlatilmaydi (hint `shared`).
-- Kontent o'ylab topilmaydi (B-11): seed yo'q. Namuna to'plam alohida (supabase/content/linguistics), «AI yaratgan» belgisi bilan,
-- qoralama sifatida import qilinadi va Expert/Admin tekshiruvidan keyingina nashr qilinadi.

-- ---------------------------------------------------------------------------------------------
-- 1. Bo'limlar (tartib — o'quv ketma-ketligi).
-- ---------------------------------------------------------------------------------------------
create or replace function private.lg_sections() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['alphabet', 'phonetics', 'orthography', 'lexicology', 'morphemics', 'word_formation', 'morphology', 'syntax', 'punctuation', 'text', 'methodology']::text[];
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Mashq shakli va baholash (yangi turlar).
-- ---------------------------------------------------------------------------------------------
create or replace function private.lg_options_valid(p_kind text, p_options jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_side text;
  v_min integer;
  v_max integer;
  v_len integer;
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
    return (select count(distinct value) from jsonb_array_elements_text(p_options -> 'right')) = jsonb_array_length(p_options -> 'right');
  end if;
  if p_kind = 'fill' then
    -- Bo'sh joylar soni (savol matnidagi `___` belgilari soni bilan saqlash funksiyasida solishtiriladi).
    return p_options is not null and jsonb_typeof(p_options) = 'object'
      and (select count(*) from jsonb_object_keys(p_options)) = 1
      and private.lg_index_valid(p_options -> 'blanks', 11) and (p_options ->> 'blanks')::integer >= 1;
  end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' then
    return false;
  end if;
  if p_kind = 'text' then
    return jsonb_array_length(p_options) = 0;
  end if;
  -- single/multiple: 2–8 variant (≤ 300); ordering: 2–12 bo'lak (≤ 100); words: 2–80 so'z (≤ 60).
  if p_kind in ('single', 'multiple') then
    v_min := 2; v_max := 8; v_len := 300;
  elsif p_kind = 'ordering' then
    v_min := 2; v_max := 12; v_len := 100;
  elsif p_kind = 'words' then
    v_min := 2; v_max := 80; v_len := 60;
  else
    return false;
  end if;
  if jsonb_array_length(p_options) not between v_min and v_max then
    return false;
  end if;
  for v_item in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and v_len then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Talaba javobi: L-2 turlari + ordering — barcha bo'laklar indekslari takrorsiz (to'liq tartib); words — multiple kabi
-- (kamida bitta, takrorsiz, o'sish tartibida); fill — har bo'sh joy uchun satr (≤ 100), kamida bittasi to'ldirilgan.
create or replace function private.lg_answer_valid(p_kind text, p_options jsonb, p_answer jsonb) returns boolean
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
  elsif p_kind in ('multiple', 'words') then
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
  elsif p_kind = 'ordering' then
    v_count := jsonb_array_length(p_options);
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) <> v_count then
      return false;
    end if;
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if not private.lg_index_valid(v_item, v_count) then
        return false;
      end if;
    end loop;
    return (select count(distinct value::text) from jsonb_array_elements(p_answer)) = v_count;
  elsif p_kind = 'fill' then
    v_count := (p_options ->> 'blanks')::integer;
    if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) <> v_count then
      return false;
    end if;
    for v_item in select value from jsonb_array_elements(p_answer) loop
      if jsonb_typeof(v_item) <> 'string' or char_length(v_item #>> '{}') > 100 then
        return false;
      end if;
    end loop;
    return exists (select 1 from jsonb_array_elements_text(p_answer) v where btrim(v) <> '');
  end if;
  return false;
end;
$$;

-- Kalit: single/multiple/matching/ordering/words — talaba javobi qoidasi bilan bir xil; text — 1–10 ta qabul qilinadigan javob;
-- fill — har bo'sh joy uchun 1–10 ta qabul qilinadigan javob (har biri 1–100 belgi).
create or replace function private.lg_answer_key_valid(p_kind text, p_options jsonb, p_key jsonb) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_item jsonb;
  v_blank jsonb;
begin
  if p_key is null or not private.lg_options_valid(p_kind, p_options) then
    return false;
  end if;
  if p_kind in ('single', 'multiple', 'matching', 'ordering', 'words') then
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
  if p_kind = 'fill' then
    if jsonb_typeof(p_key) <> 'array' or jsonb_array_length(p_key) <> (p_options ->> 'blanks')::integer then
      return false;
    end if;
    for v_blank in select value from jsonb_array_elements(p_key) loop
      if jsonb_typeof(v_blank) <> 'array' or jsonb_array_length(v_blank) not between 1 and 10 then
        return false;
      end if;
      for v_item in select value from jsonb_array_elements(v_blank) loop
        if jsonb_typeof(v_item) <> 'string' or char_length(btrim(v_item #>> '{}')) not between 1 and 100 then
          return false;
        end if;
      end loop;
    end loop;
    return true;
  end if;
  return false;
end;
$$;

-- Baholash (variantlar bilan): ordering — bo'laklar matni bo'yicha (bir xil harf yoki so'z takrorlansa, ularning o'rni
-- almashgani xato hisoblanmaydi); fill — har bo'sh joy normallashtirilgan holda qabul qilinadiganlardan biriga teng;
-- text — L-1 qoidasi; qolganlari — kalit bilan aynan teng.
create function private.lg_grade(p_kind text, p_options jsonb, p_key jsonb, p_answer jsonb) returns boolean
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
    when p_kind = 'ordering' then jsonb_typeof(p_answer) = 'array' and jsonb_array_length(p_answer) = jsonb_array_length(p_key)
      and not exists (
        select 1 from generate_series(0, jsonb_array_length(p_key) - 1) as g(i)
        where (p_options ->> ((p_answer ->> g.i)::integer)) is distinct from (p_options ->> ((p_key ->> g.i)::integer))
      )
    when p_kind = 'fill' then jsonb_typeof(p_answer) = 'array' and jsonb_array_length(p_answer) = jsonb_array_length(p_key)
      and not exists (
        select 1 from generate_series(0, jsonb_array_length(p_key) - 1) as g(i)
        where not exists (
          select 1 from jsonb_array_elements_text(p_key -> g.i) accepted
          where private.lg_normalize(accepted) = private.lg_normalize(p_answer ->> g.i)
        )
      )
    else p_answer = p_key
  end;
$$;

revoke all on function private.lg_grade(text, jsonb, jsonb, jsonb) from public;

-- ---------------------------------------------------------------------------------------------
-- 3. Jadvallar: mavzu maydonlari, mashq → mavzu, sinov doirasi, kodlar, o'qish progressi.
-- ---------------------------------------------------------------------------------------------
-- Kontent kodi (content-templates/README.md): lotin bosh harflari, raqam, chiziqcha, tagchiziq; 2–40 belgi.
create function private.lg_code_valid(p_code text) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_code is null or p_code ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$';
$$;
revoke all on function private.lg_code_valid(text) from public;

alter table public.lg_lectures
  add column objective text not null default '',
  add column source_type text not null default 'expert',
  add column source_ref text not null default '',
  add column code text;
alter table public.lg_lectures
  add constraint lg_lectures_objective check (char_length(objective) <= 1000),
  add constraint lg_lectures_source_type check (source_type = any (private.lg_source_types())),
  add constraint lg_lectures_source_ref check (char_length(source_ref) <= 300),
  add constraint lg_lectures_source_required check (source_type not in ('official_open', 'licensed') or char_length(btrim(source_ref)) >= 3),
  add constraint lg_lectures_code check (private.lg_code_valid(code));
create unique index lg_lectures_code_idx on public.lg_lectures (code) where code is not null;

alter table public.lg_exercises
  add column lecture_id uuid references public.lg_lectures (id) on delete set null,
  add column code text;
alter table public.lg_exercises drop constraint lg_exercises_kind;
alter table public.lg_exercises
  add constraint lg_exercises_kind check (kind in ('single', 'multiple', 'text', 'matching', 'ordering', 'fill', 'words')),
  add constraint lg_exercises_code check (private.lg_code_valid(code));
create unique index lg_exercises_code_idx on public.lg_exercises (code) where code is not null;
create index lg_exercises_lecture_idx on public.lg_exercises (lecture_id) where lecture_id is not null;

-- Mashq izohi (ko'pincha to'g'ri javobni ochadi) jadvaldan to'g'ridan-to'g'ri o'qilmaydi: talaba uni faqat javobdan
-- keyin oladi (lg_answer, yakunlangan sinov natijasi — lg_test_attempt), muharrir — lg_exercise_explanation orqali.
-- Aks holda topshirilmagan kirish/chiqish sinovi savollarining izohi REST orqali oldindan o'qilishi mumkin edi.
-- Ustun darajasidagi huquq: keyingi migratsiyada lg_exercises ga qo'shilgan ustun shu ro'yxatga alohida qo'shiladi.
revoke select on public.lg_exercises from authenticated;
grant select (id, section, kind, prompt, options, difficulty, source_type, source_ref, status, revision, created_by, updated_by,
  published_by, first_published_at, published_at, created_at, updated_at, audience, lecture_id, code)
  on public.lg_exercises to authenticated;

alter table public.lg_tests
  add column section text,
  add column lecture_id uuid references public.lg_lectures (id) on delete set null,
  add column code text;
alter table public.lg_tests
  add constraint lg_tests_section check (section is null or section = any (private.lg_sections())),
  add constraint lg_tests_code check (private.lg_code_valid(code));
create unique index lg_tests_code_idx on public.lg_tests (code) where code is not null;
create index lg_tests_lecture_idx on public.lg_tests (lecture_id) where lecture_id is not null;

create table public.lg_lecture_progress (
  student_id uuid not null references public.profiles (id),
  lecture_id uuid not null references public.lg_lectures (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (student_id, lecture_id)
);
comment on table public.lg_lecture_progress is 'L moduli: talaba «o''rganildi» deb belgilagan mavzular (ma''ruzalar).';
create index lg_lecture_progress_lecture_idx on public.lg_lecture_progress (lecture_id);
alter table public.lg_lecture_progress enable row level security;
create policy lg_lecture_progress_select_own on public.lg_lecture_progress for select to authenticated
  using (student_id = (select auth.uid()) and (select private.is_active()));
revoke all on public.lg_lecture_progress from anon, authenticated;
grant select on public.lg_lecture_progress to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Kalitni yashirish qoidasi.
-- ---------------------------------------------------------------------------------------------
-- Talabaga mashq kaliti (to'g'ri javob, izoh, to'g'ri/noto'g'ri belgisi) ko'rsatilmaydi:
--   * mashq uning muddati o'tmagan ochiq urinishida bo'lsa;
--   * yoki u hali topshirmagan kirish/chiqish sinovida bo'lsa — sinov istalgan holatda (qoralamadagi yakuniy sinov keyin
--     nashr qilinadi, arxivdagisi qayta nashr qilinishi mumkin), lekin mashq kamida bitta nashr qilingan yoki arxivdagi
--     kirish/chiqish sinovida bo'lishi sharti bilan (faqat qoralamadagi sinov boshqa natijalarni abadiy yashirmasin).
-- Kirish/chiqish sinovi savollari faqat `test` doirasida (lg_save_test), shuning uchun mashq sifatida ham ochilmaydi.
create function private.lg_key_hidden(p_student uuid, p_exercise uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lg_test_attempts t
    join public.lg_test_items i on i.test_id = t.test_id and i.exercise_id = p_exercise
    where t.student_id = p_student and t.status = 'in_progress' and (t.deadline is null or now() <= t.deadline + interval '15 seconds')
  ) or (
    exists (
      select 1 from public.lg_tests t
      join public.lg_test_items i on i.test_id = t.id and i.exercise_id = p_exercise
      where t.purpose in ('pre', 'post')
        and not exists (select 1 from public.lg_test_attempts a where a.test_id = t.id and a.student_id = p_student and a.status = 'submitted')
    ) and exists (
      select 1 from public.lg_tests t
      join public.lg_test_items i on i.test_id = t.id and i.exercise_id = p_exercise
      where t.purpose in ('pre', 'post') and t.status <> 'draft'
    )
  );
$$;
revoke all on function private.lg_key_hidden(uuid, uuid) from public;

-- Urinish natijasi (ball, to'g'ri/noto'g'ri) yashirin: sinovning birorta savoli kaliti talabaga hali yashirin bo'lsa.
-- Aks holda umumiy ball ham kalitni ochib qo'yadi (masalan, 5/5 — hamma javob to'g'ri).
create function private.lg_result_hidden(p_student uuid, p_test uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lg_test_items i where i.test_id = p_test and private.lg_key_hidden(p_student, i.exercise_id)
  );
$$;
revoke all on function private.lg_result_hidden(uuid, uuid) from public;

-- Indeks — faqat butun son yozuvi (`1.0` emas): aks holda takrorlanish tekshiruvi (`1` va `1.0` — har xil matn)
-- chetlab o'tiladi va baholashdagi `::integer` xato beradi (talabaning urinishi yakunlanmay qoladi).
create or replace function private.lg_index_valid(p_value jsonb, p_count integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and jsonb_typeof(p_value) = 'number'
    and (p_value #>> '{}') ~ '^[0-9]{1,6}$'
    and (p_value #>> '{}')::integer < p_count;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Mavzu (ma'ruza) funksiyalari.
-- ---------------------------------------------------------------------------------------------
drop function public.lg_save_lecture(uuid, integer, text, text, text, integer);

create function public.lg_save_lecture(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_title text,
  p_body text,
  p_position integer,
  p_objective text,
  p_source_type text,
  p_source_ref text,
  p_code text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_lectures;
  v_ref text := btrim(coalesce(p_source_ref, ''));
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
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
  if char_length(btrim(coalesce(p_objective, ''))) > 1000 then
    raise exception 'invalid' using errcode = '22023', hint = 'objective';
  end if;
  if p_source_type is null or not (p_source_type = any (private.lg_source_types())) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_type';
  end if;
  if char_length(v_ref) > 300 or (p_source_type in ('official_open', 'licensed') and char_length(v_ref) < 3) then
    raise exception 'invalid' using errcode = '22023', hint = 'source_ref';
  end if;
  if not private.lg_code_valid(v_code) or exists (
    select 1 from public.lg_lectures l where l.code = v_code and l.id is distinct from p_id
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if p_id is null then
    insert into public.lg_lectures (section, title, body, position, objective, source_type, source_ref, code, created_by, updated_by)
    values (p_section, btrim(p_title), btrim(p_body), coalesce(p_position, 0), btrim(coalesce(p_objective, '')), p_source_type, v_ref, v_code, v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.lecture_created', 'lg_lecture', v_row.id::text, jsonb_build_object('section', p_section, 'source_type', p_source_type));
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
    -- Bo'limi o'zgarsa, unga bog'langan mashqlar ham shu bo'limda bo'lishi kerak.
    if p_section <> v_row.section and exists (select 1 from public.lg_exercises e where e.lecture_id = p_id) then
      raise exception 'invalid' using errcode = '22023', hint = 'section';
    end if;
    update public.lg_lectures l
       set section = p_section, title = btrim(p_title), body = btrim(p_body), position = coalesce(p_position, 0),
           objective = btrim(coalesce(p_objective, '')), source_type = p_source_type, source_ref = v_ref, code = v_code,
           updated_by = v_user, revision = l.revision + 1, updated_at = now()
     where l.id = p_id
     returning * into v_row;
    perform private.audit('linguistics.lecture_updated', 'lg_lecture', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Talaba mavzuni «o'rganildi» deb belgilaydi yoki belgini olib tashlaydi (faqat nashr qilingan mavzu).
create function public.lg_mark_lecture(p_lecture uuid, p_done boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not exists (select 1 from public.lg_lectures l where l.id = p_lecture and l.status = 'published') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if coalesce(p_done, false) then
    insert into public.lg_lecture_progress (student_id, lecture_id) values (v_user, p_lecture) on conflict do nothing;
  else
    delete from public.lg_lecture_progress p where p.student_id = v_user and p.lecture_id = p_lecture;
  end if;
end;
$$;

-- Nashr qilingan mavzular (bo'lim tartibida) va joriy talabaning holati: o'rganildimi, mavzu mashqlari, o'zlashtirilgani.
create function public.lg_topics()
returns table (
  lecture_id uuid, section text, title text, objective text, sort_order integer,
  done boolean, exercises integer, attempted integer, mastered integer, tests integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select l.id, l.section, l.title, l.objective, l.position,
         exists (select 1 from public.lg_lecture_progress p where p.student_id = (select auth.uid()) and p.lecture_id = l.id),
         (select count(*)::integer from public.lg_exercises e where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest x join public.lg_exercises e on e.id = x.exercise_id
           where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice'),
         (select count(*)::integer from latest x join public.lg_exercises e on e.id = x.exercise_id
           where e.lecture_id = l.id and e.status = 'published' and e.audience = 'practice' and x.correct),
         (select count(*)::integer from public.lg_tests t where t.lecture_id = l.id and t.status = 'published')
    from public.lg_lectures l
    join unnest(private.lg_sections()) with ordinality as s(section, ord) on s.section = l.section
   where l.status = 'published' and (select private.is_active())
   order by s.ord, l.position, l.created_at;
$$;

-- ---------------------------------------------------------------------------------------------
-- 6. Mashq funksiyalari: mavzu, kod, yangi turlar, kalitni yashirish.
-- ---------------------------------------------------------------------------------------------
drop function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text);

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
  p_audience text,
  p_lecture uuid,
  p_code text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_exercises;
  v_options jsonb := coalesce(p_options, case when p_kind in ('matching', 'fill') then '{}'::jsonb else '[]'::jsonb end);
  v_ref text := btrim(coalesce(p_source_ref, ''));
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if p_kind is null or p_kind not in ('single', 'multiple', 'text', 'matching', 'ordering', 'fill', 'words') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if char_length(btrim(coalesce(p_prompt, ''))) not between 3 and 2000 then
    raise exception 'invalid' using errcode = '22023', hint = 'prompt';
  end if;
  -- Bo'sh joy mashqi: savol matnidagi `___` (3 va undan ko'p tagchiziq) soni variantlardagi bo'sh joylar soniga teng.
  if p_kind = 'fill' and (
    (select count(*) from regexp_matches(p_prompt, '_{3,}', 'g')) not between 1 and 10
    or (select count(*) from regexp_matches(p_prompt, '_{3,}', 'g')) <> coalesce((v_options ->> 'blanks')::integer, -1)
  ) then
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
  if p_lecture is not null and not exists (select 1 from public.lg_lectures l where l.id = p_lecture and l.section = p_section) then
    raise exception 'invalid' using errcode = '22023', hint = 'lecture';
  end if;
  if not private.lg_code_valid(v_code) or exists (
    select 1 from public.lg_exercises e where e.code = v_code and e.id is distinct from p_id
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if p_id is null then
    insert into public.lg_exercises (section, kind, prompt, options, explanation, difficulty, source_type, source_ref, audience, lecture_id, code, created_by, updated_by)
    values (p_section, p_kind, btrim(p_prompt), v_options, coalesce(p_explanation, ''), p_difficulty, p_source_type, v_ref, p_audience, p_lecture, v_code, v_user, v_user)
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
           audience = p_audience, lecture_id = p_lecture, code = v_code, updated_by = v_user, revision = e.revision + 1, updated_at = now()
     where e.id = p_id
     returning * into v_row;
    insert into public.lg_exercise_keys (exercise_id, answer) values (v_row.id, p_answer)
      on conflict (exercise_id) do update set answer = excluded.answer;
    perform private.audit('linguistics.exercise_updated', 'lg_exercise', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Mashq javobi: L-2 qoidalari; kaliti yashirin mashq (ochiq urinish yoki topshirilmagan kirish/chiqish sinovida) — hint `in_test`.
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
  if private.lg_key_hidden(v_user, p_exercise) then
    raise exception 'exercise is in an open test' using errcode = 'PL002', hint = 'in_test';
  end if;
  if (select count(*) from public.lg_attempts a where a.student_id = v_user and a.exercise_id = p_exercise and a.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many attempts' using errcode = 'PL002', hint = 'rate';
  end if;
  if not private.lg_answer_valid(v_ex.kind, v_ex.options, p_answer) then
    raise exception 'invalid' using errcode = '22023', hint = 'answer';
  end if;
  select k.answer into v_key from public.lg_exercise_keys k where k.exercise_id = p_exercise;
  v_correct := private.lg_grade(v_ex.kind, v_ex.options, v_key, p_answer);
  insert into public.lg_attempts (exercise_id, student_id, answer, correct) values (p_exercise, v_user, p_answer, v_correct);
  return query select v_correct, v_key, v_ex.explanation;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 7. Sinov funksiyalari: doira (mavzu / bo'lim / umumiy), kod, savollarni bo'lishish qoidasi, kalitni yashirish.
-- ---------------------------------------------------------------------------------------------
drop function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[]);

create function public.lg_save_test(
  p_id uuid,
  p_revision integer,
  p_title text,
  p_description text,
  p_purpose text,
  p_time_limit integer,
  p_items uuid[],
  p_section text,
  p_lecture uuid,
  p_code text
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_tests;
  v_items uuid[] := coalesce(p_items, '{}'::uuid[]);
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_lecture public.lg_lectures;
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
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
  if v_section is not null and not (v_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  -- Mavzu testi: bo'lim mavzudan olinadi (berilgan bo'lim boshqa bo'lsa — xato).
  if p_lecture is not null then
    select * into v_lecture from public.lg_lectures l where l.id = p_lecture;
    if not found then
      raise exception 'invalid' using errcode = '22023', hint = 'lecture';
    end if;
    if v_section is not null and v_section <> v_lecture.section then
      raise exception 'invalid' using errcode = '22023', hint = 'section';
    end if;
    v_section := v_lecture.section;
  end if;
  if not private.lg_code_valid(v_code) or exists (
    select 1 from public.lg_tests t where t.code = v_code and t.id is distinct from p_id
  ) then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if cardinality(v_items) > 100 or array_position(v_items, null) is not null
     or (select count(distinct item) from unnest(v_items) item) <> cardinality(v_items)
     or (select count(*) from public.lg_exercises e where e.id = any (v_items) and e.status = 'published') <> cardinality(v_items) then
    raise exception 'invalid' using errcode = '22023', hint = 'items';
  end if;
  -- Kirish/chiqish sinovi savollari — faqat `test` doirasidagi mashqlar: bo'lim mashqi sifatida talaba ularning kalitini
  -- sinovdan oldin bilib olmasligi kerak.
  if p_purpose in ('pre', 'post') and exists (
    select 1 from public.lg_exercises e where e.id = any (v_items) and e.audience <> 'test'
  ) then
    raise exception 'pre/post items must be test-only exercises' using errcode = 'PL002', hint = 'test_audience';
  end if;
  if p_id is null then
    insert into public.lg_tests (title, description, purpose, time_limit_minutes, section, lecture_id, code, created_by, updated_by)
    values (btrim(p_title), coalesce(p_description, ''), p_purpose, p_time_limit, v_section, p_lecture, v_code, v_user, v_user)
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
           section = v_section, lecture_id = p_lecture, code = v_code,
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

-- Holat: L-2 qoidalari + nashrda kirish/chiqish sinovi savollari qayta topshiriladigan (mashq, diagnostika) nashr
-- qilingan yoki arxivdagi sinovda bo'lmasligi kerak va aksincha (hint `shared`) — aks holda kalitni qayta topshirib bilib olish mumkin.
create or replace function public.lg_set_test_status(p_id uuid, p_status text) returns integer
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
  -- Nashrlar ketma-ket: ikki sinov bir vaqtda nashr qilinsa, `shared` tekshiruvi bir-birining qoralamasini ko'rib o'tib ketmasin
  -- (READ COMMITTED: qulfdan keyingi so'rovlar oldingi tranzaksiya natijasini ko'radi).
  if p_status = 'published' then
    perform pg_advisory_xact_lock(hashtext('public.lg_set_test_status:publish'));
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
  if p_status = 'published' and v_row.purpose in ('pre', 'post') and exists (
    select 1 from public.lg_test_items i join public.lg_exercises e on e.id = i.exercise_id where i.test_id = p_id and e.audience <> 'test'
  ) then
    raise exception 'pre/post items must be test-only exercises' using errcode = 'PL002', hint = 'test_audience';
  end if;
  if p_status = 'published' and exists (
    select 1 from public.lg_test_items i
    join public.lg_test_items j on j.exercise_id = i.exercise_id and j.test_id <> i.test_id
    join public.lg_tests o on o.id = j.test_id and o.status <> 'draft'
    where i.test_id = p_id and (v_row.purpose in ('pre', 'post')) <> (o.purpose in ('pre', 'post'))
  ) then
    raise exception 'items shared with a retakeable test' using errcode = 'PL002', hint = 'shared';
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

create or replace function private.lg_finalize_attempt(p_attempt uuid) returns void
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
     set correct = private.lg_grade(e.kind, e.options, k.answer, ans.answer)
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
   where ans.attempt_id = p_attempt and not private.lg_key_hidden(v_attempt.student_id, ans.exercise_id)
   order by i.position;
end;
$$;

-- L-2 dagi 3 argumentli baholash endi ishlatilmaydi (barcha chaqiruvlar variantlar bilan).
drop function private.lg_grade(text, jsonb, jsonb);

drop function public.lg_tests_overview();

create function public.lg_tests_overview()
returns table (
  id uuid, title text, description text, purpose text, time_limit_minutes integer, items integer,
  active_attempt uuid, submitted integer, last_score integer, last_total integer, can_start boolean,
  section text, lecture_id uuid, lecture_title text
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
         case when hide.hidden then null else last.score end,
         case when hide.hidden then null else last.total end,
         t.purpose not in ('pre', 'post') or not exists (
           select 1 from public.lg_test_attempts a where a.test_id = t.id and a.student_id = v_user and a.status = 'submitted'
         ),
         t.section, t.lecture_id,
         (select l.title from public.lg_lectures l where l.id = t.lecture_id and l.status = 'published')
    from public.lg_tests t
    left join lateral (
      select a.score, a.total from public.lg_test_attempts a
      where a.test_id = t.id and a.student_id = v_user and a.status = 'submitted'
      order by a.submitted_at desc limit 1
    ) last on true
    cross join lateral (select private.lg_result_hidden(v_user, t.id) as hidden) hide
   where t.status = 'published'
   order by t.published_at desc nulls last, t.created_at desc;
end;
$$;

-- Urinish: L-2 + sinov doirasi; natija yashirin bo'lsa (lg_result_hidden) ball, to'g'ri/noto'g'ri, kalit va izoh o'rniga
-- `result_hidden: true` va savollarda `hidden: true`.
create or replace function public.lg_test_attempt(p_attempt uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_attempt public.lg_test_attempts;
  v_test public.lg_tests;
  v_done boolean;
  v_hidden boolean;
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
  -- Natija yashirin bo'lsa: ball ham, har bir savolning to'g'ri/noto'g'ri belgisi ham berilmaydi (faqat o'z javobi).
  v_hidden := v_done and private.lg_result_hidden(v_user, v_test.id);
  return jsonb_build_object(
    'id', v_attempt.id,
    'test_id', v_test.id,
    'title', v_test.title,
    'description', v_test.description,
    'purpose', v_test.purpose,
    'section', v_test.section,
    'lecture_id', v_test.lecture_id,
    'time_limit_minutes', v_test.time_limit_minutes,
    'status', v_attempt.status,
    'started_at', v_attempt.started_at,
    'deadline', v_attempt.deadline,
    'submitted_at', v_attempt.submitted_at,
    'score', case when v_hidden then null else v_attempt.score end,
    'total', case when v_hidden then null else v_attempt.total end,
    'result_hidden', v_hidden,
    'now', now(),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'exercise_id', e.id, 'position', i.position, 'section', e.section, 'kind', e.kind, 'prompt', e.prompt,
          'options', e.options, 'difficulty', e.difficulty, 'source_type', e.source_type, 'source_ref', e.source_ref,
          'answer', ans.answer
        ) || case
          when not v_done then '{}'::jsonb
          when v_hidden then jsonb_build_object('hidden', true)
          else jsonb_build_object('correct', coalesce(ans.correct, false), 'correct_answer', k.answer, 'explanation', e.explanation)
        end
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

-- ---------------------------------------------------------------------------------------------
-- 8. Admin monitoringi: bo'limlar kesimida kontent va natijalar, talabalar o'zlashtirishi (faqat Admin).
-- ---------------------------------------------------------------------------------------------
create function public.lg_admin_overview() returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return jsonb_build_object(
    'sections', (
      select jsonb_agg(jsonb_build_object(
        'section', s.section,
        'lectures_published', (select count(*) from public.lg_lectures l where l.section = s.section and l.status = 'published'),
        'lectures_draft', (select count(*) from public.lg_lectures l where l.section = s.section and l.status = 'draft'),
        'exercises_published', (select count(*) from public.lg_exercises e where e.section = s.section and e.status = 'published'),
        'exercises_draft', (select count(*) from public.lg_exercises e where e.section = s.section and e.status = 'draft'),
        'tests_published', (select count(*) from public.lg_tests t where t.section = s.section and t.status = 'published'),
        'answers', (select count(*) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section),
        'correct', (select count(*) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section and a.correct),
        'learners', (select count(distinct a.student_id) from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id where e.section = s.section)
      ) order by s.ord)
      from unnest(private.lg_sections()) with ordinality as s(section, ord)
    ),
    'totals', jsonb_build_object(
      'learners', (select count(*) from (
        select a.student_id from public.lg_attempts a
        union select p.student_id from public.lg_lecture_progress p
        union select t.student_id from public.lg_test_attempts t
      ) u),
      'active_7d', (select count(*) from (
        select a.student_id from public.lg_attempts a where a.created_at > now() - interval '7 days'
        union select p.student_id from public.lg_lecture_progress p where p.completed_at > now() - interval '7 days'
        union select t.student_id from public.lg_test_attempts t where t.started_at > now() - interval '7 days'
      ) u),
      'tests_submitted', (select count(*) from public.lg_test_attempts t where t.status = 'submitted'),
      'average_test_percent', (select round(avg(t.score * 100.0 / t.total)) from public.lg_test_attempts t where t.status = 'submitted' and t.total > 0)
    ),
    'students', coalesce((
      select jsonb_agg(row_to_json(x)::jsonb order by x.last_active desc nulls last)
      from (
        select p.id, p.username, p.is_test_account,
               (select count(distinct a.exercise_id) from public.lg_attempts a where a.student_id = p.id) as answered,
               (select count(*) from (
                  select distinct on (a.exercise_id) a.correct from public.lg_attempts a where a.student_id = p.id order by a.exercise_id, a.seq desc
                ) l where l.correct) as mastered,
               (select round(avg(case when a.correct then 100.0 else 0 end)) from public.lg_attempts a where a.student_id = p.id) as accuracy,
               (select count(*) from public.lg_lecture_progress lp where lp.student_id = p.id) as topics_done,
               (select count(*) from public.lg_test_attempts t where t.student_id = p.id and t.status = 'submitted') as tests_submitted,
               (select round(avg(t.score * 100.0 / t.total)) from public.lg_test_attempts t where t.student_id = p.id and t.status = 'submitted' and t.total > 0) as test_percent,
               greatest(
                 (select max(a.created_at) from public.lg_attempts a where a.student_id = p.id),
                 (select max(lp.completed_at) from public.lg_lecture_progress lp where lp.student_id = p.id),
                 (select max(t.started_at) from public.lg_test_attempts t where t.student_id = p.id)
               ) as last_active
          from public.profiles p
         where p.id in (
           select a.student_id from public.lg_attempts a
           union select lp.student_id from public.lg_lecture_progress lp
           union select t.student_id from public.lg_test_attempts t
         )
         order by last_active desc nulls last
         limit 500
      ) x
    ), '[]'::jsonb)
  );
end;
$$;

-- Muharrir uchun: mashq izohi (faqat Admin yoki biriktirilgan Expert; talabaga — javobdan keyin, boshqa funksiyalarda).
create function public.lg_exercise_explanation(p_id uuid) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_explanation text;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select e.explanation into v_explanation from public.lg_exercises e where e.id = p_id;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return v_explanation;
end;
$$;

-- Talabaning yakunlangan urinishlari (tarix): ball — natija yashirin bo'lmasa. Jadvaldagi ball va to'g'ri/noto'g'ri
-- ustunlari API'ga yopiq (quyida), aks holda yashirin natijani to'g'ridan-to'g'ri o'qib bo'lardi.
create function public.lg_my_attempts()
returns table (id uuid, test_id uuid, title text, purpose text, submitted_at timestamptz, score integer, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, t.id, t.title, t.purpose, a.submitted_at,
         case when h.hidden then null else a.score end,
         case when h.hidden then null else a.total end
    from public.lg_test_attempts a
    join public.lg_tests t on t.id = a.test_id
    cross join lateral (select private.lg_result_hidden(a.student_id, a.test_id) as hidden) h
   where a.student_id = (select auth.uid()) and a.status = 'submitted' and private.is_active()
   order by a.submitted_at desc
   limit 50;
$$;

-- ---------------------------------------------------------------------------------------------
-- Sinovni topshirish (L-2 dan): qaytariladigan ball yashirin natijada niqoblanadi.
create or replace function public.lg_submit_test(p_attempt uuid, p_answers jsonb) returns table (score integer, total integer)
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
  -- Takroriy chaqiruv ham natijani ochmasin: yashirin bo'lsa ball va jami null.
  return query
    select case when hide.hidden then null else a.score end, case when hide.hidden then null else a.total end
      from public.lg_test_attempts a
      cross join lateral (select private.lg_result_hidden(v_user, a.test_id) as hidden) hide
     where a.id = p_attempt;
end;
$$;

-- 9. Huquqlar.
-- ---------------------------------------------------------------------------------------------
-- Natija ustunlari (ball, to'g'ri/noto'g'ri) API'ga yopiq: talaba ularni faqat lg_test_attempt, lg_tests_overview va
-- lg_my_attempts orqali oladi — u yerda yashirin natija niqoblanadi.
revoke select on public.lg_test_attempts from authenticated;
grant select (id, test_id, student_id, status, started_at, deadline, submitted_at) on public.lg_test_attempts to authenticated;
revoke select on public.lg_test_answers from authenticated;
grant select (attempt_id, exercise_id, answer, updated_at) on public.lg_test_answers to authenticated;

revoke all on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text) from public;
revoke all on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) from public;
revoke all on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) from public;
revoke all on function public.lg_mark_lecture(uuid, boolean) from public;
revoke all on function public.lg_topics() from public;
revoke all on function public.lg_tests_overview() from public;
revoke all on function public.lg_admin_overview() from public;
revoke all on function public.lg_exercise_explanation(uuid) from public;
revoke all on function public.lg_my_attempts() from public;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text) to authenticated;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) to authenticated;
grant execute on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) to authenticated;
grant execute on function public.lg_mark_lecture(uuid, boolean) to authenticated;
grant execute on function public.lg_topics() to authenticated;
grant execute on function public.lg_tests_overview() to authenticated;
grant execute on function public.lg_admin_overview() to authenticated;
grant execute on function public.lg_exercise_explanation(uuid) to authenticated;
grant execute on function public.lg_my_attempts() to authenticated;
