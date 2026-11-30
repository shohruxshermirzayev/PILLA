-- Muassasalar ma'lumotnomasini Admin yuritishi (D-47).
--
-- Ro'yxatni Admin yuritadi: qo'shadi, nomini tahrirlaydi, arxivlaydi va qaytaradi. O'chirish yo'q: muassasa profillarda
-- ko'rsatilgan bo'lishi mumkin, arxivlash esa uni yangi arizalarda ko'rsatmaydi, mavjud profillarga tegmaydi. API rollariga
-- jadvalga yozish huquqi berilmaydi (D-46): har bir o'zgarish ruxsat tekshiruvi va audit bilan funksiya orqali.
-- Ruxsat: settings.manage (Admin, aal2).

-- O'zbekcha nom barcha muassasalar orasida yagona (arxivlanganlar bilan ham): ikki marta qo'shishni to'sadi.
create unique index institutions_name_uz_key on public.institutions (lower(btrim(name ->> 'uz')));

-- Nomni tekshiradi va tozalaydi: faqat ma'lum tillar, `uz` majburiy, matn 1..200 belgi. Bo'sh qiymatli kalit tushiriladi.
create function private.clean_institution_name(p_name jsonb) returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result jsonb := '{}'::jsonb;
  v_key text;
  v_value jsonb;
  v_text text;
begin
  if p_name is null or jsonb_typeof(p_name) <> 'object' then
    raise exception 'name must be an object' using errcode = 'invalid_parameter_value';
  end if;
  for v_key, v_value in select * from jsonb_each(p_name) loop
    if v_key not in ('uz', 'uz-Cyrl', 'ru', 'en') then
      raise exception 'unknown language' using errcode = 'invalid_parameter_value';
    end if;
    if jsonb_typeof(v_value) <> 'string' then
      raise exception 'name must be text' using errcode = 'invalid_parameter_value';
    end if;
    v_text := btrim(v_value #>> '{}');
    if char_length(v_text) > 200 then
      raise exception 'name is too long' using errcode = 'invalid_parameter_value';
    end if;
    if v_text <> '' then
      v_result := v_result || jsonb_build_object(v_key, v_text);
    end if;
  end loop;
  if not v_result ? 'uz' then
    raise exception 'uz name is required' using errcode = 'invalid_parameter_value';
  end if;
  return v_result;
end;
$$;

revoke all on function private.clean_institution_name(jsonb) from public;

create function public.create_institution(p_name jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name jsonb;
  v_id uuid;
begin
  if not private.has_permission('settings.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  v_name := private.clean_institution_name(p_name);

  begin
    insert into public.institutions (name) values (v_name) returning id into v_id;
  exception when unique_violation then
    raise exception 'institution name is taken' using errcode = 'PL013';
  end;

  perform private.audit('institutions.created', 'institution', v_id::text, jsonb_build_object('name', v_name));
  return v_id;
end;
$$;

revoke all on function public.create_institution(jsonb) from public;
grant execute on function public.create_institution(jsonb) to authenticated;

create function public.update_institution(p_id uuid, p_name jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name jsonb;
  v_previous jsonb;
begin
  if not private.has_permission('settings.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  v_name := private.clean_institution_name(p_name);

  select name into v_previous from public.institutions where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_previous = v_name then
    return;
  end if;

  begin
    update public.institutions set name = v_name where id = p_id;
  exception when unique_violation then
    raise exception 'institution name is taken' using errcode = 'PL013';
  end;

  perform private.audit(
    'institutions.updated', 'institution', p_id::text, jsonb_build_object('previous', v_previous, 'name', v_name)
  );
end;
$$;

revoke all on function public.update_institution(uuid, jsonb) from public;
grant execute on function public.update_institution(uuid, jsonb) to authenticated;

create function public.set_institution_archived(p_id uuid, p_archived boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not private.has_permission('settings.manage', 'all') then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_archived is null then
    raise exception 'archived flag is required' using errcode = 'invalid_parameter_value';
  end if;

  select status into v_status from public.institutions where id = p_id for update;
  if not found then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if (p_archived and v_status = 'archived') or (not p_archived and v_status = 'active') then
    raise exception 'status does not allow this change' using errcode = 'PL002';
  end if;

  update public.institutions set status = case when p_archived then 'archived' else 'active' end where id = p_id;
  perform private.audit(case when p_archived then 'institutions.archived' else 'institutions.restored' end, 'institution', p_id::text);
end;
$$;

revoke all on function public.set_institution_archived(uuid, boolean) from public;
grant execute on function public.set_institution_archived(uuid, boolean) to authenticated;
