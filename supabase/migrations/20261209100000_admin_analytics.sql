-- Admin analitika markazi (yagona statistika bo'limi): foydalanuvchilar o'sishi, faollik, modullar, topshiriq va testlar,
-- portfolio va loyihalar — tanlangan davr, bo'lak (kun/hafta/oy/yil) va filtrlar bo'yicha, faqat sonlar.
--
-- Asosiy qoidalar:
-- * Raqamlar faqat bazadagi haqiqiy yozuvlardan. Sinov hisoblari (`profiles.is_test_account`) va ularning ishlari
--   hech bir raqamga kirmaydi — faqat «chiqarib tashlangan sinov hisoblari» soni alohida ko'rsatiladi. Sinov
--   hisobini Admin belgilaydi (`admin_set_test_account`, audit bilan). O'chirilgan va rad etilgan hisoblar kirmaydi.
-- * Faollik — foydalanuvchi shu kuni biror ish qilgan: kirgan yoki seansini yangilagan (Auth jurnali), audit
--   jurnalidagi amal, modul ishi (mashq, test, topshiriq, loyiha, amaliyot) yoki chat xabari.
-- * Takroriy hisob yo'q: o'tgan kunlar faolligi `private.analytics_activity_days` ga bir marta yig'iladi (keyingi
--   so'rovlar faqat shu jadvalni o'qiydi); faqat bugungi kun jonli hisoblanadi. Vaqtga oid ustunlarga indekslar.
-- * Shaxsiy ma'lumot qaytmaydi: na ism, na username, na telefon — faqat sonlar va umumiy guruh nomlari (fakultet,
--   yo'nalish, guruh — profil maydonlari erkin matn, katta-kichik harf va bo'shliqsiz guruhlanadi).
-- * Ruxsat: users.read/all (Admin). Boshqa rollar uchun PL001.
-- * Kun chegarasi — Toshkent vaqti (Asia/Tashkent).

-- 1. Vaqt bo'yicha indekslar (davr bo'yicha agregatsiya indeks bilan o'qiladi).
create index if not exists profiles_created_idx on public.profiles (created_at);
create index if not exists lg_attempts_created_idx on public.lg_attempts (created_at);
create index if not exists lg_test_attempts_submitted_idx on public.lg_test_attempts (submitted_at) where submitted_at is not null;
create index if not exists lg_lecture_progress_completed_idx on public.lg_lecture_progress (completed_at);
create index if not exists lg_essays_submitted_idx on public.lg_essays (submitted_at) where submitted_at is not null;
create index if not exists po_observations_submitted_idx on public.po_observations (submitted_at) where submitted_at is not null;
create index if not exists il_lessons_submitted_idx on public.il_lessons (submitted_at) where submitted_at is not null;
create index if not exists pj_projects_created_idx on public.pj_projects (created_at);
create index if not exists pp_submissions_submitted_idx on public.pp_submissions (submitted_at) where submitted_at is not null;
create index if not exists pp_portfolio_items_submitted_idx on public.pp_portfolio_items (submitted_at) where submitted_at is not null;
create index if not exists ch_messages_created_idx on public.ch_messages (created_at);

-- 2. Kunlik faollik yig'masi: (kun, foydalanuvchi) — o'tgan kunlar uchun bir marta yoziladi.
create table private.analytics_activity_days (
  day date not null,
  user_id uuid not null,
  primary key (day, user_id)
);
comment on table private.analytics_activity_days is 'Analitika: kim qaysi kuni faol bo''lgan (Toshkent kuni). Faqat o''tgan kunlar; bugun jonli hisoblanadi.';

create table private.analytics_rollup_state (
  id boolean primary key default true check (id),
  -- Shu kungacha (shu kun ham) yig'ilgan.
  last_day date not null
);

-- Qolgan private jadvallar kabi: RLS yoqilgan, API rollariga hech qanday huquq yo'q (faqat ruxsat tekshiradigan funksiyalar).
alter table private.analytics_activity_days enable row level security;
alter table private.analytics_rollup_state enable row level security;
revoke all on table private.analytics_activity_days, private.analytics_rollup_state from anon, authenticated, service_role;

-- Faollik manbalari: [p_since, p_until) oralig'ida faol bo'lgan (kun, foydalanuvchi) juftlari.
create function private.analytics_activity_source(p_since timestamptz, p_until timestamptz)
returns table (day date, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct (x.at at time zone 'Asia/Tashkent')::date, x.uid
  from (
    -- Auth: kirish, ro'yxatdan o'tish va seans yangilanishi (sahifadan foydalanish davom etmoqda).
    select e.created_at as at, (e.payload ->> 'actor_id')::uuid as uid
      from auth.audit_log_entries e
     where e.created_at >= p_since and e.created_at < p_until
       and (e.payload ->> 'action') in ('login', 'token_refreshed', 'user_signedup')
       and (e.payload ->> 'actor_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    union all
    select a.created_at, a.actor_id from public.audit_logs a where a.created_at >= p_since and a.created_at < p_until and a.actor_id is not null
    union all
    select a.created_at, a.student_id from public.lg_attempts a where a.created_at >= p_since and a.created_at < p_until
    union all
    select t.submitted_at, t.student_id from public.lg_test_attempts t where t.submitted_at >= p_since and t.submitted_at < p_until
    union all
    select l.completed_at, l.student_id from public.lg_lecture_progress l where l.completed_at >= p_since and l.completed_at < p_until
    union all
    select e.submitted_at, e.student_id from public.lg_essays e where e.submitted_at >= p_since and e.submitted_at < p_until
    union all
    select o.submitted_at, o.student_id from public.po_observations o where o.submitted_at >= p_since and o.submitted_at < p_until
    union all
    select l.submitted_at, l.author_id from public.il_lessons l where l.submitted_at >= p_since and l.submitted_at < p_until
    union all
    select p.created_at, p.owner_id from public.pj_projects p where p.created_at >= p_since and p.created_at < p_until
    union all
    select s.submitted_at, en.student_id from public.pp_submissions s join public.pp_enrollments en on en.id = s.enrollment_id
     where s.submitted_at >= p_since and s.submitted_at < p_until
    union all
    select i.submitted_at, en.student_id from public.pp_portfolio_items i join public.pp_enrollments en on en.id = i.enrollment_id
     where i.submitted_at >= p_since and i.submitted_at < p_until
    union all
    select m.created_at, m.author_id from public.ch_messages m where m.created_at >= p_since and m.created_at < p_until
  ) x
  where x.uid is not null;
$$;
revoke all on function private.analytics_activity_source(timestamptz, timestamptz) from public;

-- Kechagacha bo'lgan, hali yig'ilmagan kunlarni bitta o'qish bilan yig'adi. Bir vaqtda ikki so'rov bir ishni
-- takrorlamasligi uchun tranzaksiya qulfi.
create function private.analytics_rollup() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Tashkent')::date;
  v_last date;
begin
  perform pg_advisory_xact_lock(hashtext('pilla.analytics_rollup'));
  select s.last_day into v_last from private.analytics_rollup_state s;
  if v_last is not null and v_last >= v_today - 1 then
    return;
  end if;
  insert into private.analytics_activity_days (day, user_id)
  select src.day, src.user_id
    from private.analytics_activity_source(
      case when v_last is null then '-infinity'::timestamptz else ((v_last + 1)::timestamp at time zone 'Asia/Tashkent') end,
      (v_today::timestamp at time zone 'Asia/Tashkent')
    ) src
  on conflict do nothing;
  insert into private.analytics_rollup_state (id, last_day) values (true, v_today - 1)
  on conflict (id) do update set last_day = excluded.last_day;
end;
$$;
revoke all on function private.analytics_rollup() from public;

-- Erkin matnli profil maydoni (fakultet, yo'nalish, guruh) uchun guruhlash kaliti.
create function private.analytics_key(p_value text) returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(regexp_replace(btrim(coalesce(p_value, '')), '\s+', ' ', 'g')), '');
$$;
revoke all on function private.analytics_key(text) from public;

-- Filtr ro'yxati uchun erkin matnli maydon qiymatlari: har guruhning eng ko'p yozilgan shakli (haqiqiy hisoblardan).
create function private.analytics_options(p_kind text) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(o.label order by o.label), '[]'::jsonb)
  from (
    -- Eng ko'p yozilgan shakl; teng bo'lsa — «C» tartibida birinchisi (taqsimotdagi nom bilan bir xil, muhitga bog'liq emas).
    select mode() within group (order by btrim(v.value) collate "C") as label
    from (
      select case p_kind when 'faculty' then p.faculty_name when 'specialization' then p.specialization_name else p.group_name end as value
        from public.profiles p
       where not p.is_test_account and p.deleted_at is null and p.status not in ('rejected', 'deleted')
    ) v
    where private.analytics_key(v.value) is not null
    group by private.analytics_key(v.value)
    order by count(*) desc
    limit 300
  ) o;
$$;
revoke all on function private.analytics_options(text) from public;

-- 3. Analitika.
--   p_from, p_to — Toshkent kunlari (ikkalasi ham kiradi), oraliq ≤ 10 yil; kelajak bugungacha qisqartiriladi;
--   p_from = null — birinchi haqiqiy hisob ro'yxatdan o'tgan kundan.
--   p_bucket — 'day' | 'week' | 'month' | 'year' | null (avtomatik: ≤ 31 kun — kun, ≤ 182 — hafta, ≤ 3 yil — oy, aks holda yil).
--   p_filters — {"institution": uuid, "faculty", "specialization", "group": matn, "course": 1..6,
--                "study_form": matn, "module": observation|integration|linguistics|projects|practice}.
-- Modul filtri: modullar, topshiriq/test va portfolio bo'limlari shu modul bilan cheklanadi, faol foydalanuvchi —
-- shu modulda ish qilgan; ro'yxatdan o'tish ko'rsatkichlari modulga bog'liq emas.
create function public.admin_analytics(p_from date, p_to date, p_bucket text default null, p_filters jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_tz constant text := 'Asia/Tashkent';
  v_today date := (now() at time zone 'Asia/Tashkent')::date;
  v_to date;
  v_bucket text := p_bucket;
  v_step interval;
  v_filters jsonb := coalesce(p_filters, '{}'::jsonb);
  v_institution uuid;
  v_faculty text;
  v_specialization text;
  v_group text;
  v_course smallint;
  v_study_form text;
  v_module text;
  v_from_ts timestamptz;
  v_to_ts timestamptz;
  v_scope uuid[];
  v_result jsonb;
begin
  if not private.has_permission('users.read', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;

  -- Davr. Boshlanish berilmasa — birinchi haqiqiy (sinov emas) hisob ro'yxatdan o'tgan kun («butun davr»).
  if p_from is null then
    p_from := coalesce((
      select min((p.created_at at time zone v_tz)::date) from public.profiles p
       where p.deleted_at is null and not p.is_test_account and p.status not in ('rejected', 'deleted')
    ), v_today);
  end if;
  if p_to is null or p_from > p_to or p_to - p_from > 3660 then
    raise exception 'invalid period' using errcode = '22023', hint = 'period';
  end if;
  v_to := least(p_to, v_today);
  if p_from > v_to then
    raise exception 'invalid period' using errcode = '22023', hint = 'period';
  end if;
  if v_bucket is null then
    v_bucket := case when v_to - p_from <= 31 then 'day' when v_to - p_from <= 182 then 'week' when v_to - p_from <= 1100 then 'month' else 'year' end;
  end if;
  if v_bucket not in ('day', 'week', 'month', 'year') or (v_bucket = 'day' and v_to - p_from > 400) or (v_bucket = 'week' and v_to - p_from > 2800) then
    raise exception 'invalid bucket' using errcode = '22023', hint = 'bucket';
  end if;
  v_step := ('1 ' || v_bucket)::interval;
  v_from_ts := p_from::timestamp at time zone v_tz;
  v_to_ts := (v_to + 1)::timestamp at time zone v_tz;

  -- Filtrlar (noma'lum kalit yoki noto'g'ri qiymat — xato, jim e'tiborsiz qoldirilmaydi).
  if jsonb_typeof(v_filters) <> 'object' or exists (
    select 1 from jsonb_object_keys(v_filters) k where k not in ('institution', 'faculty', 'specialization', 'group', 'course', 'study_form', 'module')
  ) then
    raise exception 'invalid filters' using errcode = '22023', hint = 'filters';
  end if;
  begin
    v_institution := nullif(v_filters ->> 'institution', '')::uuid;
    v_course := nullif(v_filters ->> 'course', '')::smallint;
  exception when others then
    raise exception 'invalid filters' using errcode = '22023', hint = 'filters';
  end;
  v_faculty := private.analytics_key(v_filters ->> 'faculty');
  v_specialization := private.analytics_key(v_filters ->> 'specialization');
  v_group := private.analytics_key(v_filters ->> 'group');
  v_study_form := nullif(btrim(coalesce(v_filters ->> 'study_form', '')), '');
  v_module := nullif(btrim(coalesce(v_filters ->> 'module', '')), '');
  if (v_course is not null and v_course not between 1 and 6)
     or (v_module is not null and v_module not in ('observation', 'integration', 'linguistics', 'projects', 'practice')) then
    raise exception 'invalid filters' using errcode = '22023', hint = 'filters';
  end if;

  perform private.analytics_rollup();

  -- Qamrov: haqiqiy (sinov emas), o'chirilmagan, rad etilmagan hisoblar, filtrlar bo'yicha.
  v_scope := array(
    select p.id from public.profiles p
     where p.deleted_at is null and not p.is_test_account and p.status not in ('rejected', 'deleted')
       and (v_institution is null or p.institution_id = v_institution)
       and (v_faculty is null or private.analytics_key(p.faculty_name) = v_faculty)
       and (v_specialization is null or private.analytics_key(p.specialization_name) = v_specialization)
       and (v_group is null or private.analytics_key(p.group_name) = v_group)
       and (v_course is null or p.course_year = v_course)
       and (v_study_form is null or p.study_form = v_study_form)
  );

  with
  scope as (select u.id from unnest(v_scope) u(id)),
  people as (
    select p.id, p.status::text as status, p.created_at, (p.created_at at time zone v_tz)::date as day,
           p.institution_id, p.faculty_name, p.specialization_name, p.group_name, p.course_year, p.study_form
      from public.profiles p join scope s on s.id = p.id
  ),
  buckets as (
    select g::date as start, least((g + v_step)::date - 1, v_to) as finish
      from generate_series(date_trunc(v_bucket, p_from::timestamp), v_to::timestamp, v_step) g
  ),
  -- Modul ishlari (davr ichida, qamrovdagi foydalanuvchilar): modul, tur, foydalanuvchi, kun.
  events as (
    select x.module, x.kind, x.uid, (x.at at time zone v_tz)::date as day
    from (
      select 'linguistics'::text as module, 'exercise'::text as kind, a.student_id as uid, a.created_at as at
        from public.lg_attempts a where a.created_at >= v_from_ts and a.created_at < v_to_ts
      union all
      select 'linguistics', 'test', t.student_id, t.submitted_at from public.lg_test_attempts t where t.submitted_at >= v_from_ts and t.submitted_at < v_to_ts
      union all
      select 'linguistics', 'lecture', l.student_id, l.completed_at from public.lg_lecture_progress l where l.completed_at >= v_from_ts and l.completed_at < v_to_ts
      union all
      select 'linguistics', 'assignment', e.student_id, e.submitted_at from public.lg_essays e where e.submitted_at >= v_from_ts and e.submitted_at < v_to_ts
      union all
      select 'observation', 'assignment', o.student_id, o.submitted_at from public.po_observations o where o.submitted_at >= v_from_ts and o.submitted_at < v_to_ts
      union all
      select 'integration', 'assignment', l.author_id, l.submitted_at from public.il_lessons l where l.submitted_at >= v_from_ts and l.submitted_at < v_to_ts
      union all
      select 'projects', 'project', p.owner_id, p.created_at from public.pj_projects p where p.created_at >= v_from_ts and p.created_at < v_to_ts and p.deleted_at is null
      union all
      select 'practice', 'assignment', en.student_id, s.submitted_at from public.pp_submissions s join public.pp_enrollments en on en.id = s.enrollment_id
       where s.submitted_at >= v_from_ts and s.submitted_at < v_to_ts
      union all
      select 'practice', 'portfolio', en.student_id, i.submitted_at from public.pp_portfolio_items i join public.pp_enrollments en on en.id = i.enrollment_id
       where i.submitted_at >= v_from_ts and i.submitted_at < v_to_ts and i.deleted_at is null
    ) x
    join scope s on s.id = x.uid
    where v_module is null or x.module = v_module
  ),
  -- Faol (kun, foydalanuvchi): modul tanlangan bo'lsa — shu modul ishlari; aks holda yig'ma + bugun jonli.
  active as (
    select e.day, e.uid as user_id from events e where v_module is not null
    union
    select d.day, d.user_id from private.analytics_activity_days d join scope s on s.id = d.user_id
     where v_module is null and d.day between p_from and least(v_to, v_today - 1)
    union
    select src.day, src.user_id from private.analytics_activity_source(v_today::timestamp at time zone v_tz, now() + interval '1 minute') src
      join scope s on s.id = src.user_id
     where v_module is null and v_to = v_today
  ),
  dist as (
    select kind, label, n from (
      -- Guruh nomi — eng ko'p yozilgan shakl (filtr ro'yxatidagi bilan bir xil); teng bo'lsa «C» tartibi (saralash qoidasidan qat'i nazar).
      select 'faculty'::text as kind, mode() within group (order by btrim(p.faculty_name) collate "C") as label, count(*) as n
        from people p where private.analytics_key(p.faculty_name) is not null group by private.analytics_key(p.faculty_name)
      union all
      select 'specialization', mode() within group (order by btrim(p.specialization_name) collate "C"), count(*)
        from people p where private.analytics_key(p.specialization_name) is not null group by private.analytics_key(p.specialization_name)
      union all
      select 'course', p.course_year::text, count(*) from people p where p.course_year is not null group by p.course_year
      union all
      select 'study_form', p.study_form, count(*) from people p where p.study_form is not null group by p.study_form
    ) d
  )
  select jsonb_build_object(
    'generated_at', now(),
    'timezone', v_tz,
    'period', jsonb_build_object('from', p_from, 'to', v_to, 'requested_to', p_to, 'bucket', v_bucket),
    'filters', jsonb_strip_nulls(jsonb_build_object(
      'institution', v_institution, 'faculty', v_filters ->> 'faculty', 'specialization', v_filters ->> 'specialization',
      'group', v_filters ->> 'group', 'course', v_course, 'study_form', v_study_form, 'module', v_module)),
    'excluded', jsonb_build_object(
      'test_accounts', (select count(*) from public.profiles p where p.is_test_account and p.deleted_at is null)
    ),
    'kpis', jsonb_build_object(
      'total', (select count(*) from people p where p.created_at < v_to_ts),
      'by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (select p.status, count(*) as n from people p group by 1) s), '{}'::jsonb),
      'new_today', (select count(*) from people p where p.day = v_today),
      'new_7d', (select count(*) from people p where p.day > v_today - 7),
      'new_30d', (select count(*) from people p where p.day > v_today - 30),
      'new_in_period', (select count(*) from people p where p.day between p_from and v_to),
      'active_in_period', (select count(distinct a.user_id) from active a where a.day between p_from and v_to),
      'active_accounts', (select count(*) from people p where p.status = 'active' and p.created_at < v_to_ts)
    ),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object(
        'start', b.start,
        'end', b.finish,
        'new', (select count(*) from people p where p.day between greatest(b.start, p_from) and b.finish),
        'total', (select count(*) from people p where p.day <= b.finish),
        'active', (select count(distinct a.user_id) from active a where a.day between greatest(b.start, p_from) and b.finish),
        'modules', (
          select jsonb_build_object(
            'observation', count(*) filter (where e.module = 'observation'),
            'integration', count(*) filter (where e.module = 'integration'),
            'linguistics', count(*) filter (where e.module = 'linguistics'),
            'projects', count(*) filter (where e.module = 'projects'),
            'practice', count(*) filter (where e.module = 'practice'))
          from events e where e.day between greatest(b.start, p_from) and b.finish),
        'tasks', (
          select jsonb_build_object(
            'exercises', count(*) filter (where e.kind = 'exercise'),
            'tests', count(*) filter (where e.kind = 'test'),
            'assignments', count(*) filter (where e.kind = 'assignment'))
          from events e where e.day between greatest(b.start, p_from) and b.finish)
      ) order by b.start)
      from buckets b
    ), '[]'::jsonb),
    'modules', (
      select jsonb_object_agg(m.module, jsonb_build_object(
        'events', (select count(*) from events e where e.module = m.module),
        'students', (select count(distinct e.uid) from events e where e.module = m.module)))
      from (values ('observation'), ('integration'), ('linguistics'), ('projects'), ('practice')) m(module)
    ),
    'tasks', jsonb_build_object(
      'exercises', (select count(*) from events e where e.kind = 'exercise'),
      'exercises_correct', (
        select count(*) from public.lg_attempts a join scope s on s.id = a.student_id
         where a.correct and a.created_at >= v_from_ts and a.created_at < v_to_ts and (v_module is null or v_module = 'linguistics')),
      'tests', (select count(*) from events e where e.kind = 'test'),
      'assignments', (select count(*) from events e where e.kind = 'assignment'),
      'lectures', (select count(*) from events e where e.kind = 'lecture')
    ),
    'distribution', jsonb_build_object(
      'faculty', coalesce((select jsonb_agg(jsonb_build_object('label', d.label, 'n', d.n) order by d.n desc, d.label collate "C") from dist d where d.kind = 'faculty'), '[]'::jsonb),
      'specialization', coalesce((select jsonb_agg(jsonb_build_object('label', d.label, 'n', d.n) order by d.n desc, d.label collate "C") from dist d where d.kind = 'specialization'), '[]'::jsonb),
      'course', coalesce((select jsonb_agg(jsonb_build_object('label', d.label, 'n', d.n) order by d.label) from dist d where d.kind = 'course'), '[]'::jsonb),
      'study_form', coalesce((select jsonb_agg(jsonb_build_object('label', d.label, 'n', d.n) order by d.n desc, d.label collate "C") from dist d where d.kind = 'study_form'), '[]'::jsonb),
      'institution', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'n', c.n) order by c.n desc, i.id)
          from (select p.institution_id, count(*) as n from people p where p.institution_id is not null group by 1) c
          join public.institutions i on i.id = c.institution_id
      ), '[]'::jsonb),
      'unspecified', (select count(*) from people p where private.analytics_key(p.faculty_name) is null and p.course_year is null and p.institution_id is null)
    ),
    -- Portfolio va loyihalar: hozirgi holat (qamrovdagi egalar) va davrda qo'shilganlar.
    'portfolio', jsonb_build_object(
      'projects', coalesce((
        select jsonb_object_agg(s.status, s.n) from (
          select pr.status, count(*) as n from public.pj_projects pr join scope sc on sc.id = pr.owner_id where pr.deleted_at is null group by 1) s
      ), '{}'::jsonb),
      'projects_new', (select count(*) from events e where e.kind = 'project'),
      'portfolio_items', coalesce((
        select jsonb_object_agg(s.status, s.n) from (
          select i.status, count(*) as n from public.pp_portfolio_items i join public.pp_enrollments en on en.id = i.enrollment_id
            join scope sc on sc.id = en.student_id where i.deleted_at is null group by 1) s
      ), '{}'::jsonb),
      'portfolio_new', (select count(*) from events e where e.kind = 'portfolio'),
      'competition_entries', (
        select count(*) from public.pj_competition_entries ce join public.pj_projects pr on pr.id = ce.project_id
          join scope sc on sc.id = pr.owner_id where ce.withdrawn_at is null)
    ),
    -- Filtr variantlari: barcha haqiqiy hisoblardan (tanlangan filtrdan qat'i nazar), faqat guruh nomlari.
    'options', jsonb_build_object(
      'institutions', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) order by i.name ->> 'uz')
          from public.institutions i
         where exists (select 1 from public.profiles p where p.institution_id = i.id and not p.is_test_account and p.deleted_at is null)
      ), '[]'::jsonb),
      'faculties', private.analytics_options('faculty'),
      'specializations', private.analytics_options('specialization'),
      'groups', private.analytics_options('group'),
      'study_forms', coalesce((
        select jsonb_agg(distinct p.study_form) from public.profiles p
         where p.study_form is not null and not p.is_test_account and p.deleted_at is null
      ), '[]'::jsonb)
    )
  ) into v_result;
  return v_result;
end;
$$;

comment on function public.admin_analytics(date, date, text, jsonb) is
  'Admin analitika markazi: davr/bo''lak/filtrlar bo''yicha faqat sonlar; sinov hisoblari chiqarib tashlanadi. Ruxsat: users.read/all.';

revoke all on function public.admin_analytics(date, date, text, jsonb) from public, anon;
grant execute on function public.admin_analytics(date, date, text, jsonb) to authenticated;

-- 4. Sinov hisobini belgilash (Admin, audit bilan). Belgilangan hisob va uning ishlari analitikaga kirmaydi;
-- hisobning o'zi odatdagidek ishlaydi. Ruxsat: users.manage/all.
create function public.admin_set_test_account(p_user_id uuid, p_test boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_permission('users.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_test is null then
    raise exception 'invalid' using errcode = '22023', hint = 'test';
  end if;
  update public.profiles set is_test_account = p_test where id = p_user_id and deleted_at is null and is_test_account is distinct from p_test;
  if not found then
    if not exists (select 1 from public.profiles where id = p_user_id and deleted_at is null) then
      raise exception 'not found' using errcode = 'PL001';
    end if;
    return;
  end if;
  perform private.audit(case when p_test then 'users.marked_test' else 'users.unmarked_test' end, 'profile', p_user_id::text);
end;
$$;

comment on function public.admin_set_test_account(uuid, boolean) is 'Admin: hisobni sinov deb belgilash/olib tashlash (analitikaga kirmaydi). Ruxsat: users.manage/all.';

revoke all on function public.admin_set_test_account(uuid, boolean) from public, anon;
grant execute on function public.admin_set_test_account(uuid, boolean) to authenticated;
