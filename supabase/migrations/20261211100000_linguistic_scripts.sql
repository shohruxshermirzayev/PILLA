-- L moduli: o'quv kontentining yozuv variantlari — amaldagi o'zbek lotin (`latn`), o'zbek kirill (`cyrl`) va yangi
-- lotin alifbosi (`latn2027`: Ö, Ğ, Ş, Ç; qonun 2026-10-21 imzolangan, 2027-04-22 dan kuchga kiradi).
--
-- Model: har bir yozuvdagi kontent — ALOHIDA qator (ma'ruza, mashq va uning kaliti, sinov, yozma topshiriq) va `script`
-- ustuni. Shuning uchun:
--   * mavjud (lotin) kontent, talabalar progressi, urinishlar va natijalar o'zgarmaydi — ular `latn` qatorlarida qoladi;
--   * baholash, sinov, izoh, tahrir tarixi, ekspert belgisi va nashr jarayoni har bir yozuvda o'z-o'zidan ishlaydi;
--   * yozuvlar aralashmaydi: sinov faqat o'z yozuvidagi mashqlardan, mashq faqat o'z yozuvidagi mavzuga biriktiriladi
--     (trigger), talaba ro'yxatlari tanlangan yozuv bo'yicha filtrlanadi (p_script).
-- `variant_of` — lotin asl nusxaga havola (moslashtirilgan variant). Faqat bitta yozuvda mavjud kontent (masalan,
-- kirill alifbosi dasturi L-01K, yangi lotin alifbosi dasturi L-01Y) `variant_of` siz bo'ladi.
-- `origin`: `original` (asl lotin), `manual` (mutaxassis/muallif moslashtirgan), `auto` (avtomatik o'girilgan qoralama —
-- ekspert tekshiruvisiz nashr qilinmasligi kerak; UI buni ko'rsatadi).

create function private.lg_scripts() returns text[]
language sql
immutable
set search_path = ''
as $$ select array['latn', 'cyrl', 'latn2027']; $$;
revoke all on function private.lg_scripts() from public;

-- Yangi qator yozuvi, varianti va kelib chiqishi saqlash funksiyasidan tranzaksiya ichidagi sozlama orqali keladi
-- (asosiy saqlash funksiyalari o'zgarmaydi). Sozlama bo'lmasa — asl lotin kontent.
create function private.lg_new_script() returns text
language sql
stable
set search_path = ''
as $$ select coalesce(nullif(current_setting('pilla.lg_script', true), ''), 'latn'); $$;
create function private.lg_new_variant_of() returns uuid
language sql
stable
set search_path = ''
as $$ select nullif(current_setting('pilla.lg_variant_of', true), '')::uuid; $$;
create function private.lg_new_origin() returns text
language sql
stable
set search_path = ''
as $$ select coalesce(nullif(current_setting('pilla.lg_origin', true), ''), 'original'); $$;
revoke all on function private.lg_new_script() from public;
revoke all on function private.lg_new_variant_of() from public;
revoke all on function private.lg_new_origin() from public;

alter table public.lg_lectures
  add column script text not null default private.lg_new_script(),
  add column variant_of uuid references public.lg_lectures (id) on delete set null default private.lg_new_variant_of(),
  add column origin text not null default private.lg_new_origin(),
  add constraint lg_lectures_script check (script = any (private.lg_scripts())),
  add constraint lg_lectures_origin check (origin in ('original', 'manual', 'auto'));
alter table public.lg_exercises
  add column script text not null default private.lg_new_script(),
  add column variant_of uuid references public.lg_exercises (id) on delete set null default private.lg_new_variant_of(),
  add column origin text not null default private.lg_new_origin(),
  add constraint lg_exercises_script check (script = any (private.lg_scripts())),
  add constraint lg_exercises_origin check (origin in ('original', 'manual', 'auto'));
alter table public.lg_tests
  add column script text not null default private.lg_new_script(),
  add column variant_of uuid references public.lg_tests (id) on delete set null default private.lg_new_variant_of(),
  add column origin text not null default private.lg_new_origin(),
  add constraint lg_tests_script check (script = any (private.lg_scripts())),
  add constraint lg_tests_origin check (origin in ('original', 'manual', 'auto'));
alter table public.lg_essay_tasks
  add column script text not null default private.lg_new_script(),
  add column variant_of uuid references public.lg_essay_tasks (id) on delete set null default private.lg_new_variant_of(),
  add column origin text not null default private.lg_new_origin(),
  add constraint lg_essay_tasks_script check (script = any (private.lg_scripts())),
  add constraint lg_essay_tasks_origin check (origin in ('original', 'manual', 'auto'));

-- Kod har bir yozuvda alohida yagona: L-02-01 (lotin) va uning kirill varianti L-02-01 bir vaqtda bo'la oladi.
drop index public.lg_lectures_code_idx;
drop index public.lg_exercises_code_idx;
drop index public.lg_tests_code_idx;
create unique index lg_lectures_code_idx on public.lg_lectures (script, code) where code is not null;
create unique index lg_exercises_code_idx on public.lg_exercises (script, code) where code is not null;
create unique index lg_tests_code_idx on public.lg_tests (script, code) where code is not null;
-- Bitta asl nusxaning har bir yozuvda ko'pi bilan bitta varianti.
create unique index lg_lectures_variant_idx on public.lg_lectures (variant_of, script) where variant_of is not null;
create unique index lg_exercises_variant_idx on public.lg_exercises (variant_of, script) where variant_of is not null;
create unique index lg_tests_variant_idx on public.lg_tests (variant_of, script) where variant_of is not null;
create unique index lg_essay_tasks_variant_idx on public.lg_essay_tasks (variant_of, script) where variant_of is not null;
create index lg_lectures_script_idx on public.lg_lectures (script, section);
create index lg_exercises_script_idx on public.lg_exercises (script, section);
create index lg_tests_script_idx on public.lg_tests (script);
create index lg_essay_tasks_script_idx on public.lg_essay_tasks (script);

-- Mashq jadvalida ustun darajasidagi huquq (izoh yopiq): yangi ustunlar alohida ochiladi.
grant select (script, variant_of, origin) on public.lg_exercises to authenticated;

-- Tahrir tarixi: yozuv, variant havolasi va kelib chiqish — xizmat ma'lumoti, mazmun emas (tartib — 20261210100000 dagidek).
create or replace function private.lg_revision_content(p_row jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_row - array[
    'id', 'status', 'revision', 'created_by', 'updated_by', 'published_by', 'first_published_at', 'published_at',
    'created_at', 'updated_at', 'expert_reviewed_by', 'expert_reviewed_at', 'position', 'script', 'variant_of', 'origin'
  ];
$$;

-- ---------------------------------------------------------------------------------------------
-- Yozuvlar aralashmasligi (baza darajasida).
-- ---------------------------------------------------------------------------------------------
create function private.lg_script_guard() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base record;
  v_lecture_script text;
begin
  if tg_op = 'UPDATE' then
    -- Yozuv yaratilgandan keyin o'zgarmaydi (progress va urinishlar shu qatorga bog'langan).
    if new.script is distinct from old.script then
      raise exception 'invalid' using errcode = '22023', hint = 'script';
    end if;
    -- Variant havolasi faqat asl nusxa o'chirilganda (on delete set null) yo'qoladi.
    if new.variant_of is distinct from old.variant_of and new.variant_of is not null then
      raise exception 'invalid' using errcode = '22023', hint = 'variant_of';
    end if;
    if new.origin is distinct from old.origin and not (old.origin = 'auto' and new.origin = 'manual') then
      raise exception 'invalid' using errcode = '22023', hint = 'origin';
    end if;
  end if;

  if new.script = 'latn' and (new.variant_of is not null or new.origin <> 'original') then
    raise exception 'invalid' using errcode = '22023', hint = 'variant_of';
  end if;
  if new.script <> 'latn' and new.origin = 'original' and new.variant_of is not null then
    raise exception 'invalid' using errcode = '22023', hint = 'origin';
  end if;

  if tg_op = 'INSERT' and new.variant_of is not null then
    execute format('select script, section from public.%I where id = $1', tg_table_name) into v_base using new.variant_of;
    if v_base is null or v_base.script <> 'latn' or v_base.section is distinct from new.section then
      raise exception 'invalid' using errcode = '22023', hint = 'variant_of';
    end if;
  end if;

  -- Kichik mavzu (20261210100000): ota mavzu shu yozuvda.
  if tg_table_name = 'lg_lectures' and (to_jsonb(new) ->> 'parent_id') is not null then
    select l.script into v_lecture_script from public.lg_lectures l where l.id = (to_jsonb(new) ->> 'parent_id')::uuid;
    if found and v_lecture_script <> new.script then
      raise exception 'invalid' using errcode = '22023', hint = 'parent';
    end if;
  end if;

  -- Mashq / sinov / yozma topshiriq faqat o'z yozuvidagi mavzuga biriktiriladi.
  if tg_table_name <> 'lg_lectures' then
    select l.script into v_lecture_script from public.lg_lectures l where l.id = (to_jsonb(new) ->> 'lecture_id')::uuid;
    if found and v_lecture_script <> new.script then
      raise exception 'invalid' using errcode = '22023', hint = 'lecture';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.lg_script_guard() from public;

create trigger lg_lectures_script_guard before insert or update on public.lg_lectures
  for each row execute function private.lg_script_guard();
create trigger lg_exercises_script_guard before insert or update on public.lg_exercises
  for each row execute function private.lg_script_guard();
create trigger lg_tests_script_guard before insert or update on public.lg_tests
  for each row execute function private.lg_script_guard();
create trigger lg_essay_tasks_script_guard before insert or update on public.lg_essay_tasks
  for each row execute function private.lg_script_guard();

-- Sinov savollari faqat sinov yozuvidagi mashqlardan.
create function private.lg_test_item_script() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select t.script from public.lg_tests t where t.id = new.test_id)
     is distinct from (select e.script from public.lg_exercises e where e.id = new.exercise_id) then
    raise exception 'invalid' using errcode = '22023', hint = 'items';
  end if;
  return new;
end;
$$;
revoke all on function private.lg_test_item_script() from public;
create trigger lg_test_items_script before insert or update on public.lg_test_items
  for each row execute function private.lg_test_item_script();

-- ---------------------------------------------------------------------------------------------
-- Saqlash funksiyalari: oldingi tanasi o'zgarmagan holda private sxemaga ko'chadi; public nomi ostida yozuv, variant va
-- kelib chiqishni qabul qiluvchi o'ram. Mavjud chaqiruvlar (yangi parametrlarsiz) avvalgidek lotin kontent yaratadi.
-- Yangi qatorda: yozuv to'g'ri, variant faqat lotin bo'lmagan yozuvda, kelib chiqish — variantda manual/auto.
-- Mavjud qatorni tahrirlashda yozuv o'zgarmaydi (boshqa yozuv berilsa — rad etiladi).
-- ---------------------------------------------------------------------------------------------
alter function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) set schema private;
alter function private.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid) rename to lg_save_lecture_core;
alter function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) set schema private;
alter function private.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) rename to lg_save_exercise_core;
alter function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) set schema private;
alter function private.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) rename to lg_save_test_core;
alter function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) set schema private;
alter function private.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) rename to lg_save_essay_task_core;
revoke all on function private.lg_save_lecture_core(uuid, integer, text, text, text, integer, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function private.lg_save_exercise_core(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function private.lg_save_test_core(uuid, integer, text, text, text, integer, uuid[], text, uuid, text) from public, anon, authenticated;
revoke all on function private.lg_save_essay_task_core(uuid, integer, text, uuid, text, text, text, integer, integer) from public, anon, authenticated;

-- Asosiy funksiyalardagi kod takrorini tekshirish endi bitta yozuv ichida: qatorning (tahrirda) yoki yangi qatorning
-- (sozlamadagi) yozuvi bilan. Tanalar boshqa o'zgarmaydi — o'zgartirish matn bo'yicha, aniq bir joyda, tekshiruv bilan.
do $$
declare
  v_fn record;
  v_def text;
  v_new text;
begin
  for v_fn in
    select * from (values
      ('private.lg_save_lecture_core(uuid, integer, text, text, text, integer, text, text, text, text, uuid)', 'lg_lectures', 'l'),
      ('private.lg_save_exercise_core(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text)', 'lg_exercises', 'e'),
      ('private.lg_save_test_core(uuid, integer, text, text, text, integer, uuid[], text, uuid, text)', 'lg_tests', 't')
    ) as f(signature, tbl, alias)
  loop
    v_def := pg_get_functiondef(v_fn.signature::regprocedure);
    v_new := replace(
      v_def,
      format('%s.code = v_code and %s.id is distinct from p_id', v_fn.alias, v_fn.alias),
      format('%1$s.code = v_code and %1$s.id is distinct from p_id and %1$s.script = coalesce((select x.script from public.%2$I x where x.id = p_id), private.lg_new_script())', v_fn.alias, v_fn.tbl)
    );
    if v_new = v_def then
      raise exception 'lg scripts: % kod tekshiruvi topilmadi', v_fn.signature;
    end if;
    execute v_new;
  end loop;
end;
$$;

-- Tartib (20261210100000, `lg_reorder`): bitta ro'yxat — bitta yozuv (yozuvlar tartibi aralashmaydi). Tana boshqa
-- o'zgarmaydi; o'zgartirish matn bo'yicha, ikki aniq joyda, tekshiruv bilan.
do $$
declare
  v_def text := pg_get_functiondef('public.lg_reorder(text, text[])'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def, 'count(distinct (l.section, l.parent_id))', 'count(distinct (l.section, l.parent_id, l.script))');
  v_new := replace(v_new, 'count(distinct (e.section, e.lecture_id))', 'count(distinct (e.section, e.lecture_id, e.script))');
  if v_new = v_def or position('l.script))' in v_new) = 0 or position('e.script))' in v_new) = 0 then
    raise exception 'lg scripts: lg_reorder guruh tekshiruvi topilmadi';
  end if;
  execute v_new;
end;
$$;

-- Yangi qator uchun yozuv sozlamasi (tranzaksiya ichida) yoki mavjud qator yozuvini tekshirish.
create function private.lg_prepare_script(p_table text, p_id uuid, p_script text, p_variant_of uuid, p_origin text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_script text := coalesce(p_script, 'latn');
  v_current text;
begin
  if not (v_script = any (private.lg_scripts())) then
    raise exception 'invalid' using errcode = '22023', hint = 'script';
  end if;
  if p_id is not null then
    execute format('select script from public.%I where id = $1', p_table) into v_current using p_id;
    -- Topilmasa — asosiy funksiya `not found` qaytaradi.
    if v_current is not null and p_script is not null and v_current <> v_script then
      raise exception 'invalid' using errcode = '22023', hint = 'script';
    end if;
    perform set_config('pilla.lg_script', '', true);
    perform set_config('pilla.lg_variant_of', '', true);
    perform set_config('pilla.lg_origin', '', true);
    return;
  end if;
  if p_origin is not null and p_origin not in ('manual', 'auto') then
    raise exception 'invalid' using errcode = '22023', hint = 'origin';
  end if;
  if v_script = 'latn' and (p_variant_of is not null or p_origin is not null) then
    raise exception 'invalid' using errcode = '22023', hint = 'variant_of';
  end if;
  perform set_config('pilla.lg_script', v_script, true);
  perform set_config('pilla.lg_variant_of', coalesce(p_variant_of::text, ''), true);
  perform set_config('pilla.lg_origin', case when v_script = 'latn' then '' else coalesce(p_origin, 'manual') end, true);
end;
$$;
create function private.lg_reset_script() returns void
language sql
set search_path = ''
as $$
  select set_config('pilla.lg_script', '', true), set_config('pilla.lg_variant_of', '', true), set_config('pilla.lg_origin', '', true);
$$;
revoke all on function private.lg_prepare_script(text, uuid, text, uuid, text) from public;
revoke all on function private.lg_reset_script() from public;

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
  p_code text,
  p_parent uuid default null,
  p_script text default null,
  p_variant_of uuid default null,
  p_origin text default null
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_prepare_script('lg_lectures', p_id, p_script, p_variant_of, p_origin);
  return query select * from private.lg_save_lecture_core(p_id, p_revision, p_section, p_title, p_body, p_position, p_objective, p_source_type, p_source_ref, p_code, p_parent);
  perform private.lg_reset_script();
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
  p_source_ref text,
  p_audience text,
  p_lecture uuid,
  p_code text,
  p_script text default null,
  p_variant_of uuid default null,
  p_origin text default null
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_prepare_script('lg_exercises', p_id, p_script, p_variant_of, p_origin);
  return query select * from private.lg_save_exercise_core(p_id, p_revision, p_section, p_kind, p_prompt, p_options, p_answer, p_explanation, p_difficulty, p_source_type, p_source_ref, p_audience, p_lecture, p_code);
  perform private.lg_reset_script();
end;
$$;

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
  p_code text,
  p_script text default null,
  p_variant_of uuid default null,
  p_origin text default null
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_prepare_script('lg_tests', p_id, p_script, p_variant_of, p_origin);
  return query select * from private.lg_save_test_core(p_id, p_revision, p_title, p_description, p_purpose, p_time_limit, p_items, p_section, p_lecture, p_code);
  perform private.lg_reset_script();
end;
$$;

create function public.lg_save_essay_task(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_lecture uuid,
  p_title text,
  p_prompt text,
  p_criteria text,
  p_min_words integer,
  p_max_words integer,
  p_script text default null,
  p_variant_of uuid default null,
  p_origin text default null
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.lg_prepare_script('lg_essay_tasks', p_id, p_script, p_variant_of, p_origin);
  return query select * from private.lg_save_essay_task_core(p_id, p_revision, p_section, p_lecture, p_title, p_prompt, p_criteria, p_min_words, p_max_words);
  perform private.lg_reset_script();
end;
$$;

-- Avtomatik qoralamani mutaxassis ko'rib, moslashtirgach: kelib chiqish `auto` → `manual` (faqat muharrir, faqat oldinga).
create function public.lg_mark_variant_manual(p_kind text, p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table text := case p_kind when 'lecture' then 'lg_lectures' when 'exercise' then 'lg_exercises' when 'test' then 'lg_tests' when 'essay_task' then 'lg_essay_tasks' end;
  v_count integer;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() or v_table is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  execute format('update public.%I set origin = ''manual'' where id = $1 and origin = ''auto''', v_table) using p_id;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('linguistics.variant_reviewed', 'lg_' || p_kind, p_id::text, '{}'::jsonb);
end;
$$;

revoke all on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid, text, uuid, text) from public, anon;
revoke all on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text, text, uuid, text) from public, anon;
revoke all on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text, text, uuid, text) from public, anon;
revoke all on function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer, text, uuid, text) from public, anon;
revoke all on function public.lg_mark_variant_manual(text, uuid) from public, anon;
grant execute on function public.lg_save_lecture(uuid, integer, text, text, text, integer, text, text, text, text, uuid, text, uuid, text) to authenticated;
grant execute on function public.lg_save_exercise(uuid, integer, text, text, text, jsonb, jsonb, text, integer, text, text, text, uuid, text, text, uuid, text) to authenticated;
grant execute on function public.lg_save_test(uuid, integer, text, text, text, integer, uuid[], text, uuid, text, text, uuid, text) to authenticated;
grant execute on function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer, text, uuid, text) to authenticated;
grant execute on function public.lg_mark_variant_manual(text, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Talaba ro'yxatlari tanlangan yozuv bo'yicha (standart — amaldagi lotin: mavjud chaqiruvlar o'zgarmaydi).
-- ---------------------------------------------------------------------------------------------
drop function public.lg_topics();
create function public.lg_topics(p_script text default 'latn')
returns table (
  lecture_id uuid, section text, title text, objective text, sort_order integer,
  done boolean, exercises integer, attempted integer, mastered integer, tests integer, parent_id uuid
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
         (select count(*)::integer from public.lg_tests t where t.lecture_id = l.id and t.status = 'published'),
         l.parent_id
    from public.lg_lectures l
    left join public.lg_lectures p on p.id = l.parent_id
    join unnest(private.lg_sections()) with ordinality as s(section, ord) on s.section = l.section
   where l.status = 'published' and l.script = p_script and (select private.is_active())
   -- Kichik mavzu ota mavzusidan keyin (ota tartibida), o'z tartibi bilan (20261210100000 dagidek).
   order by s.ord, coalesce(p.position, l.position), coalesce(p.created_at, l.created_at), coalesce(p.id, l.id), l.parent_id is not null, l.position, l.created_at;
$$;

drop function public.lg_progress();
create function public.lg_progress(p_script text default 'latn')
returns table (section text, published integer, attempted integer, mastered integer)
language sql
stable
security definer
set search_path = ''
as $$
  with latest as (
    select distinct on (a.exercise_id) a.exercise_id, a.correct
    from public.lg_attempts a
    join public.lg_exercises e on e.id = a.exercise_id and e.status = 'published' and e.audience = 'practice' and e.script = p_script
    where a.student_id = (select auth.uid())
    order by a.exercise_id, a.seq desc
  )
  select s.section,
         (select count(*)::integer from public.lg_exercises e
           where e.section = s.section and e.status = 'published' and e.audience = 'practice' and e.script = p_script),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section),
         (select count(*)::integer from latest l join public.lg_exercises e on e.id = l.exercise_id where e.section = s.section and l.correct)
  from unnest(private.lg_sections()) with ordinality as s(section, ord)
  where (select private.is_active())
  order by s.ord;
$$;

drop function public.lg_mistakes();
create function public.lg_mistakes(p_script text default 'latn')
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
  join public.lg_exercises e on e.id = l.exercise_id and e.status = 'published' and e.audience = 'practice' and e.script = p_script
  where not l.correct and (select private.is_active())
  order by l.created_at desc
  limit 200;
$$;

drop function public.lg_my_attempts();
create function public.lg_my_attempts(p_script text default 'latn')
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
    join public.lg_tests t on t.id = a.test_id and t.script = p_script
    cross join lateral (select private.lg_result_hidden(a.student_id, a.test_id) as hidden) h
   where a.student_id = (select auth.uid()) and a.status = 'submitted' and private.is_active()
   order by a.submitted_at desc
   limit 50;
$$;

-- Sinovlar ro'yxati: oldingi tanasi private ga ko'chadi, public — yozuv bo'yicha filtr.
alter function public.lg_tests_overview() set schema private;
alter function private.lg_tests_overview() rename to lg_tests_overview_all;
revoke all on function private.lg_tests_overview_all() from public, anon, authenticated;
create function public.lg_tests_overview(p_script text default 'latn')
returns table (
  id uuid, title text, description text, purpose text, time_limit_minutes integer, items integer,
  active_attempt uuid, submitted integer, last_score integer, last_total integer, can_start boolean,
  section text, lecture_id uuid, lecture_title text
)
language sql
security definer
set search_path = ''
as $$
  select o.* from private.lg_tests_overview_all() o
   where exists (select 1 from public.lg_tests t where t.id = o.id and t.script = p_script);
$$;

revoke all on function public.lg_topics(text) from public, anon;
revoke all on function public.lg_progress(text) from public, anon;
revoke all on function public.lg_mistakes(text) from public, anon;
revoke all on function public.lg_my_attempts(text) from public, anon;
revoke all on function public.lg_tests_overview(text) from public, anon;
grant execute on function public.lg_topics(text) to authenticated;
grant execute on function public.lg_progress(text) to authenticated;
grant execute on function public.lg_mistakes(text) to authenticated;
grant execute on function public.lg_my_attempts(text) to authenticated;
grant execute on function public.lg_tests_overview(text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Muharrir: yozuvlar bo'yicha qamrov (har bir lotin asl nusxa uchun variantlar holati).
-- ---------------------------------------------------------------------------------------------
create function public.lg_script_coverage()
returns table (
  kind text, base_id uuid, section text, code text, title text, base_status text,
  cyrl_id uuid, cyrl_status text, cyrl_origin text, latn2027_id uuid, latn2027_status text, latn2027_origin text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return query
  select 'lecture'::text, b.id, b.section, b.code, b.title, b.status,
         c.id, c.status, c.origin, n.id, n.status, n.origin
    from public.lg_lectures b
    left join public.lg_lectures c on c.variant_of = b.id and c.script = 'cyrl'
    left join public.lg_lectures n on n.variant_of = b.id and n.script = 'latn2027'
   where b.script = 'latn' and b.status <> 'archived'
  union all
  select 'exercise'::text, b.id, b.section, b.code, left(b.prompt, 200), b.status,
         c.id, c.status, c.origin, n.id, n.status, n.origin
    from public.lg_exercises b
    left join public.lg_exercises c on c.variant_of = b.id and c.script = 'cyrl'
    left join public.lg_exercises n on n.variant_of = b.id and n.script = 'latn2027'
   where b.script = 'latn' and b.status <> 'archived'
  union all
  select 'test'::text, b.id, b.section, b.code, b.title, b.status,
         c.id, c.status, c.origin, n.id, n.status, n.origin
    from public.lg_tests b
    left join public.lg_tests c on c.variant_of = b.id and c.script = 'cyrl'
    left join public.lg_tests n on n.variant_of = b.id and n.script = 'latn2027'
   where b.script = 'latn' and b.status <> 'archived'
  union all
  select 'essay_task'::text, b.id, b.section, null::text, b.title, b.status,
         c.id, c.status, c.origin, n.id, n.status, n.origin
    from public.lg_essay_tasks b
    left join public.lg_essay_tasks c on c.variant_of = b.id and c.script = 'cyrl'
    left join public.lg_essay_tasks n on n.variant_of = b.id and n.script = 'latn2027'
   where b.script = 'latn' and b.status <> 'archived';
end;
$$;
revoke all on function public.lg_script_coverage() from public, anon;
grant execute on function public.lg_script_coverage() to authenticated;
