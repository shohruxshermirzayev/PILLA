-- L-1: yozma javob / insho (egasi qarori, 2026-12-05: «L-1 written answer/essay»).
--
-- Avtomatik tekshiriladigan mashqlardan alohida: yozma ishni faqat inson (biriktirilgan Expert yoki Admin) ko'rib
-- chiqadi va qaror qiladi — «qabul qilindi» yoki «qayta ishlash kerak» + izoh. Ball/baho shkalasi yo'q: rubrika
-- ekspert tomonidan tasdiqlanmagan (uydirilmaydi). AI bu oqimda ishtirok etmaydi.
--
-- Topshiriq: Admin yoki L moduliga biriktirilgan Expert qoralama yozadi; nashrni faqat Admin qiladi (L qoidasi).
-- Talaba: nashr qilingan topshiriqqa javob yuboradi (so'z soni chegarada). Ko'rib chiqilguncha yangi javob yo'q;
-- «qayta ishlash kerak» bo'lsa yangi urinish; «qabul qilindi» — yakuniy.
-- Ko'rish: talaba — o'zinikini; Expert — biriktirilgan talabalarnikini (muassasa/guruh); Admin — hammasini.
-- Yozish faqat SECURITY DEFINER funksiyalar orqali (RLS faqat SELECT). Har amal audit jurnalida; qaror talabaga
-- bildirishnoma bo'ladi.

-- ---------------------------------------------------------------------------------------------
-- 1. Jadvallar.
-- ---------------------------------------------------------------------------------------------
create table public.lg_essay_tasks (
  id uuid primary key default gen_random_uuid(),
  section text not null,
  lecture_id uuid references public.lg_lectures (id) on delete set null,
  title text not null,
  prompt text not null,
  -- Talabaga ko'rsatiladigan talablar (nimaga e'tibor beriladi). Rasmiy rubrika emas.
  criteria text not null default '',
  min_words integer not null default 50,
  max_words integer not null default 600,
  status text not null default 'draft',
  revision integer not null default 0,
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lg_essay_tasks_section check (section = any (private.lg_sections())),
  constraint lg_essay_tasks_title check (char_length(btrim(title)) between 3 and 200),
  constraint lg_essay_tasks_prompt check (char_length(btrim(prompt)) between 10 and 4000),
  constraint lg_essay_tasks_criteria check (char_length(criteria) <= 4000),
  constraint lg_essay_tasks_words check (min_words between 0 and 2000 and max_words between 20 and 5000 and min_words < max_words),
  constraint lg_essay_tasks_status check (status in ('draft', 'published', 'archived')),
  constraint lg_essay_tasks_revision check (revision >= 0)
);

create table public.lg_essays (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.lg_essay_tasks (id) on delete restrict,
  student_id uuid not null references public.profiles (id),
  attempt integer not null,
  body text not null,
  word_count integer not null,
  status text not null default 'submitted',
  submitted_at timestamptz not null default now(),
  reviewer_id uuid references public.profiles (id),
  reviewed_at timestamptz,
  feedback text,
  constraint lg_essays_attempt unique (task_id, student_id, attempt),
  constraint lg_essays_attempt_positive check (attempt >= 1),
  constraint lg_essays_body check (char_length(btrim(body)) between 1 and 30000),
  constraint lg_essays_words check (word_count >= 0),
  constraint lg_essays_status check (status in ('submitted', 'accepted', 'returned')),
  constraint lg_essays_reviewed check ((status = 'submitted') = (reviewed_at is null) and (status = 'submitted') = (reviewer_id is null)),
  constraint lg_essays_feedback check (status = 'submitted' or char_length(btrim(coalesce(feedback, ''))) between 3 and 4000),
  constraint lg_essays_not_self check (reviewer_id is distinct from student_id)
);

create index lg_essay_tasks_section_idx on public.lg_essay_tasks (section, status);
create index lg_essays_student_idx on public.lg_essays (student_id, task_id, attempt desc);
create index lg_essays_queue_idx on public.lg_essays (status, submitted_at) where status = 'submitted';

alter table public.lg_essay_tasks enable row level security;
alter table public.lg_essays enable row level security;
revoke all on public.lg_essay_tasks, public.lg_essays from anon, authenticated;
grant select on public.lg_essay_tasks, public.lg_essays to authenticated;

-- Yozma ishni ko'rib chiqa oladimi: Admin (content.manage) yoki shu talabaga L bo'yicha biriktirilgan Expert.
create function private.lg_can_review_essay(p_student uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is distinct from p_student
    and (private.lg_can_manage() or private.is_assigned_expert(p_student, 'linguistic_knowledge'));
$$;
revoke all on function private.lg_can_review_essay(uuid) from public;
grant execute on function private.lg_can_review_essay(uuid) to authenticated;

create function private.lg_word_count(p_text text) returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(regexp_split_to_array(btrim(coalesce(p_text, '')), '\s+'), 1), 0)
         - case when btrim(coalesce(p_text, '')) = '' then 1 else 0 end;
$$;
revoke all on function private.lg_word_count(text) from public;

create policy lg_essay_tasks_select on public.lg_essay_tasks for select to authenticated
  using ((status = 'published' and (select private.is_active_mfa())) or (select private.lg_can_edit()));
create policy lg_essays_select on public.lg_essays for select to authenticated
  using (
    (student_id = (select auth.uid()) and (select private.is_active_mfa()))
    or private.lg_can_review_essay(student_id)
  );

-- ---------------------------------------------------------------------------------------------
-- 2. Topshiriq: qoralama (Admin yoki biriktirilgan Expert), holat (faqat Admin).
-- ---------------------------------------------------------------------------------------------
create function public.lg_save_essay_task(
  p_id uuid,
  p_revision integer,
  p_section text,
  p_lecture uuid,
  p_title text,
  p_prompt text,
  p_criteria text,
  p_min_words integer,
  p_max_words integer
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_essay_tasks;
begin
  if v_user is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_section is null or not (p_section = any (private.lg_sections())) then
    raise exception 'invalid' using errcode = '22023', hint = 'section';
  end if;
  if p_lecture is not null and not exists (select 1 from public.lg_lectures l where l.id = p_lecture and l.section = p_section) then
    raise exception 'invalid' using errcode = '22023', hint = 'lecture';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 200 then
    raise exception 'invalid' using errcode = '22023', hint = 'title';
  end if;
  if char_length(btrim(coalesce(p_prompt, ''))) not between 10 and 4000 then
    raise exception 'invalid' using errcode = '22023', hint = 'prompt';
  end if;
  if char_length(btrim(coalesce(p_criteria, ''))) > 4000 then
    raise exception 'invalid' using errcode = '22023', hint = 'criteria';
  end if;
  if p_min_words is null or p_max_words is null or p_min_words not between 0 and 2000 or p_max_words not between 20 and 5000
     or p_min_words >= p_max_words then
    raise exception 'invalid' using errcode = '22023', hint = 'words';
  end if;
  if p_id is null then
    insert into public.lg_essay_tasks (section, lecture_id, title, prompt, criteria, min_words, max_words, created_by, updated_by)
    values (p_section, p_lecture, btrim(p_title), btrim(p_prompt), btrim(coalesce(p_criteria, '')), p_min_words, p_max_words, v_user, v_user)
    returning * into v_row;
    perform private.audit('linguistics.essay_task_created', 'lg_essay_task', v_row.id::text, jsonb_build_object('section', p_section));
  else
    select * into v_row from public.lg_essay_tasks t where t.id = p_id for update;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    if v_row.status <> 'draft' then
      raise exception 'invalid state' using errcode = 'PL002';
    end if;
    if p_revision is distinct from v_row.revision then
      raise exception 'stale' using errcode = 'PL002', hint = 'stale';
    end if;
    update public.lg_essay_tasks t
       set section = p_section, lecture_id = p_lecture, title = btrim(p_title), prompt = btrim(p_prompt),
           criteria = btrim(coalesce(p_criteria, '')), min_words = p_min_words, max_words = p_max_words,
           updated_by = v_user, revision = t.revision + 1, updated_at = now()
     where t.id = p_id
     returning * into v_row;
    perform private.audit('linguistics.essay_task_updated', 'lg_essay_task', v_row.id::text, jsonb_build_object('revision', v_row.revision));
  end if;
  return query select v_row.id, v_row.revision;
end;
$$;

-- Nashr / arxiv / qoralamaga qaytarish — faqat Admin. Javoblari bor topshiriq qoralamaga qaytmaydi (talabalar
-- javob bergan matn o'zgarmasligi kerak) — faqat arxivga.
create function public.lg_set_essay_task_status(p_id uuid, p_status text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_essay_tasks;
begin
  if v_user is null or not private.lg_can_manage() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_status is null or p_status not in ('draft', 'published', 'archived') then
    raise exception 'invalid' using errcode = '22023', hint = 'status';
  end if;
  select * into v_row from public.lg_essay_tasks t where t.id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status = p_status then
    return v_row.status;
  end if;
  if p_status = 'draft' and exists (select 1 from public.lg_essays e where e.task_id = p_id) then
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

-- ---------------------------------------------------------------------------------------------
-- 3. Talaba javobi.
-- ---------------------------------------------------------------------------------------------
create function public.lg_submit_essay(p_task uuid, p_body text) returns table (id uuid, attempt integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_task public.lg_essay_tasks;
  v_last public.lg_essays;
  v_words integer;
  v_row public.lg_essays;
begin
  if v_user is null or not private.is_active_mfa() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_task from public.lg_essay_tasks t where t.id = p_task and t.status = 'published';
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 30000 then
    raise exception 'invalid' using errcode = '22023', hint = 'body';
  end if;
  v_words := private.lg_word_count(p_body);
  if v_words < v_task.min_words or v_words > v_task.max_words then
    raise exception 'invalid' using errcode = '22023', hint = 'words';
  end if;
  -- Bir talabaning bir topshiriqqa parallel yuborishlari ketma-ket bo'ladi.
  perform pg_advisory_xact_lock(hashtextextended(p_task::text || v_user::text, 0));
  select * into v_last from public.lg_essays e
   where e.task_id = p_task and e.student_id = v_user
   order by e.attempt desc limit 1;
  if found and v_last.status = 'submitted' then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'pending';
  end if;
  if found and v_last.status = 'accepted' then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'accepted';
  end if;
  insert into public.lg_essays (task_id, student_id, attempt, body, word_count)
  values (p_task, v_user, coalesce(v_last.attempt, 0) + 1, btrim(p_body), v_words)
  returning * into v_row;
  perform private.audit('linguistics.essay_submitted', 'lg_essay', v_row.id::text,
    jsonb_build_object('task', p_task, 'attempt', v_row.attempt, 'words', v_words));
  return query select v_row.id, v_row.attempt;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Ko'rib chiqish: navbat va qaror (biriktirilgan Expert yoki Admin; o'z ishini emas).
-- ---------------------------------------------------------------------------------------------
create function public.lg_essay_queue(p_status text default 'submitted', p_limit integer default 100, p_essay uuid default null)
returns table (
  id uuid,
  task_id uuid,
  task_title text,
  section text,
  student_id uuid,
  first_name text,
  last_name text,
  group_name text,
  attempt integer,
  word_count integer,
  status text,
  submitted_at timestamptz,
  reviewed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.task_id, t.title, t.section, e.student_id, p.first_name, p.last_name, p.group_name,
         e.attempt, e.word_count, e.status, e.submitted_at, e.reviewed_at
  from public.lg_essays e
  join public.lg_essay_tasks t on t.id = e.task_id
  join public.profiles p on p.id = e.student_id
  where (select auth.uid()) is not null
    and private.lg_can_review_essay(e.student_id)
    and (p_status is null or e.status = p_status)
    and (p_essay is null or e.id = p_essay)
  order by case when e.status = 'submitted' then e.submitted_at end asc nulls last, e.reviewed_at desc nulls last
  limit least(greatest(coalesce(p_limit, 100), 1), 200);
$$;

create function public.lg_review_essay(p_essay uuid, p_decision text, p_feedback text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.lg_essays;
  v_task public.lg_essay_tasks;
begin
  if v_user is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_row from public.lg_essays e where e.id = p_essay for update;
  if not found or not private.lg_can_review_essay(v_row.student_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'returned') then
    raise exception 'invalid' using errcode = '22023', hint = 'decision';
  end if;
  if char_length(btrim(coalesce(p_feedback, ''))) not between 3 and 4000 then
    raise exception 'invalid' using errcode = '22023', hint = 'feedback';
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'reviewed';
  end if;
  select * into v_task from public.lg_essay_tasks t where t.id = v_row.task_id;
  update public.lg_essays e
     set status = p_decision, reviewer_id = v_user, reviewed_at = now(), feedback = btrim(p_feedback)
   where e.id = p_essay;
  perform private.audit('linguistics.essay_reviewed', 'lg_essay', p_essay::text,
    jsonb_build_object('task', v_row.task_id, 'decision', p_decision, 'attempt', v_row.attempt));
  -- Talabaga bildirishnoma (qaror va topshiriq havolasi; izoh matni bildirishnomaga yozilmaydi).
  insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
  values (v_row.student_id, 'linguistics.essay_' || p_decision, 'lg_essay', p_essay::text,
          '/linguistics/essays/' || v_row.task_id::text, v_user, jsonb_build_object('section', v_task.section));
  return p_decision;
end;
$$;

revoke all on function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) from public, anon;
revoke all on function public.lg_set_essay_task_status(uuid, text) from public, anon;
revoke all on function public.lg_submit_essay(uuid, text) from public, anon;
revoke all on function public.lg_essay_queue(text, integer, uuid) from public, anon;
revoke all on function public.lg_review_essay(uuid, text, text) from public, anon;
grant execute on function public.lg_save_essay_task(uuid, integer, text, uuid, text, text, text, integer, integer) to authenticated;
grant execute on function public.lg_set_essay_task_status(uuid, text) to authenticated;
grant execute on function public.lg_submit_essay(uuid, text) to authenticated;
grant execute on function public.lg_essay_queue(text, integer, uuid) to authenticated;
grant execute on function public.lg_review_essay(uuid, text, text) to authenticated;

comment on table public.lg_essay_tasks is 'L-1 yozma topshiriq (insho). Qoralama — Admin/Expert, nashr — Admin.';
comment on table public.lg_essays is 'L-1 yozma javob. Qarorni faqat inson (biriktirilgan Expert yoki Admin) qiladi; ball yo''q.';
