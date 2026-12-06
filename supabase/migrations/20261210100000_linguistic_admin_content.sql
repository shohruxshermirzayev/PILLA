-- L-1 kontentini Admin to'liq boshqaradi (D-76).
--
-- (1) Bo'limlar bazada: `lg_sections` (kod, tartib, 4 tilda nom va tavsif, faol/arxiv). Avval 11 bo'lim kodda qattiq
--     yozilgan edi (CHECK cheklovlari, `private.lg_sections()`); endi kontent jadvallari bo'limga tashqi kalit bilan bog'lanadi,
--     `private.lg_sections()` faol bo'limlarni tartib bo'yicha qaytaradi (mavjud funksiyalar o'zgarmay ishlaydi). Mavjud 11 bo'lim
--     shu nomlar bilan ko'chiriladi. Admin bo'lim qo'shadi, tahrirlaydi, tartiblaydi, arxivlaydi; bo'sh bo'limni o'chiradi.
-- (2) Kichik mavzular: `lg_lectures.parent_id` (bir daraja; ota mavzu shu bo'limda va o'zi kichik mavzu emas).
-- (3) Tartib: `lg_reorder` — bo'limlar, mavzular (bir ota ostida) va mashqlar (bir mavzu yoki bo'lim ichida);
--     `lg_exercises.position` qo'shildi (mavjud tartib — qiyinlik, so'ng yaratilgan vaqt — saqlanadi). Tartib o'zgarishi matn
--     emas: tarixga yozilmaydi va ekspert belgisini o'chirmaydi (reviziya oshadi — ochiq muharrir eskirganini biladi).
-- (4) Holat «ekspert ko'rigida» (`review`): qoralama ↔ ko'rik — muharrir (Admin yoki L Expert'i); nashr — faqat Admin.
--     Talabaga faqat `published` ko'rinadi (RLS o'zgarmaydi). Ekspert belgisi (`lg_set_expert_review`) avvalgidek faqat Expert'da.
-- (5) Tarixdan tiklash: `lg_restore_revision` — tanlangan versiya odatdagi saqlash funksiyasi orqali yoziladi (barcha
--     tekshiruvlar, faqat qoralama, eskirish nazorati); joriy versiya tarixga tushadi, ekspert belgisi o'chadi.
-- (6) Testlar tarixi (savollar ro'yxati bilan) va yozma topshiriqni o'chirish (hech qachon nashr qilinmagan, javobsiz qoralama).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Bo'limlar
-- ---------------------------------------------------------------------------------------------------------------
-- 4 tildagi matn: faqat uz, uz-Cyrl, ru, en kalitlari, qiymatlar — matn, uzunlik chegarasi; nom uchun o'zbekcha (lotin) majburiy.
create function private.lg_i18n_valid(p jsonb, p_max integer, p_required boolean) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null and jsonb_typeof(p) = 'object'
     and not exists (select 1 from jsonb_object_keys(p) k where k not in ('uz', 'uz-Cyrl', 'ru', 'en'))
     and not exists (select 1 from jsonb_each(p) e where jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > p_max)
     and (not p_required or char_length(btrim(coalesce(p ->> 'uz', ''))) >= 2);
$$;
revoke all on function private.lg_i18n_valid(jsonb, integer, boolean) from public;

-- Bo'sh qiymatlar olib tashlanadi, chetdagi bo'shliqlar kesiladi.
create function private.lg_i18n_clean(p jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(e.key, btrim(e.value #>> '{}')) filter (where btrim(e.value #>> '{}') <> ''), '{}'::jsonb)
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
   where jsonb_typeof(e.value) = 'string';
$$;
revoke all on function private.lg_i18n_clean(jsonb) from public;

create table public.lg_sections (
  code text primary key constraint lg_sections_code check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  position integer not null default 0 constraint lg_sections_position check (position between 0 and 999),
  title jsonb not null constraint lg_sections_title check (private.lg_i18n_valid(title, 120, true)),
  description jsonb not null default '{}'::jsonb constraint lg_sections_description check (private.lg_i18n_valid(description, 1000, false)),
  status text not null default 'active' constraint lg_sections_status check (status in ('active', 'archived')),
  created_by uuid references public.profiles (id),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lg_sections_order_idx on public.lg_sections (position, code);
alter table public.lg_sections enable row level security;
revoke all on table public.lg_sections from anon, authenticated;
grant select on table public.lg_sections to authenticated;
-- Faol bo'limlar — faol foydalanuvchilarga; arxivdagilari — muharrirlarga.
create policy lg_sections_select on public.lg_sections for select to authenticated
  using ((status = 'active' and (select private.is_active())) or (select private.lg_can_edit()));

insert into public.lg_sections (code, position, title) values
  ('alphabet', 1, '{"uz": "Alifbo va yozuv", "uz-Cyrl": "Алифбо ва ёзув", "ru": "Алфавит и письмо", "en": "Alphabet and writing"}'::jsonb),
  ('phonetics', 2, '{"uz": "Fonetika", "uz-Cyrl": "Фонетика", "ru": "Фонетика", "en": "Phonetics"}'::jsonb),
  ('orthography', 3, '{"uz": "Orfoepiya va imlo", "uz-Cyrl": "Орфоэпия ва имло", "ru": "Орфоэпия и орфография", "en": "Orthoepy and spelling"}'::jsonb),
  ('lexicology', 4, '{"uz": "Leksikologiya va frazeologiya", "uz-Cyrl": "Лексикология ва фразеология", "ru": "Лексикология и фразеология", "en": "Lexicology and phraseology"}'::jsonb),
  ('morphemics', 5, '{"uz": "Morfemika", "uz-Cyrl": "Морфемика", "ru": "Морфемика", "en": "Morphemics"}'::jsonb),
  ('word_formation', 6, '{"uz": "Soʻz yasalishi", "uz-Cyrl": "Сўз ясалиши", "ru": "Словообразование", "en": "Word formation"}'::jsonb),
  ('morphology', 7, '{"uz": "Morfologiya", "uz-Cyrl": "Морфология", "ru": "Морфология", "en": "Morphology"}'::jsonb),
  ('syntax', 8, '{"uz": "Sintaksis", "uz-Cyrl": "Синтаксис", "ru": "Синтаксис", "en": "Syntax"}'::jsonb),
  ('punctuation', 9, '{"uz": "Punktuatsiya", "uz-Cyrl": "Пунктуация", "ru": "Пунктуация", "en": "Punctuation"}'::jsonb),
  ('text', 10, '{"uz": "Matn va nutq madaniyati", "uz-Cyrl": "Матн ва нутқ маданияти", "ru": "Текст и культура речи", "en": "Text and speech culture"}'::jsonb),
  ('methodology', 11, '{"uz": "Boshlangʻich taʼlim metodikasi", "uz-Cyrl": "Бошланғич таълим методикаси", "ru": "Методика начального обучения", "en": "Primary teaching methodology"}'::jsonb);

-- Kontent jadvallari bo'limga tashqi kalit bilan (avvalgi CHECK cheklovlari o'rniga).
alter table public.lg_lectures drop constraint lg_lectures_section,
  add constraint lg_lectures_section_fkey foreign key (section) references public.lg_sections (code);
alter table public.lg_exercises drop constraint lg_exercises_section,
  add constraint lg_exercises_section_fkey foreign key (section) references public.lg_sections (code);
alter table public.lg_essay_tasks drop constraint lg_essay_tasks_section,
  add constraint lg_essay_tasks_section_fkey foreign key (section) references public.lg_sections (code);
alter table public.lg_tests drop constraint lg_tests_section,
  add constraint lg_tests_section_fkey foreign key (section) references public.lg_sections (code);
create index lg_tests_section_idx on public.lg_tests (section);

-- Faol bo'limlar tartib bo'yicha: saqlash tekshiruvlari va `lg_progress`, `lg_topics`, `lg_admin_overview` shu ro'yxatdan.
create or replace function private.lg_sections() returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.code order by s.position, s.code), '{}'::text[]) from public.lg_sections s where s.status = 'active';
$$;
revoke all on function private.lg_sections() from public;

-- ---------------------------------------------------------------------------------------------------------------
-- 2–3. Kichik mavzular va mashqlar tartibi
-- ---------------------------------------------------------------------------------------------------------------
alter table public.lg_lectures add column parent_id uuid references public.lg_lectures (id) on delete restrict,
  add constraint lg_lectures_parent_not_self check (parent_id is distinct from id);
create index lg_lectures_parent_idx on public.lg_lectures (parent_id, position) where parent_id is not null;

alter table public.lg_exercises add column position integer not null default 0,
  add constraint lg_exercises_position check (position between 0 and 9999);
-- Mavjud tartib (qiyinlik, so'ng yaratilgan vaqt) mavzu yoki bo'lim ichida saqlanadi. Bu yangilash matnni o'zgartirmaydi:
-- tarix va ekspert belgisi triggerlari vaqtincha o'chiriladi.
alter table public.lg_exercises disable trigger lg_exercises_record_revision;
alter table public.lg_exercises disable trigger lg_exercises_clear_expert_review;
update public.lg_exercises e set position = o.n
  from (select x.id, row_number() over (partition by x.section, x.lecture_id order by x.difficulty, x.created_at, x.id)::integer as n
          from public.lg_exercises x) o
 where o.id = e.id;
alter table public.lg_exercises enable trigger lg_exercises_record_revision;
alter table public.lg_exercises enable trigger lg_exercises_clear_expert_review;
create index lg_exercises_order_idx on public.lg_exercises (lecture_id, position);
grant select (position) on public.lg_exercises to authenticated;

-- Yangi mashq o'z guruhining oxiriga qo'yiladi.
create function private.lg_exercise_position() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.position = 0 then
    new.position := least(9999, coalesce((
      select max(e.position) from public.lg_exercises e
       where e.section = new.section and e.lecture_id is not distinct from new.lecture_id), 0) + 1);
  end if;
  return new;
end;
$$;
revoke all on function private.lg_exercise_position() from public;
create trigger lg_exercises_position before insert on public.lg_exercises
  for each row execute function private.lg_exercise_position();

-- Arxivdagi bo'limda chop etilgan kontent bo'lmaydi. Talabaga ko'rinish (RLS) va javob berish (lg_answer, lg_start_test,
-- lg_submit_essay, lg_mark_lecture) faqat «published» holatiga qaraydi, shuning uchun bu qoida bazaning o'zida saqlanadi:
-- arxivdagi bo'limga chop etib bo'lmaydi, chop etilgan kontenti bor bo'limni arxivlab bo'lmaydi (lg_set_section_status).
-- «for share» — bir vaqtda arxivlash va chop etish poygasida ikkinchisi birinchisining natijasini ko'radi.
create function private.lg_section_publish_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.section is not null then
    perform 1 from public.lg_sections s where s.code = new.section and s.status = 'active' for share;
    if not found then
      raise exception 'invalid state' using errcode = 'PL002', hint = 'section_archived';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.lg_section_publish_guard() from public;
create trigger lg_lectures_section_active before insert or update of status, section on public.lg_lectures
  for each row execute function private.lg_section_publish_guard();
create trigger lg_exercises_section_active before insert or update of status, section on public.lg_exercises
  for each row execute function private.lg_section_publish_guard();
create trigger lg_tests_section_active before insert or update of status, section on public.lg_tests
  for each row execute function private.lg_section_publish_guard();
create trigger lg_essay_tasks_section_active before insert or update of status, section on public.lg_essay_tasks
  for each row execute function private.lg_section_publish_guard();

-- Tartib (position) matn emas: tarixga yozilmaydi.
create or replace function private.lg_revision_content(p_row jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_row - array[
    'id', 'status', 'revision', 'created_by', 'updated_by', 'published_by', 'first_published_at', 'published_at',
    'created_at', 'updated_at', 'expert_reviewed_by', 'expert_reviewed_at', 'position'
  ];
$$;

-- Ekspert belgisi matn o'zgarganda o'chadi; faqat tartib o'zgarsa (reviziya oshgan, matn bir xil) — qoladi.
create or replace function private.lg_clear_expert_review() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revision is distinct from old.revision and new.status = old.status
     and not (to_jsonb(new) -> 'position' is distinct from to_jsonb(old) -> 'position'
              and private.lg_revision_content(to_jsonb(new)) = private.lg_revision_content(to_jsonb(old))) then
    new.expert_reviewed_by := null;
    new.expert_reviewed_at := null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. «Ekspert ko'rigida» holati
-- ---------------------------------------------------------------------------------------------------------------
alter table public.lg_lectures drop constraint lg_lectures_status,
  add constraint lg_lectures_status check (status in ('draft', 'review', 'published', 'archived'));
alter table public.lg_exercises drop constraint lg_exercises_status,
  add constraint lg_exercises_status check (status in ('draft', 'review', 'published', 'archived'));
alter table public.lg_essay_tasks drop constraint lg_essay_tasks_status,
  add constraint lg_essay_tasks_status check (status in ('draft', 'review', 'published', 'archived'));
alter table public.lg_tests drop constraint lg_tests_status,
  add constraint lg_tests_status check (status in ('draft', 'review', 'published', 'archived'));
CREATE OR REPLACE FUNCTION public.lg_set_lecture_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  if not ((v_row.status in ('draft', 'review') and p_status = 'published')
       or (v_row.status = 'draft' and p_status = 'review')
       or (v_row.status = 'review' and p_status = 'draft')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  -- Qoralama ↔ ko'rik — har qanday muharrir; nashr, nashrdan olish va arxiv — faqat Admin.
  if not (v_row.status in ('draft', 'review') and p_status in ('draft', 'review')) and not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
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
CREATE OR REPLACE FUNCTION public.lg_set_exercise_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  if not ((v_row.status in ('draft', 'review') and p_status = 'published')
       or (v_row.status = 'draft' and p_status = 'review')
       or (v_row.status = 'review' and p_status = 'draft')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status = 'draft')) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  -- Qoralama ↔ ko'rik — har qanday muharrir; nashr, nashrdan olish va arxiv — faqat Admin.
  if not (v_row.status in ('draft', 'review') and p_status in ('draft', 'review')) and not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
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
CREATE OR REPLACE FUNCTION public.lg_set_test_status(p_id uuid, p_status text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_row public.lg_tests;
begin
  if not private.lg_can_edit() then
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
  if not ((v_row.status in ('draft', 'review') and p_status = 'published')
       or (v_row.status = 'draft' and p_status = 'review')
       or (v_row.status = 'review' and p_status = 'draft')
       or (v_row.status = 'published' and p_status in ('draft', 'archived'))
       or (v_row.status = 'archived' and p_status in ('draft', 'published'))) then
    raise exception 'invalid transition' using errcode = 'PL002';
  end if;
  -- Qoralama ↔ ko'rik — har qanday muharrir; nashr, nashrdan olish va arxiv — faqat Admin.
  if not (v_row.status in ('draft', 'review') and p_status in ('draft', 'review')) and not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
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
CREATE OR REPLACE FUNCTION public.lg_set_essay_task_status(p_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_essay_tasks;
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status is null or p_status not in ('draft', 'review', 'published', 'archived') then
    raise exception 'invalid' using errcode = '22023', hint = 'status';
  end if;
  select * into v_row from public.lg_essay_tasks t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status = p_status then
    return v_row.status;
  end if;
  -- Qoralama ↔ ko'rik — har qanday muharrir; nashr, nashrdan olish va arxiv — faqat Admin.
  if not (v_row.status in ('draft', 'review') and p_status in ('draft', 'review')) and not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status in ('draft', 'review') and exists (select 1 from public.lg_essays e where e.task_id = p_id) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'has_answers';
  end if;
  update public.lg_essay_tasks t
     set status = p_status,
         published_by = case when p_status = 'published' then v_user else t.published_by end,
         published_at = case when p_status = 'published' then now() else t.published_at end,
         revision = t.revision + 1, updated_by = v_user, updated_at = now()
   where t.id = p_id;
  perform private.audit('linguistics.essay_task_status', 'lg_essay_task', p_id::text, jsonb_build_object('from', v_row.status, 'to', p_status));
  return p_status;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_admin_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
begin
  if not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return jsonb_build_object(
    'sections', (
      select jsonb_agg(jsonb_build_object(
        'section', s.section,
        'lectures_published', (select count(*) from public.lg_lectures l where l.section = s.section and l.status = 'published'),
        'lectures_draft', (select count(*) from public.lg_lectures l where l.section = s.section and l.status in ('draft', 'review')),
        'exercises_published', (select count(*) from public.lg_exercises e where e.section = s.section and e.status = 'published'),
        'exercises_draft', (select count(*) from public.lg_exercises e where e.section = s.section and e.status in ('draft', 'review')),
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

-- ---------------------------------------------------------------------------------------------------------------
-- Mavzu saqlash: ota mavzu (kichik mavzu uchun). Eski imzo o'rniga yangisi (oxirgi argument ixtiyoriy).
-- ---------------------------------------------------------------------------------------------------------------
drop function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text);
CREATE OR REPLACE FUNCTION public.lg_save_lecture(p_id uuid, p_revision integer, p_section text, p_title text, p_body text, p_position integer, p_objective text, p_source_type text, p_source_ref text, p_code text, p_parent uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  -- Kichik mavzu: ota — shu bo'limdagi yuqori darajali mavzu; kichik mavzulari bor mavzu o'zi kichik mavzu bo'la olmaydi.
  if p_parent is not null and (
       p_parent is not distinct from p_id
       or not exists (select 1 from public.lg_lectures l where l.id = p_parent and l.parent_id is null and l.section = p_section)
       or (p_id is not null and exists (select 1 from public.lg_lectures l where l.parent_id = p_id))
     ) then
    raise exception 'invalid' using errcode = '22023', hint = 'parent';
  end if;
  if p_id is null then
    insert into public.lg_lectures (section, title, body, position, objective, source_type, source_ref, code, parent_id, created_by, updated_by)
    values (p_section, btrim(p_title), btrim(p_body), coalesce(p_position, 0), btrim(coalesce(p_objective, '')), p_source_type, v_ref, v_code, p_parent, v_user, v_user)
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
    if p_section <> v_row.section and (exists (select 1 from public.lg_exercises e where e.lecture_id = p_id)
                                        or exists (select 1 from public.lg_lectures c where c.parent_id = p_id)) then
      raise exception 'invalid' using errcode = '22023', hint = 'section';
    end if;
    update public.lg_lectures l
       set section = p_section, title = btrim(p_title), body = btrim(p_body), position = coalesce(p_position, 0),
           objective = btrim(coalesce(p_objective, '')), source_type = p_source_type, source_ref = v_ref, code = v_code, parent_id = p_parent,
           updated_by = v_user, revision = l.revision + 1, updated_at = now()
     where l.id = p_id
     returning * into v_row;
    perform private.audit('linguistics.lecture_updated', 'lg_lecture', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;
revoke all on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) from public;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.lg_delete_lecture(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  if exists (select 1 from public.lg_lectures c where c.parent_id = p_id) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'children';
  end if;
  delete from public.lg_lectures l where l.id = p_id;
  perform private.audit('linguistics.lecture_deleted', 'lg_lecture', p_id::text, jsonb_build_object('section', v_row.section));
end;
$$;
drop function public.lg_topics();
CREATE OR REPLACE FUNCTION public.lg_topics()
 RETURNS TABLE(lecture_id uuid, section text, title text, objective text, sort_order integer, done boolean, exercises integer, attempted integer, mastered integer, tests integer, parent_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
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
         (select count(*)::integer from public.lg_tests t where t.lecture_id = l.id and t.status = 'published'),
         l.parent_id
    from public.lg_lectures l
    left join public.lg_lectures p on p.id = l.parent_id
    join unnest(private.lg_sections()) with ordinality as s(section, ord) on s.section = l.section
   where l.status = 'published' and (select private.is_active())
   -- Kichik mavzu ota mavzusidan keyin (ota tartibida), o'z tartibi bilan.
   order by s.ord, coalesce(p.position, l.position), coalesce(p.created_at, l.created_at), coalesce(p.id, l.id), l.parent_id is not null, l.position, l.created_at;
$$;
revoke all on function public.lg_topics() from public;
grant execute on function public.lg_topics() to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Testlar tarixi (savollar ro'yxati bilan) va yozma topshiriqni o'chirish
-- ---------------------------------------------------------------------------------------------------------------
alter table public.lg_revisions drop constraint lg_revisions_kind,
  add constraint lg_revisions_kind check (entity_kind in ('lecture', 'exercise', 'essay_task', 'test'));

create or replace function private.lg_forget_revisions() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.lg_revisions r
   where r.entity_id = old.id
     and r.entity_kind = case tg_table_name when 'lg_lectures' then 'lecture' when 'lg_exercises' then 'exercise'
                                            when 'lg_tests' then 'test' else 'essay_task' end;
  return null;
end;
$$;
create trigger lg_tests_forget_revisions after delete on public.lg_tests
  for each row execute function private.lg_forget_revisions();

-- Test mazmuni: ustunlar + savollar tartibi.
create function private.lg_test_content(p_test uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.lg_revision_content(to_jsonb(t))
         || jsonb_build_object('items', coalesce((select jsonb_agg(i.exercise_id order by i.position) from public.lg_test_items i where i.test_id = t.id), '[]'::jsonb))
    from public.lg_tests t where t.id = p_test;
$$;
revoke all on function private.lg_test_content(uuid) from public;
CREATE OR REPLACE FUNCTION public.lg_save_test(p_id uuid, p_revision integer, p_title text, p_description text, p_purpose text, p_time_limit integer, p_items uuid[], p_section text, p_lecture uuid, p_code text)
 RETURNS TABLE(id uuid, revision integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_tests;
  v_items uuid[] := coalesce(p_items, '{}'::uuid[]);
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_lecture public.lg_lectures;
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
  v_prev public.lg_tests;
  v_old jsonb;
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
    v_prev := v_row;
    v_old := private.lg_test_content(v_row.id);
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
  -- Tarix: mazmun (savollar bilan) o'zgargan bo'lsa, almashtirilgan versiya yoziladi.
  if v_old is not null and v_old is distinct from private.lg_test_content(v_row.id) then
    insert into public.lg_revisions (entity_kind, entity_id, revision, content, status, edited_by, edited_at, reviewer_id, reviewed_at, replaced_by)
    values ('test', v_prev.id, v_prev.revision, v_old, v_prev.status, v_prev.updated_by, v_prev.updated_at, v_prev.expert_reviewed_by, v_prev.expert_reviewed_at, v_user)
    on conflict on constraint lg_revisions_unique do nothing;
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;
CREATE OR REPLACE FUNCTION public.lg_revision_history(p_kind text, p_id uuid, p_limit integer DEFAULT 20)
 RETURNS TABLE(revision integer, content jsonb, changed text[], status text, edited_at timestamp with time zone, edited_by_name text, expert_reviewed_at timestamp with time zone, expert_name text, replaced_at timestamp with time zone, replaced_by_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
#variable_conflict use_column
declare
  v_current jsonb;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind is null or p_kind not in ('lecture', 'exercise', 'essay_task', 'test') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  v_current := case p_kind
    when 'lecture' then (select private.lg_revision_content(to_jsonb(l)) from public.lg_lectures l where l.id = p_id)
    when 'exercise' then (
      select private.lg_revision_content(to_jsonb(e)) || jsonb_build_object('answer', (select k.answer from public.lg_exercise_keys k where k.exercise_id = e.id))
        from public.lg_exercises e where e.id = p_id)
    when 'test' then private.lg_test_content(p_id)
    else (select private.lg_revision_content(to_jsonb(t)) from public.lg_essay_tasks t where t.id = p_id)
  end;
  return query
    with h as (
      select r.*, coalesce(lag(r.content) over (order by r.revision desc), v_current, '{}'::jsonb) as newer
        from public.lg_revisions r
       where r.entity_kind = p_kind and r.entity_id = p_id
    )
    select h.revision, h.content,
           array(
             select f.key from (select jsonb_object_keys(h.content) as key union select jsonb_object_keys(h.newer)) f
              where h.content -> f.key is distinct from h.newer -> f.key
              order by f.key
           ),
           h.status, h.edited_at,
           nullif(btrim(concat_ws(' ', e.last_name, e.first_name)), ''),
           h.reviewed_at,
           nullif(btrim(concat_ws(' ', x.last_name, x.first_name)), ''),
           h.replaced_at,
           nullif(btrim(concat_ws(' ', b.last_name, b.first_name)), '')
      from h
      left join public.profiles e on e.id = h.edited_by
      left join public.profiles x on x.id = h.reviewer_id
      left join public.profiles b on b.id = h.replaced_by
     order by h.revision desc
     limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

-- Hech qachon nashr qilinmagan, javobsiz yozma topshiriq qoralamasini o'chirish (tarixi ham o'chadi).
create function public.lg_delete_essay_task(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.lg_essay_tasks;
begin
  if not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_essay_tasks t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status <> 'draft' or v_row.published_at is not null or exists (select 1 from public.lg_essays e where e.task_id = p_id) then
    raise exception 'invalid state' using errcode = 'PL002';
  end if;
  delete from public.lg_essay_tasks t where t.id = p_id;
  perform private.audit('linguistics.essay_task_deleted', 'lg_essay_task', p_id::text, jsonb_build_object('section', v_row.section));
end;
$$;
revoke all on function public.lg_delete_essay_task(uuid) from public;
grant execute on function public.lg_delete_essay_task(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Tarixdan tiklash
-- ---------------------------------------------------------------------------------------------------------------
-- Tanlangan versiya odatdagi saqlash funksiyasi bilan yoziladi: ruxsat, tekshiruvlar, «faqat qoralama» va eskirish nazorati
-- o'sha yerda. Qaytaradi: yangi reviziya.
create function public.lg_restore_revision(p_kind text, p_id uuid, p_revision integer, p_current integer) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb;
  v_rev integer;
  v_lecture public.lg_lectures;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind is null or p_kind not in ('lecture', 'exercise', 'essay_task', 'test') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  select r.content into c from public.lg_revisions r where r.entity_kind = p_kind and r.entity_id = p_id and r.revision = p_revision;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind = 'lecture' then
    select * into v_lecture from public.lg_lectures l where l.id = p_id;
    select s.revision into v_rev from public.lg_save_lecture(
      p_id, p_current, c ->> 'section', c ->> 'title', c ->> 'body', coalesce(v_lecture.position, 0), coalesce(c ->> 'objective', ''),
      c ->> 'source_type', coalesce(c ->> 'source_ref', ''), c ->> 'code',
      case when c ? 'parent_id' then (c ->> 'parent_id')::uuid else v_lecture.parent_id end) s;
  elsif p_kind = 'exercise' then
    select s.revision into v_rev from public.lg_save_exercise(
      p_id, p_current, c ->> 'section', c ->> 'kind', c ->> 'prompt', c -> 'options', c -> 'answer', coalesce(c ->> 'explanation', ''),
      (c ->> 'difficulty')::integer, c ->> 'source_type', coalesce(c ->> 'source_ref', ''), c ->> 'audience', (c ->> 'lecture_id')::uuid, c ->> 'code') s;
  elsif p_kind = 'essay_task' then
    select s.revision into v_rev from public.lg_save_essay_task(
      p_id, p_current, c ->> 'section', (c ->> 'lecture_id')::uuid, c ->> 'title', c ->> 'prompt', coalesce(c ->> 'criteria', ''),
      (c ->> 'min_words')::integer, (c ->> 'max_words')::integer) s;
  else
    select s.revision into v_rev from public.lg_save_test(
      p_id, p_current, c ->> 'title', coalesce(c ->> 'description', ''), c ->> 'purpose', (c ->> 'time_limit_minutes')::integer,
      array(select x::uuid from jsonb_array_elements_text(coalesce(c -> 'items', '[]'::jsonb)) x), c ->> 'section', (c ->> 'lecture_id')::uuid, c ->> 'code') s;
  end if;
  perform private.audit('linguistics.revision_restored', 'lg_' || p_kind, p_id::text, jsonb_build_object('revision', p_revision, 'new_revision', v_rev));
  return v_rev;
end;
$$;
revoke all on function public.lg_restore_revision(text, uuid, integer, integer) from public;
grant execute on function public.lg_restore_revision(text, uuid, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Bo'limlarni boshqarish (faqat Admin)
-- ---------------------------------------------------------------------------------------------------------------
create function public.lg_save_section(p_code text, p_title jsonb, p_description jsonb, p_position integer, p_create boolean) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_title jsonb := private.lg_i18n_clean(p_title);
  v_description jsonb := private.lg_i18n_clean(p_description);
begin
  if v_user is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_code !~ '^[a-z][a-z0-9_]{1,39}$' then
    raise exception 'invalid' using errcode = '22023', hint = 'code';
  end if;
  if not private.lg_i18n_valid(v_title, 120, true) then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if not private.lg_i18n_valid(v_description, 1000, false) then
    raise exception 'invalid' using errcode = '22023', hint = 'description';
  end if;
  if coalesce(p_position, 0) not between 0 and 999 then
    raise exception 'invalid' using errcode = '22023', hint = 'position';
  end if;
  if coalesce(p_create, false) then
    if exists (select 1 from public.lg_sections s where s.code = v_code) then
      raise exception 'invalid' using errcode = '22023', hint = 'code_taken';
    end if;
    insert into public.lg_sections (code, position, title, description, created_by, updated_by)
    values (v_code, coalesce(p_position, 0), v_title, v_description, v_user, v_user);
    perform private.audit('linguistics.section_created', 'lg_section', v_code, jsonb_build_object('position', coalesce(p_position, 0)));
  else
    update public.lg_sections s
       set title = v_title, description = v_description, position = coalesce(p_position, s.position), updated_by = v_user, updated_at = now()
     where s.code = v_code;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    perform private.audit('linguistics.section_updated', 'lg_section', v_code, '{}'::jsonb);
  end if;
  return v_code;
end;
$$;
revoke all on function public.lg_save_section(text, jsonb, jsonb, integer, boolean) from public;
grant execute on function public.lg_save_section(text, jsonb, jsonb, integer, boolean) to authenticated;

-- Arxivdagi bo'lim talabalarga ko'rinmaydi va unga yangi kontent yozilmaydi; kontenti saqlanadi, qaytarish mumkin.
create function public.lg_set_section_status(p_code text, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status is null or p_status not in ('active', 'archived') then
    raise exception 'invalid' using errcode = '22023', hint = 'status';
  end if;
  update public.lg_sections s set status = p_status, updated_by = (select auth.uid()), updated_at = now() where s.code = p_code;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  -- Chop etilgan kontent qolsa arxivlanmaydi: avval uni qoralamaga qaytaring yoki arxivlang (talabaga ko'rinib qolmasin).
  if p_status = 'archived' and (
       exists (select 1 from public.lg_lectures l where l.section = p_code and l.status = 'published')
    or exists (select 1 from public.lg_exercises e where e.section = p_code and e.status = 'published')
    or exists (select 1 from public.lg_tests t where t.section = p_code and t.status = 'published')
    or exists (select 1 from public.lg_essay_tasks t where t.section = p_code and t.status = 'published')) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'published';
  end if;
  perform private.audit('linguistics.section_status', 'lg_section', p_code, jsonb_build_object('status', p_status));
end;
$$;
revoke all on function public.lg_set_section_status(text, text) from public;
grant execute on function public.lg_set_section_status(text, text) to authenticated;

-- Faqat bo'sh bo'lim o'chiriladi (mavzu, mashq, test yoki yozma topshiriq bo'lsa — PL002; avval arxivlang).
create function public.lg_delete_section(p_code text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform 1 from public.lg_sections s where s.code = p_code for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if exists (select 1 from public.lg_lectures l where l.section = p_code)
     or exists (select 1 from public.lg_exercises e where e.section = p_code)
     or exists (select 1 from public.lg_tests t where t.section = p_code)
     or exists (select 1 from public.lg_essay_tasks t where t.section = p_code) then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'in_use';
  end if;
  delete from public.lg_sections s where s.code = p_code;
  perform private.audit('linguistics.section_deleted', 'lg_section', p_code, '{}'::jsonb);
end;
$$;
revoke all on function public.lg_delete_section(text) from public;
grant execute on function public.lg_delete_section(text) to authenticated;

-- Admin ro'yxati: barcha bo'limlar (arxiv bilan) va har birida kontent soni.
create function public.lg_sections_manage()
returns table (code text, sort_order integer, title jsonb, description jsonb, status text, lectures integer, exercises integer, tests integer, essay_tasks integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return query
    select s.code, s.position, s.title, s.description, s.status,
           (select count(*)::integer from public.lg_lectures l where l.section = s.code),
           (select count(*)::integer from public.lg_exercises e where e.section = s.code),
           (select count(*)::integer from public.lg_tests t where t.section = s.code),
           (select count(*)::integer from public.lg_essay_tasks t where t.section = s.code)
      from public.lg_sections s
     order by s.position, s.code;
end;
$$;
revoke all on function public.lg_sections_manage() from public;
grant execute on function public.lg_sections_manage() to authenticated;

-- Tartib: berilgan ro'yxat (1, 2, 3 …). Bo'limlar — kodlar; mavzular — bir bo'lim va bir ota ostida; mashqlar — bir mavzu
-- (yoki bir bo'limning mavzusiz mashqlari) ichida. Faqat Admin.
create function public.lg_reorder(p_kind text, p_ids text[]) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer := coalesce(cardinality(p_ids), 0);
  v_uuids uuid[];
begin
  if (select auth.uid()) is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind is null or p_kind not in ('section', 'lecture', 'exercise') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if v_n = 0 or v_n > 999 or array_position(p_ids, null) is not null
     or (select count(distinct x) from unnest(p_ids) x) <> v_n then
    raise exception 'invalid' using errcode = '22023', hint = 'ids';
  end if;
  if p_kind = 'section' then
    if (select count(*) from public.lg_sections s where s.code = any (p_ids)) <> v_n then
      raise exception 'invalid' using errcode = '22023', hint = 'ids';
    end if;
    update public.lg_sections s set position = o.ord::integer, updated_by = (select auth.uid()), updated_at = now()
      from unnest(p_ids) with ordinality as o(code, ord)
     where s.code = o.code and s.position is distinct from o.ord::integer;
  else
    begin
      v_uuids := p_ids::uuid[];
    exception when invalid_text_representation then
      raise exception 'invalid' using errcode = '22023', hint = 'ids';
    end;
    if p_kind = 'lecture' then
      if (select count(*) from public.lg_lectures l where l.id = any (v_uuids)) <> v_n
         or (select count(distinct (l.section, l.parent_id)) from public.lg_lectures l where l.id = any (v_uuids)) <> 1 then
        raise exception 'invalid' using errcode = '22023', hint = 'ids';
      end if;
      update public.lg_lectures l set position = o.ord::integer, revision = l.revision + 1, updated_at = now()
        from unnest(v_uuids) with ordinality as o(id, ord)
       where l.id = o.id and l.position is distinct from o.ord::integer;
    else
      if (select count(*) from public.lg_exercises e where e.id = any (v_uuids)) <> v_n
         or (select count(distinct (e.section, e.lecture_id)) from public.lg_exercises e where e.id = any (v_uuids)) <> 1 then
        raise exception 'invalid' using errcode = '22023', hint = 'ids';
      end if;
      update public.lg_exercises e set position = o.ord::integer, revision = e.revision + 1, updated_at = now()
        from unnest(v_uuids) with ordinality as o(id, ord)
       where e.id = o.id and e.position is distinct from o.ord::integer;
    end if;
  end if;
  perform private.audit('linguistics.reordered', 'lg_' || p_kind, null, jsonb_build_object('kind', p_kind, 'count', v_n));
end;
$$;
revoke all on function public.lg_reorder(text, text[]) from public;
grant execute on function public.lg_reorder(text, text[]) to authenticated;
