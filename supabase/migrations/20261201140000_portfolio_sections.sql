-- Admin portfoliosi: yutuqlar guruhlari (`section`). Egasining qarori (2026-12-01): ochiq sahifada hujjatlar
-- guruhlab ko'rsatiladi — davlat mukofotlari, xalqaro, mualliflik guvohnomalari, Milliy sertifikat, malaka oshirish,
-- institut. Har guruh ichida yangisi birinchi.
--
-- Baza faqat guruh kodini saqlaydi va ruxsat etilgan kodlarni tekshiradi. Guruhlar tartibi bitta joyda —
-- `apps/web/src/lib/portfolio/shared.ts` (`PORTFOLIO_SECTIONS`); nomlari 4 tilda `apps/web/messages/*.json`.
-- Tartibni o'zgartirish migratsiya talab qilmaydi; yangi guruh qo'shish — shu tekshiruvga kod qo'shish.
--
-- Mavjud qatorlar `other` guruhiga tushadi (Admin keyin tahrirlaydi). Funksiyalar imzosi kengaytiriladi, yangi
-- parametr oxirida va standart qiymatli: eski chaqiruvlar o'zgarishsiz ishlaydi.
-- Orqaga qaytarish rejasi: docs/PORTFOLIO_SECTIONS_MIGRATION.md.

alter table public.portfolio_achievements
  add column section text not null default 'other',
  add constraint portfolio_achievements_section_known check (
    section in ('state_award', 'international', 'copyright', 'national_certificate', 'professional_development', 'institute', 'other')
  );

comment on column public.portfolio_achievements.section is 'Ochiq sahifadagi guruh. Tartib va nomlar ilovada (PORTFOLIO_SECTIONS).';

drop index public.portfolio_achievements_published_idx;
create index portfolio_achievements_published_idx on public.portfolio_achievements (section, issued_on desc nulls last, sort_order, created_at desc)
  where status = 'published';

-- ---------------------------------------------------------------------------------------------
-- Ochiq ro'yxat: `section` qo'shiladi (qaytariladigan ustunlar o'zgargani uchun funksiya qayta yaratiladi).
-- ---------------------------------------------------------------------------------------------
drop function public.published_portfolio_achievements();

create function public.published_portfolio_achievements()
returns table (
  id uuid,
  category text,
  section text,
  title text,
  issuer text,
  issued_on date,
  description text,
  revision uuid,
  page_count integer,
  published_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.category, a.section, a.title, a.issuer, a.issued_on, a.description, a.revision, a.page_count, a.published_at
  from public.portfolio_achievements a
  where a.status = 'published'
  order by a.issued_on desc nulls last, a.sort_order, a.created_at desc;
$$;

revoke all on function public.published_portfolio_achievements() from public;
grant execute on function public.published_portfolio_achievements() to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Yaratish: `p_section` (standart `other`) va `p_sort_order` (standart 0). Avval yaratishda tartib raqami
-- qabul qilinmas edi: formadagi qiymat yo'qolardi va uni alohida tahrirlash kerak edi.
-- ---------------------------------------------------------------------------------------------
drop function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint);

create function public.create_portfolio_achievement(
  p_id uuid,
  p_revision uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sha256 text,
  p_size bigint,
  p_section text default 'other',
  p_sort_order integer default 0
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := p_id::text || '/' || p_revision::text || '.pdf';
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_id is null or p_revision is null or p_size is null or p_size <= 0 or v_sha !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid document description' using errcode = 'invalid_parameter_value';
  end if;
  perform private.portfolio_check_original(v_path, p_size);

  begin
    insert into public.portfolio_achievements (id, category, section, sort_order, title, issuer, issued_on, description, revision, original_path, sha256, size_bytes, created_by)
    values (
      p_id, p_category, coalesce(p_section, 'other'), coalesce(p_sort_order, 0), btrim(coalesce(p_title, '')), private.portfolio_clean(p_issuer),
      p_issued_on, private.portfolio_clean(p_description), p_revision, v_path, v_sha, p_size, (select auth.uid())
    );
  exception
    when unique_violation then
      raise exception 'already exists' using errcode = 'PL002';
    when check_violation then
      raise exception 'invalid achievement' using errcode = 'invalid_parameter_value';
  end;

  perform private.audit('portfolio.created', 'portfolio_achievement', p_id::text, jsonb_build_object('sha256', v_sha, 'size_bytes', p_size));
  return p_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Tahrirlash: `p_section` (berilmasa — o'zgarmaydi).
-- ---------------------------------------------------------------------------------------------
drop function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer);

create function public.update_portfolio_achievement(
  p_id uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sort_order integer default 0,
  p_section text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_portfolio() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  begin
    update public.portfolio_achievements set
      category = p_category,
      section = coalesce(p_section, section),
      title = btrim(coalesce(p_title, '')),
      issuer = private.portfolio_clean(p_issuer),
      issued_on = p_issued_on,
      description = private.portfolio_clean(p_description),
      sort_order = coalesce(p_sort_order, 0)
    where id = p_id;
  exception
    when check_violation or not_null_violation then
      raise exception 'invalid achievement' using errcode = 'invalid_parameter_value';
  end;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  perform private.audit('portfolio.updated', 'portfolio_achievement', p_id::text, '{}'::jsonb);
end;
$$;

revoke all on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint, text, integer) from public;
revoke all on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer, text) from public;
grant execute on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint, text, integer) to authenticated;
grant execute on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer, text) to authenticated;
