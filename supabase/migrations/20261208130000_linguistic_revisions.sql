-- L-1: kontent tahrirlari tarixi (ma'ruza, mashq, yozma topshiriq).
--
-- Avval faqat reviziya raqami va audit yozuvi bor edi — oldingi matn saqlanmasdi, ekspert «nima o'zgardi»ni ko'ra
-- olmasdi. Endi qoralama tahrirlanganda (saqlash funksiyalari) almashtirilgan versiyaning to'liq mazmuni shu jadvalga
-- yoziladi: kim yozgan, qachon, o'sha versiya ekspert ko'rigidan o'tganmi. Mashqda to'g'ri javob ham saqlanadi.
--
-- Faqat mazmun o'zgarsa yoziladi: holat o'zgarishi (nashr, arxiv) reviziyani oshiradi, lekin matn bir xil — tarixga
-- tushmaydi (u auditda). Jadval API rollariga yopiq (to'g'ri javob bor); o'qish — `lg_revision_history` orqali, faqat
-- Admin yoki L moduliga biriktirilgan Expert (`lg_can_edit`). Hech qachon nashr qilinmagan qoralama o'chirilsa, uning
-- tarixi ham o'chadi. Eski versiyani tiklash yo'q: muharrir matnni ko'chirib, odatdagi saqlash bilan qayta yozadi.

create table public.lg_revisions (
  id uuid primary key default gen_random_uuid(),
  entity_kind text not null,
  entity_id uuid not null,
  -- Almashtirilgan versiyaning reviziya raqami.
  revision integer not null,
  content jsonb not null,
  status text not null,
  edited_by uuid references public.profiles (id),
  edited_at timestamptz not null,
  -- O'sha versiyaga qo'yilgan ekspert ko'rigi belgisi (bo'lsa).
  reviewer_id uuid references public.profiles (id),
  reviewed_at timestamptz,
  replaced_by uuid references public.profiles (id),
  replaced_at timestamptz not null default now(),
  constraint lg_revisions_kind check (entity_kind in ('lecture', 'exercise', 'essay_task')),
  constraint lg_revisions_unique unique (entity_kind, entity_id, revision)
);

comment on table public.lg_revisions is 'L moduli: kontentning oldingi versiyalari (mazmun o''zgarganda). API rollariga yopiq; lg_revision_history orqali.';

alter table public.lg_revisions enable row level security;
revoke all on table public.lg_revisions from anon, authenticated;

-- Mazmun: jadval qatori, xizmat ustunlarisiz (holat, reviziya, kim/qachon, ekspert belgisi).
create function private.lg_revision_content(p_row jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_row - array[
    'id', 'status', 'revision', 'created_by', 'updated_by', 'published_by', 'first_published_at', 'published_at',
    'created_at', 'updated_at', 'expert_reviewed_by', 'expert_reviewed_at'
  ];
$$;
revoke all on function private.lg_revision_content(jsonb) from public;

create function private.lg_record_revision() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := case tg_table_name when 'lg_lectures' then 'lecture' when 'lg_exercises' then 'exercise' else 'essay_task' end;
  v_old jsonb := private.lg_revision_content(to_jsonb(old));
begin
  if v_old = private.lg_revision_content(to_jsonb(new)) then
    return null;
  end if;
  -- Mashq: saqlash funksiyasi avval mashqni, so'ng kalitni yangilaydi — bu yerda hali eski kalit.
  if v_kind = 'exercise' then
    v_old := v_old || jsonb_build_object('answer', (select k.answer from public.lg_exercise_keys k where k.exercise_id = old.id));
  end if;
  insert into public.lg_revisions (entity_kind, entity_id, revision, content, status, edited_by, edited_at, reviewer_id, reviewed_at, replaced_by)
  values (v_kind, old.id, old.revision, v_old, old.status, old.updated_by, old.updated_at, old.expert_reviewed_by, old.expert_reviewed_at, new.updated_by)
  on conflict on constraint lg_revisions_unique do nothing;
  return null;
end;
$$;
revoke all on function private.lg_record_revision() from public;

create trigger lg_lectures_record_revision after update on public.lg_lectures
  for each row execute function private.lg_record_revision();
create trigger lg_exercises_record_revision after update on public.lg_exercises
  for each row execute function private.lg_record_revision();
create trigger lg_essay_tasks_record_revision after update on public.lg_essay_tasks
  for each row execute function private.lg_record_revision();

-- Hech qachon nashr qilinmagan qoralama o'chirilsa (lg_delete_*), tarixi ham o'chadi.
create function private.lg_forget_revisions() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.lg_revisions r
   where r.entity_id = old.id
     and r.entity_kind = case tg_table_name when 'lg_lectures' then 'lecture' when 'lg_exercises' then 'exercise' else 'essay_task' end;
  return null;
end;
$$;
revoke all on function private.lg_forget_revisions() from public;

create trigger lg_lectures_forget_revisions after delete on public.lg_lectures
  for each row execute function private.lg_forget_revisions();
create trigger lg_exercises_forget_revisions after delete on public.lg_exercises
  for each row execute function private.lg_forget_revisions();
create trigger lg_essay_tasks_forget_revisions after delete on public.lg_essay_tasks
  for each row execute function private.lg_forget_revisions();

-- Tarix (eng yangisi birinchi), muallif va ekspert ismi bilan; `changed` — shu versiyadan keyingisida (eng yangisi uchun —
-- joriy kontentda) o'zgargan maydonlar. Faqat Admin yoki biriktirilgan Expert; aks holda PL001.
create function public.lg_revision_history(p_kind text, p_id uuid, p_limit integer default 20)
returns table (
  revision integer,
  content jsonb,
  changed text[],
  status text,
  edited_at timestamptz,
  edited_by_name text,
  expert_reviewed_at timestamptz,
  expert_name text,
  replaced_at timestamptz,
  replaced_by_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_current jsonb;
begin
  if (select auth.uid()) is null or not private.lg_can_edit() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_kind is null or p_kind not in ('lecture', 'exercise', 'essay_task') then
    raise exception 'invalid' using errcode = '22023', hint = 'kind';
  end if;
  v_current := case p_kind
    when 'lecture' then (select private.lg_revision_content(to_jsonb(l)) from public.lg_lectures l where l.id = p_id)
    when 'exercise' then (
      select private.lg_revision_content(to_jsonb(e)) || jsonb_build_object('answer', (select k.answer from public.lg_exercise_keys k where k.exercise_id = e.id))
        from public.lg_exercises e where e.id = p_id)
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
revoke all on function public.lg_revision_history(text, uuid, integer) from public;
grant execute on function public.lg_revision_history(text, uuid, integer) to authenticated;
