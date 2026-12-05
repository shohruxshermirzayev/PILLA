-- I moduli: reja versiyalari (docs/MODULE_SPECIFICATIONS.md, I — «Tahrir va versiyalar: talaba tahrirlaydi, saqlaydi,
-- qayta ishlaydi, topshiradi; har bir versiya saqlanadi»).
--
-- Versiya — topshirilgan holatning o'zgarmas nusxasi: har topshirishda yangi versiya yoziladi, ko'rib chiquvchining
-- qarori (tasdiqlash yoki izoh bilan qaytarish) shu versiyaga qo'shiladi. Qoralamadagi oraliq saqlashlar versiya emas
-- (ular har bir bosishda bo'ladi; tarix uchun ma'nosi yo'q). Asosiy jadval va il_* funksiyalari o'zgarmaydi: nusxa
-- `il_lessons` dagi holat o'zgarishidan trigger orqali yoziladi, shuning uchun funksiyalardan tashqarida ham yo'qolmaydi.
-- Ko'rish huquqi rejaning o'zidek: muallif — o'z rejasining versiyalari; Admin yoki I ga biriktirilgan Expert —
-- ko'ra oladigan rejalarining versiyalari. Yozish faqat trigger orqali (API rollarida yozish huquqi yo'q).

create table public.il_lesson_versions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.il_lessons (id) on delete cascade,
  version integer not null,
  content jsonb not null,
  submitted_at timestamptz not null default now(),
  decision text,
  review_comment text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  unique (lesson_id, version),
  constraint il_lesson_versions_version check (version between 1 and 1000),
  constraint il_lesson_versions_content check (jsonb_typeof(content) = 'object'),
  constraint il_lesson_versions_decision check (decision is null or decision in ('approved', 'returned')),
  constraint il_lesson_versions_reviewed check ((decision is null) = (reviewed_at is null)),
  constraint il_lesson_versions_comment check (review_comment is null or char_length(review_comment) <= 2000)
);

comment on table public.il_lesson_versions is
  'I moduli: rejaning har bir topshirilgan versiyasi (o''zgarmas nusxa) va unga berilgan qaror. Faqat trigger yozadi.';

create index il_lesson_versions_lesson_idx on public.il_lesson_versions (lesson_id, version desc);

alter table public.il_lesson_versions enable row level security;

create policy il_lesson_versions_select on public.il_lesson_versions
  for select to authenticated
  using (
    exists (
      select 1 from public.il_lessons l
      where l.id = lesson_id
        and ((l.author_id = (select auth.uid()) and (select private.is_active())) or private.il_can_review(l.author_id))
    )
  );

revoke all on public.il_lesson_versions from anon, authenticated;
grant select on public.il_lesson_versions to authenticated;

-- Holat o'zgarishi: topshirildi → yangi versiya (rejaning mazmuni); ko'rib chiqildi → oxirgi versiyaga qaror.
create function private.il_record_version() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    insert into public.il_lesson_versions (lesson_id, version, content, submitted_at)
    values (
      new.id,
      coalesce((select max(v.version) from public.il_lesson_versions v where v.lesson_id = new.id), 0) + 1,
      jsonb_build_object(
        'title', new.title, 'grade', new.grade, 'subjects', to_jsonb(new.subjects), 'topic', new.topic,
        'objective', new.objective, 'competencies', to_jsonb(new.competencies), 'stages', new.stages, 'materials', new.materials
      ),
      coalesce(new.submitted_at, now())
    );
  elsif old.status = 'submitted' and new.status in ('approved', 'returned') then
    update public.il_lesson_versions v
       set decision = new.status, review_comment = new.review_comment, reviewed_by = new.reviewed_by,
           reviewed_at = coalesce(new.reviewed_at, now())
     where v.lesson_id = new.id
       and v.version = (select max(x.version) from public.il_lesson_versions x where x.lesson_id = new.id);
  end if;
  return new;
end;
$$;

revoke all on function private.il_record_version() from public;

create trigger il_lessons_record_version
  after update of status on public.il_lessons
  for each row
  when (old.status is distinct from new.status)
  execute function private.il_record_version();

-- Mavjud (topshirilgan yoki ko'rib chiqilgan) rejalar uchun joriy holat birinchi versiya sifatida.
insert into public.il_lesson_versions (lesson_id, version, content, submitted_at, decision, review_comment, reviewed_by, reviewed_at)
select
  l.id, 1,
  jsonb_build_object(
    'title', l.title, 'grade', l.grade, 'subjects', to_jsonb(l.subjects), 'topic', l.topic,
    'objective', l.objective, 'competencies', to_jsonb(l.competencies), 'stages', l.stages, 'materials', l.materials
  ),
  coalesce(l.submitted_at, l.updated_at),
  case when l.status in ('approved', 'returned') then l.status end,
  case when l.status in ('approved', 'returned') then l.review_comment end,
  case when l.status in ('approved', 'returned') then l.reviewed_by end,
  case when l.status in ('approved', 'returned') then coalesce(l.reviewed_at, l.updated_at) end
from public.il_lessons l
where l.status <> 'draft';
