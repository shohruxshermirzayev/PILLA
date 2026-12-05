-- Orqaga qaytarish: 20261207140000_project_refund_admin.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261207140000_project_refund_admin.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261207140000'"
--
-- Ta'siri: Admin sinov buyurtmasini qaytara olmaydi. Qaytarilgan buyurtmalar, hodisalar va audit yozuvlari qoladi.
-- L-2 ni (20261205130000_project_learning) qaytarishdan OLDIN bajariladi.
drop function if exists public.pj_refund_test_order(uuid);

-- pj_evaluate: himoya sanasi tekshiruvi asl (UTC current_date) holatiga.
create or replace function public.pj_evaluate(p_version uuid, p_outcome text, p_comment text, p_defended_on date default null) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.pj_versions;
  v_comment text := btrim(coalesce(p_comment, ''));
  v_id uuid;
begin
  select * into v_version from public.pj_versions v where v.id = p_version;
  if not found or not (private.pj_can_moderate() or private.pj_is_reviewer(v_version.project_id))
     or not exists (select 1 from public.pj_projects p where p.id = v_version.project_id and p.deleted_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if private.pj_is_involved(v_version.project_id, v_version.id) then
    raise exception 'own project' using errcode = 'PL003';
  end if;
  if v_version.decision in ('withdrawn', 'rejected') then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  if p_outcome is null or p_outcome not in ('passed', 'revise') then raise exception 'invalid' using errcode = '22023', hint = 'outcome'; end if;
  if char_length(v_comment) not between 1 and 4000 then raise exception 'invalid' using errcode = '22023', hint = 'comment'; end if;
  if p_defended_on is not null and (p_defended_on > current_date or p_defended_on < v_version.submitted_at::date) then
    raise exception 'invalid' using errcode = '22023', hint = 'defendedOn';
  end if;
  begin
    insert into public.pj_evaluations (project_id, version_id, reviewer_id, outcome, comment, defended_on)
    values (v_version.project_id, p_version, (select auth.uid()), p_outcome, v_comment, p_defended_on)
    returning id into v_id;
  exception
    when unique_violation then raise exception 'evaluated' using errcode = 'PL002', hint = 'evaluated';
  end;
  perform private.pj_log(v_version.project_id, 'evaluated', jsonb_build_object('version', v_version.version_no, 'outcome', p_outcome));
  perform private.audit('projects.evaluated', 'project', v_version.project_id::text,
    jsonb_build_object('version', v_version.version_no, 'outcome', p_outcome));
  return v_id;
end;
$$;

