-- L-1: ekspert ko'rigi belgisi (ma'ruza, mashq, sinov, yozma topshiriq).
--
-- AI tuzgan qoralamalarni nashrdan oldin L moduliga biriktirilgan Expert tekshiradi (docs/L1-EXPERT-REVIEW.md). Belgi —
-- kim va qachon «ko'rib chiqdim» degani; uni faqat biriktirilgan Expert qo'yadi yoki olib tashlaydi (Admin emas: Admin
-- nashr qiladi, ekspert xulosasini o'zi bermaydi). Kontent keyin tahrirlansa, belgi avtomatik o'chadi — ko'rilmagan
-- matn «ko'rilgan» bo'lib qolmaydi. Nashr bloklanmaydi: Admin belgini ko'radi va qarorni o'zi qiladi.

alter table public.lg_lectures
  add column expert_reviewed_by uuid references public.profiles (id),
  add column expert_reviewed_at timestamptz,
  add constraint lg_lectures_expert_review check ((expert_reviewed_by is null) = (expert_reviewed_at is null));
alter table public.lg_exercises
  add column expert_reviewed_by uuid references public.profiles (id),
  add column expert_reviewed_at timestamptz,
  add constraint lg_exercises_expert_review check ((expert_reviewed_by is null) = (expert_reviewed_at is null));
alter table public.lg_tests
  add column expert_reviewed_by uuid references public.profiles (id),
  add column expert_reviewed_at timestamptz,
  add constraint lg_tests_expert_review check ((expert_reviewed_by is null) = (expert_reviewed_at is null));
alter table public.lg_essay_tasks
  add column expert_reviewed_by uuid references public.profiles (id),
  add column expert_reviewed_at timestamptz,
  add constraint lg_essay_tasks_expert_review check ((expert_reviewed_by is null) = (expert_reviewed_at is null));

-- Mashq jadvalida ustun darajasidagi huquq (izoh yopiq): yangi ustunlar alohida ochiladi.
grant select (expert_reviewed_by, expert_reviewed_at) on public.lg_exercises to authenticated;

-- Tahrir (holat o'zgarmasdan reviziya oshishi — saqlash funksiyalari) belgini o'chiradi. Holat o'zgarishi (nashr, arxiv)
-- ham reviziyani oshiradi, lekin matnni o'zgartirmaydi — belgi qoladi.
create function private.lg_clear_expert_review() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.revision is distinct from old.revision and new.status = old.status then
    new.expert_reviewed_by := null;
    new.expert_reviewed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.lg_clear_expert_review() from public;

create trigger lg_lectures_clear_expert_review before update on public.lg_lectures
  for each row execute function private.lg_clear_expert_review();
create trigger lg_exercises_clear_expert_review before update on public.lg_exercises
  for each row execute function private.lg_clear_expert_review();
create trigger lg_tests_clear_expert_review before update on public.lg_tests
  for each row execute function private.lg_clear_expert_review();
create trigger lg_essay_tasks_clear_expert_review before update on public.lg_essay_tasks
  for each row execute function private.lg_clear_expert_review();

-- L moduliga biriktirilgan Expert (lg_can_edit ning ekspert qismi; Admin roli bu shartga kirmaydi).
create function private.lg_is_expert() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('assessments.grade', 'assigned')
    and exists (
      select 1 from public.expert_assignments a
      where a.expert_id = (select auth.uid()) and a.revoked_at is null and a.module_code = 'linguistic_knowledge'
    );
$$;
revoke all on function private.lg_is_expert() from public;

-- Belgini qo'yish yoki olib tashlash. Arxivdagi kontentga qo'yilmaydi. Qaytaradi: belgi vaqti (olib tashlansa — null).
create function public.lg_set_expert_review(p_kind text, p_id uuid, p_reviewed boolean) returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_table text;
  v_status text;
  v_at timestamptz := case when p_reviewed then now() end;
begin
  if v_user is null or not private.lg_is_expert() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  v_table := case p_kind
    when 'lecture' then 'lg_lectures'
    when 'exercise' then 'lg_exercises'
    when 'test' then 'lg_tests'
    when 'essay_task' then 'lg_essay_tasks'
  end;
  if v_table is null then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  if p_reviewed is null then
    raise exception 'invalid' using errcode = '22023', hint = 'reviewed';
  end if;
  execute format('select status from public.%I where id = $1 for update', v_table) into v_status using p_id;
  if v_status is null then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_status = 'archived' then
    raise exception 'invalid state' using errcode = 'PL002', hint = 'archived';
  end if;
  -- Reviziya oshirilmaydi (bu tahrir emas): ochiq muharrir oynalari eskirmaydi.
  execute format('update public.%I set expert_reviewed_by = $2, expert_reviewed_at = $3 where id = $1', v_table)
    using p_id, case when p_reviewed then v_user end, v_at;
  perform private.audit(
    case when p_reviewed then 'linguistics.expert_reviewed' else 'linguistics.expert_review_removed' end,
    'lg_' || p_kind, p_id::text, jsonb_build_object('kind', p_kind));
  return v_at;
end;
$$;

revoke all on function public.lg_set_expert_review(text, uuid, boolean) from public, anon;
grant execute on function public.lg_set_expert_review(text, uuid, boolean) to authenticated;

comment on column public.lg_lectures.expert_reviewed_at is 'Biriktirilgan Expert ko''rib chiqqan vaqt; tahrirdan keyin o''chadi. Nashr — Admin qarori.';
