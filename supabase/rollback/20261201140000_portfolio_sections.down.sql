-- Orqaga qaytarish: 20261201140000_portfolio_sections.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261201140000_portfolio_sections.down.sql
--   docker exec supabase_db_pilla psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261201140000'"
--
-- Ta'siri: `section` ustuni va undagi qiymatlar o'chadi (yutuqlar, fayllar va e'lon holati qoladi); funksiyalar
-- 20261201130000 dagi ko'rinishiga qaytadi. Ilova kodi ham `section` siz versiyaga qaytarilishi kerak
-- (aks holda Admin ro'yxati "ko'rsatib bo'lmadi" deydi, ochiq sahifa hammasini "Boshqa hujjatlar" ostida ko'rsatadi).

drop function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint, text, integer);
drop function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer, text);
drop function public.published_portfolio_achievements();

drop index public.portfolio_achievements_published_idx;
alter table public.portfolio_achievements drop constraint portfolio_achievements_section_known;
alter table public.portfolio_achievements drop column section;
create index portfolio_achievements_published_idx on public.portfolio_achievements (sort_order, issued_on desc nulls last, created_at desc) where status = 'published';

-- 20261201130000_admin_portfolio.sql dagi asl ko'rinish (o'zgartirilmagan nusxa).
create function public.published_portfolio_achievements()
returns table (
  id uuid,
  category text,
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
  select a.id, a.category, a.title, a.issuer, a.issued_on, a.description, a.revision, a.page_count, a.published_at
  from public.portfolio_achievements a
  where a.status = 'published'
  order by a.sort_order, a.issued_on desc nulls last, a.created_at desc;
$$;

revoke all on function public.published_portfolio_achievements() from public;
grant execute on function public.published_portfolio_achievements() to anon, authenticated;

create function public.create_portfolio_achievement(
  p_id uuid,
  p_revision uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sha256 text,
  p_size bigint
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
    insert into public.portfolio_achievements (id, category, title, issuer, issued_on, description, revision, original_path, sha256, size_bytes, created_by)
    values (
      p_id, p_category, btrim(coalesce(p_title, '')), private.portfolio_clean(p_issuer), p_issued_on, private.portfolio_clean(p_description),
      p_revision, v_path, v_sha, p_size, (select auth.uid())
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

create function public.update_portfolio_achievement(
  p_id uuid,
  p_category text,
  p_title text,
  p_issuer text,
  p_issued_on date,
  p_description text,
  p_sort_order integer default 0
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

revoke all on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint) from public;
revoke all on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer) from public;
grant execute on function public.create_portfolio_achievement(uuid, uuid, text, text, text, date, text, text, bigint) to authenticated;
grant execute on function public.update_portfolio_achievement(uuid, text, text, text, date, text, integer) to authenticated;
