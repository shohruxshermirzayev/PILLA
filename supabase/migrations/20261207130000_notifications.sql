-- Bildirishnomalar markazi: boshqa odamning amali foydalanuvchiga taalluqli bo'lsa (arizasi tasdiqlandi, ishi baholandi yoki
-- qaytarildi, loyihasi bo'yicha qaror chiqdi, unga tekshirish biriktirildi va h.k.), ilova ichida xabar paydo bo'ladi.
-- Ichki chat bu yerga kirmaydi: unda o'qilmaganlar belgisi bor (takrorlanmaydi).
--
-- Manba — audit jurnali: `public.audit_logs` ga yozilgan aniq (ro'yxatdagi) amallar trigger orqali bildirishnomaga
-- aylanadi. Modul funksiyalari o'zgarmaydi; yangi amal qo'shish — shu fayldagi xaritaga bitta qator.
-- Xarita (amal → qabul qiluvchi → havola):
--   registrations.approved          → ariza egasi (entity = profil)              → /app
--   po.submission_reviewed          → kuzatuv talabasi (topshirish → kuzatuv)      → /observation/results/<kuzatuv>
--   integration.lesson_reviewed     → dars rejasi muallifi                         → /integration/<reja>
--   projects.decided                → loyihaning faol mualliflari                  → /projects/<loyiha>
--   projects.evaluated              → loyihaning faol mualliflari                  → /projects/<loyiha>
--   projects.member_invited         → taklif qilingan foydalanuvchi (metadata)     → /projects
--   practice.enrolled               → amaliyotga biriktirilgan talaba              → /practice/<biriktirish>
--   practice.reviewed               → amaliyot talabasi (metadata.enrollment_id)   → /practice/<biriktirish>?tab=<bo'lim>
--   practice.assessment_confirmed   → amaliyot talabasi                            → /practice/<biriktirish>?tab=assessment
--   practice.assessment_returned    → bahoni qo'ygan rahbar (assessed_by)          → /practice/<biriktirish>?tab=assessment
--   experts.assigned                → biriktirilgan Expert                          → modul navbati (/observation/review va h.k.)
-- Ataylab xaritada YO'Q: `registrations.info_requested` va `registrations.rejected` (hisob faol emas — bildirishnomalarni
-- ko'ra olmaydi; qaror holat sahifasida ko'rsatiladi), `practice.group_enrolled` (audit yozuvida talabalar ro'yxati yo'q),
-- `chat.*` (o'z belgisi bor).
--
-- Qoidalar:
--   * amal bajaruvchisi o'ziga bildirishnoma olmaydi (qabul qiluvchi = bajaruvchi → o'tkazib yuboriladi);
--   * xaritada yo'q amal hech narsa yaratmaydi va asosiy tranzaksiyaga ta'sir qilmaydi; xaritadagi amal uchun ham
--     bildirishnoma yozilmasa (kutilmagan xato) — faqat ogohlantirish, asosiy amal (baholash, qaror) bekor qilinmaydi;
--   * foydalanuvchi faqat o'z bildirishnomalarini o'qiydi (RLS); yozish va o'qildi belgisi — faqat funksiyalar orqali;
--   * hisob anonimlashtirilsa (`users.anonymized`), uning bildirishnomalari o'chiriladi (shu trigger orqali —
--     `anonymize_profile` o'zgarmaydi).
-- Xatolar: PL001 topilmadi yoki ruxsat yo'q.
--
-- Saqlash muddati: hozircha cheklanmagan. Keyinchalik o'qilgan va 180 kundan eski yozuvlarni o'chiradigan rejalashtirilgan
-- vazifa qo'shilishi mumkin (o'shanda `created_at` bo'yicha indeks ham qo'shiladi). Bu migratsiyada cron yo'q.

-- ---------------------------------------------------------------------------------------------
-- 1. Jadval.
-- ---------------------------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default private.uuidv7(),
  recipient_id uuid not null references public.profiles (id),
  kind text not null,
  entity_type text,
  entity_id text,
  -- Ilova ichidagi nisbiy manzil (til prefiksisiz): faqat `/` bilan boshlanadi, `//` va boshqa sayt manzili emas.
  link text,
  actor_id uuid references public.profiles (id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  -- Yozilish tartibi (audit_logs.seq kabi): ro'yxat va kursor shu bo'yicha — bir xil vaqtli yozuvlar ham aniq tartibda.
  seq bigint generated always as identity,
  constraint notifications_kind_format check (kind ~ '^[a-z_]+(\.[a-z_]+)+$'),
  constraint notifications_link_format check (
    link is null or (char_length(link) <= 300 and link ~ '^/[A-Za-z0-9/_?=&#.-]*$' and position('//' in link) = 0)
  ),
  constraint notifications_metadata_object check (jsonb_typeof(metadata) = 'object')
);
create unique index notifications_seq_key on public.notifications (seq);
create index notifications_recipient_idx on public.notifications (recipient_id, seq desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;

alter table public.notifications enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 2. RLS: faqat o'qish, faqat o'zinikini (faol hisob). Yozish, o'qildi belgisi — funksiyalar.
-- ---------------------------------------------------------------------------------------------
create policy notifications_select_own on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()) and (select private.is_active_mfa()));

grant select on public.notifications to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Audit jurnalidan bildirishnoma (trigger).
-- ---------------------------------------------------------------------------------------------
create function private.notify_from_audit() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  v_meta jsonb := coalesce(new.metadata, '{}'::jsonb);
  v_id uuid;
  v_ref uuid;
  v_kind text;
  v_link text;
  v_extra jsonb := '{}'::jsonb;
  v_recipients uuid[];
begin
  -- Anonimlashtirilgan hisobning bildirishnomalari o'chadi (ularda boshqa shaxsiy ma'lumot yo'q, lekin egasi endi yo'q).
  if new.action = 'users.anonymized' then
    if new.entity_id ~ v_uuid then
      delete from public.notifications where recipient_id = new.entity_id::uuid;
    end if;
    return null;
  end if;

  if new.action not in (
    'registrations.approved', 'po.submission_reviewed', 'integration.lesson_reviewed', 'projects.decided', 'projects.evaluated',
    'projects.member_invited', 'practice.enrolled', 'practice.reviewed', 'practice.assessment_confirmed',
    'practice.assessment_returned', 'experts.assigned'
  ) or new.entity_id is null or new.entity_id !~ v_uuid then
    return null;
  end if;
  v_id := new.entity_id::uuid;

  begin
    case new.action
      when 'registrations.approved' then
        v_recipients := array[v_id];
        v_kind := 'registration.approved';
        v_link := '/app';

      when 'po.submission_reviewed' then
        select array[o.student_id], o.id into v_recipients, v_ref
        from public.po_submissions s join public.po_observations o on o.id = s.observation_id
        where s.id = v_id;
        v_kind := case v_meta ->> 'decision' when 'graded' then 'observation.graded' when 'returned' then 'observation.returned' end;
        v_link := '/observation/results/' || v_ref::text;

      when 'integration.lesson_reviewed' then
        select array[l.author_id] into v_recipients from public.il_lessons l where l.id = v_id;
        v_kind := case v_meta ->> 'decision' when 'approved' then 'integration.approved' when 'returned' then 'integration.returned' end;
        v_link := '/integration/' || v_id::text;

      when 'projects.decided', 'projects.evaluated' then
        select array_agg(distinct m.user_id) into v_recipients
        from public.pj_members m
        where m.project_id = v_id and m.status = 'active';
        v_kind := case
          when new.action = 'projects.decided' then
            case v_meta ->> 'decision'
              when 'approved' then 'projects.approved'
              when 'changes_requested' then 'projects.changes_requested'
              when 'rejected' then 'projects.rejected'
            end
          else
            case v_meta ->> 'outcome' when 'passed' then 'projects.evaluation_passed' when 'revise' then 'projects.evaluation_revise' end
        end;
        v_link := '/projects/' || v_id::text;

      when 'projects.member_invited' then
        if coalesce(v_meta ->> 'user_id', '') ~ v_uuid then
          v_recipients := array[(v_meta ->> 'user_id')::uuid];
        end if;
        v_kind := 'projects.invited';
        v_link := '/projects';

      when 'practice.enrolled' then
        select array[e.student_id] into v_recipients from public.pp_enrollments e where e.id = v_id;
        v_kind := 'practice.enrolled';
        v_link := '/practice/' || v_id::text;

      when 'practice.reviewed' then
        if coalesce(v_meta ->> 'enrollment_id', '') ~ v_uuid then
          v_ref := (v_meta ->> 'enrollment_id')::uuid;
          select array[e.student_id] into v_recipients from public.pp_enrollments e where e.id = v_ref;
        end if;
        v_kind := case v_meta ->> 'decision' when 'accepted' then 'practice.accepted' when 'returned' then 'practice.returned' end;
        -- Bo'lim (ilova yorlig'i) ish turidan: practice_entry → kundalik va h.k.
        v_link := '/practice/' || v_ref::text || '?tab=' || case new.entity_type
          when 'practice_entry' then 'diary'
          when 'practice_lesson' then 'lessons'
          when 'practice_submission' then 'tasks'
          when 'practice_portfolio' then 'portfolio'
          when 'practice_report' then 'report'
          else 'overview'
        end;
        v_extra := jsonb_build_object('item', substr(coalesce(new.entity_type, ''), 10));

      when 'practice.assessment_confirmed', 'practice.assessment_returned' then
        select case when new.action = 'practice.assessment_confirmed' then array[e.student_id] else array[a.assessed_by] end, a.enrollment_id
          into v_recipients, v_ref
        from public.pp_assessments a join public.pp_enrollments e on e.id = a.enrollment_id
        where a.id = v_id;
        v_kind := new.action;
        v_link := '/practice/' || v_ref::text || '?tab=assessment';

      when 'experts.assigned' then
        v_recipients := array[v_id];
        v_kind := 'experts.assigned';
        v_link := case v_meta ->> 'module_code'
          when 'pedagogical_observation' then '/observation/review'
          when 'innovative_lessons' then '/integration/review'
          when 'practice_portfolio' then '/practice/review'
          else '/app'
        end;
        v_extra := jsonb_build_object('module', coalesce(v_meta ->> 'module_code', ''));
    end case;

    if v_kind is null or v_link is null then
      return null;
    end if;
    insert into public.notifications (recipient_id, kind, entity_type, entity_id, link, actor_id, metadata)
    select distinct r, v_kind, new.entity_type, new.entity_id, v_link, new.actor_id, v_extra
    from unnest(coalesce(v_recipients, '{}'::uuid[])) as r
    where r is not null and r is distinct from new.actor_id;
  exception when others then
    -- Bildirishnoma — ikkinchi darajali: u yozilmasa ham asosiy amal (baho, qaror) saqlanadi.
    raise warning 'notification skipped for %: %', new.action, sqlstate;
  end;
  return null;
end;
$$;

create trigger audit_logs_notify
  after insert on public.audit_logs
  for each row execute function private.notify_from_audit();

-- ---------------------------------------------------------------------------------------------
-- 4. Funksiyalar (API).
-- ---------------------------------------------------------------------------------------------

-- Ro'yxat: eng yangisi birinchi, kursor bilan (`p_before` — oldingi sahifaning oxirgi bildirishnomasi).
create function public.notifications_list(p_limit integer default 30, p_before uuid default null)
returns table (
  id uuid, kind text, entity_type text, entity_id text, link text, metadata jsonb, created_at timestamptz, read_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_cursor public.notifications;
begin
  if v_me is null or not private.is_active_mfa() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_before is not null then
    select * into v_cursor from public.notifications n where n.id = p_before and n.recipient_id = v_me;
    if not found then
      raise exception 'not found' using errcode = 'PL001';
    end if;
  end if;
  return query
    select n.id, n.kind, n.entity_type, n.entity_id, n.link, n.metadata, n.created_at, n.read_at
    from public.notifications n
    where n.recipient_id = v_me
      and (p_before is null or n.seq < v_cursor.seq)
    order by n.seq desc
    limit least(greatest(coalesce(p_limit, 30), 1), 100);
end;
$$;

-- O'qilmaganlar soni (sarlavhadagi qo'ng'iroq belgisi uchun). Faol bo'lmagan hisob uchun — 0.
create function public.notifications_unread_count() returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.notifications n
  where n.recipient_id = (select auth.uid()) and n.read_at is null and private.is_active_mfa();
$$;

-- O'qildi belgisi: bittasi (`p_id`) yoki hammasi (null). Belgilangan yozuvlar sonini qaytaradi; avval o'qilgani — 0.
create function public.notifications_mark_read(p_id uuid default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_count integer;
begin
  if v_me is null or not private.is_active_mfa() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_id is not null and not exists (select 1 from public.notifications n where n.id = p_id and n.recipient_id = v_me) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  update public.notifications n set read_at = now()
  where n.recipient_id = v_me and n.read_at is null and (p_id is null or n.id = p_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Huquqlar.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.notify_from_audit() from public;

revoke all on function public.notifications_list(integer, uuid) from public, anon;
revoke all on function public.notifications_unread_count() from public, anon;
revoke all on function public.notifications_mark_read(uuid) from public, anon;

grant execute on function public.notifications_list(integer, uuid) to authenticated;
grant execute on function public.notifications_unread_count() to authenticated;
grant execute on function public.notifications_mark_read(uuid) to authenticated;
