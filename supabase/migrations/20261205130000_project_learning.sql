-- Loyiha asosida mustaqil ta'lim moduli (docs/MODULE_SPECIFICATIONS.md, «L — Loyiha asosida mustaqil ta'lim»; 3-faza).
-- Birinchi versiya (PJ-1):
--   * loyiha turlari: metodik qo'llanma, elektron modul, dars ssenariysi, interaktiv material, o'qitish resursi,
--     tadqiqot loyihasi, tanlov ishi;
--   * loyiha yaratish, hammualliflar (taklif + rozilik), fayllar (yopiq bucket), versiyalar, muallif va hissa tarixi;
--   * litsenziya roziligi (BR-24, BR-25): mualliflik huquqi talabada; har bir muallif topshirishdan oldin rozilik beradi.
--     Shartlar matni yuridik tekshiruvdan o'tmagan qoralama (`terms_version` = 'draft-1'), interfeysda shunday belgilanadi;
--   * Admin moderatsiyasi — har bir topshirilgan versiya (BR-23): tasdiqlash, o'zgartirishga qaytarish yoki rad etish;
--   * baholash va himoya: biriktirilgan Expert (D-64) yoki Admin — xulosa (o'tdi / qayta ishlash), yozma izoh, himoya sanasi.
--     Ball va rubrika mezonlari mijoz yoki vakolatli mutaxassis tasdiqlamaguncha yo'q (D-63, I moduli bilan bir xil);
--   * katalog: tasdiqlangan versiyalar faol foydalanuvchilarga ko'rinadi (ko'rish bepul, BR-20). Yuklab olish katalogdan
--     10 000 so'm (BR-21; narx sozlamada, buyurtmaga yozib qo'yiladi). Mualliflar, Admin va biriktirilgan Expert fayllarni
--     bepul yuklab oladi;
--   * to'lov (18-bo'lim, docs/PAYMENT_ARCHITECTURE.md): buyurtma → tranzaksiya hodisalari (faqat qo'shiladi) → yuklab olish
--     huquqi. To'lovni faqat server tasdiqlaydi (service_role funksiyalari; brauzer va foydalanuvchi tokeni bilan emas, BR-27).
--     Click/Payme kalitlari hali yo'q (B-09): ular uchun buyurtma ochilmaydi (BR-26: soxta muvaffaqiyatli to'lov yo'q).
--     Sinov provayderi (`test`) faqat bazada sinov rejimi yoqilganda ishlaydi (standart — o'chiq), har bir buyurtma va huquq
--     `is_test` bilan belgilanadi, sinov huquqi sinov rejimi o'chirilgach kuchini yo'qotadi, statistikada alohida;
--   * tanlovlar: Admin yaratadi va natijani e'lon qiladi; loyiha egasi nashr qilingan loyihasini qatnashtiradi.
-- Kontent o'ylab topilmaydi (B-11): migratsiyada seed yo'q (tanlovlar ham Admin yaratguncha yo'q).
--
-- Kodlar: baza `project_learning`, interfeys `projects`, jadval prefiksi `pj_`. Yozish faqat funksiyalar orqali (D-46),
-- har biri auditda va loyiha tarixida (`pj_events`). Xatolar: PL001 topilmadi yoki ruxsat yo'q, PL002 holat mos emas
-- (hint — sabab), PL003 o'z loyihasi ustidan amal, 22023 noto'g'ri maydon (hint — maydon nomi).
--
-- Loyiha holati (ishchi nusxa): draft → submitted → (changes_requested → submitted)* → approved; approved tahrirlansa
-- yana draft (nashr qilingan versiya katalogda qoladi); rad etilgan (rejected) — yakuniy. Katalogdagi ko'rinish ishchi
-- nusxaga emas, oxirgi tasdiqlangan versiyaga (`published_version`) va `listed` belgisiga bog'liq.

-- ---------------------------------------------------------------------------------------------
-- 1. Ma'lumotnomalar va ruxsat yordamchilari (jadvalga bog'liq bo'lmaganlari).
-- ---------------------------------------------------------------------------------------------
create function private.pj_kinds() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'methodical_guide', 'e_module', 'lesson_scenario', 'interactive_material', 'teaching_resource', 'research_project', 'competition_work'
  ]::text[];
$$;

-- Matn: bo'sh joylardan tozalangan uzunligi chegarada.
create function private.pj_text_ok(p_value text, p_min integer, p_max integer) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_value is not null and char_length(btrim(p_value)) between p_min and p_max;
$$;

-- Ruxsat etilgan fayl turlari: kengaytma → MIME. Boshqasi — null.
create function private.pj_mime_for_ext(p_ext text) returns text
language sql
immutable
set search_path = ''
as $$
  select case p_ext
    when 'pdf' then 'application/pdf'
    when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    when 'pptx' then 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    when 'png' then 'image/png'
    when 'jpg' then 'image/jpeg'
  end;
$$;

-- Moderatsiya, tanlovlar, sozlama: faqat Admin (`projects.moderate`, ROLE_PERMISSION_MATRIX).
create function private.pj_can_moderate() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_permission('projects.moderate', 'all');
$$;

-- Loyiha yuklash: faol Student, Expert yoki Admin (Technical Administrator — yo'q). TOTP yoqilgan bo'lsa — aal2 (D-67).
create function private.pj_can_author() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active() and private.mfa_satisfied() and exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.revoked_at is null and r.scope_type is null
      and r.role_code in ('student', 'expert', 'admin')
  );
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Sozlama (bitta qator). Qiymatlar vaqtincha: egasi tasdiqlamaguncha yakuniy emas.
-- ---------------------------------------------------------------------------------------------
create table private.pj_settings (
  id boolean primary key default true,
  uploads_enabled boolean not null default true,
  max_file_bytes bigint not null default 20971520,
  max_files_per_project integer not null default 20,
  -- Litsenziya shartlari versiyasi: o'zgarsa, mualliflar keyingi topshirishdan oldin qayta rozilik beradi.
  terms_version text not null default 'draft-1',
  -- Katalogdan bitta loyihani yuklab olish narxi, so'm (BR-21). Buyurtma ochilganda unga yozib qo'yiladi.
  download_price_uzs integer not null default 10000,
  -- Sinov to'lovi rejimi: faqat lokal va sinov muhitida, service_role orqali yoqiladi. Ishchi muhitda doim o'chiq.
  payments_test_mode boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint pj_settings_singleton check (id),
  constraint pj_settings_price check (download_price_uzs between 1000 and 10000000),
  constraint pj_settings_positive check (max_file_bytes > 0 and max_files_per_project between 1 and 100),
  constraint pj_settings_terms check (terms_version ~ '^[a-z0-9][a-z0-9.-]{0,31}$')
);

insert into private.pj_settings default values;
alter table private.pj_settings enable row level security;

-- Server tekshirgan yuklashlar: fayl Storage'ga FAQAT server (service_role) orqali yoziladi — imzo, o'lcham va SHA-256
-- serverda hisoblanadi va shu yerga `pj_register_upload` bilan yoziladi. `pj_add_file` xesh, tur va o'lchamni mijozdan
-- emas, shu jadvaldan oladi (foydalanuvchi Storage'ga to'g'ridan-to'g'ri yozib, tekshiruvni chetlab o'ta olmaydi).
create table private.pj_uploads (
  object_path text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  created_at timestamptz not null default now()
);
alter table private.pj_uploads enable row level security;

-- ---------------------------------------------------------------------------------------------
-- 3. Jadvallar.
-- ---------------------------------------------------------------------------------------------
create table public.pj_projects (
  id uuid primary key default private.uuidv7(),
  owner_id uuid not null references public.profiles (id),
  kind text not null,
  title text not null,
  summary text not null default '',
  body text not null default '',
  -- Katalogdan (to'lovdan keyin) yuklab olishga muallif ruxsati (BR-21: «ruxsat etilgan loyiha»).
  allow_download boolean not null default false,
  status text not null default 'draft',
  revision integer not null default 0,
  published_version integer,
  listed boolean not null default false,
  first_submitted_at timestamptz,
  submitted_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint pj_projects_kind_known check (kind = any (private.pj_kinds())),
  constraint pj_projects_title_length check (char_length(btrim(title)) between 3 and 200),
  constraint pj_projects_summary_length check (char_length(summary) <= 1000),
  constraint pj_projects_body_length check (char_length(body) <= 20000),
  constraint pj_projects_status_known check (status in ('draft', 'submitted', 'changes_requested', 'approved', 'rejected')),
  constraint pj_projects_revision_positive check (revision >= 0),
  constraint pj_projects_published_version check (published_version is null or published_version >= 1),
  constraint pj_projects_listed_needs_version check (not listed or published_version is not null),
  constraint pj_projects_deleted_never_submitted check (deleted_at is null or first_submitted_at is null)
);

comment on table public.pj_projects is 'Loyiha ishchi nusxasi. Katalogda oxirgi tasdiqlangan versiya (published_version) ko''rinadi.';

create index pj_projects_owner_idx on public.pj_projects (owner_id, created_at desc);
create index pj_projects_listed_idx on public.pj_projects (published_at desc) where listed and deleted_at is null;
create index pj_projects_status_idx on public.pj_projects (status) where deleted_at is null;

create table public.pj_members (
  project_id uuid not null references public.pj_projects (id),
  user_id uuid not null references public.profiles (id),
  role text not null default 'coauthor',
  status text not null,
  contribution text not null default '',
  invited_by uuid references public.profiles (id),
  invited_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (project_id, user_id),
  constraint pj_members_role_known check (role in ('owner', 'coauthor')),
  constraint pj_members_status_known check (status in ('invited', 'active', 'declined', 'left', 'removed')),
  constraint pj_members_owner_active check (role <> 'owner' or status = 'active'),
  constraint pj_members_contribution_length check (char_length(contribution) <= 500)
);

create unique index pj_members_one_owner on public.pj_members (project_id) where role = 'owner';
create index pj_members_user_idx on public.pj_members (user_id, status);

create table public.pj_license_consents (
  id uuid primary key default private.uuidv7(),
  project_id uuid not null references public.pj_projects (id),
  user_id uuid not null references public.profiles (id),
  terms_version text not null,
  consented_at timestamptz not null default now(),
  constraint pj_license_consents_once unique (project_id, user_id, terms_version)
);

comment on table public.pj_license_consents is 'Muallifning litsenziya roziligi (BR-24): faqat qo''shiladi.';

create table public.pj_files (
  id uuid primary key,
  project_id uuid not null references public.pj_projects (id),
  uploaded_by uuid not null references public.profiles (id),
  object_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  sha256 text not null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id),
  -- Yo'l: <loyiha id>/<fayl id>.<kengaytma>.
  constraint pj_files_path_format check (
    object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|png|jpg)$'
  ),
  constraint pj_files_path_project check (split_part(object_path, '/', 1) = project_id::text),
  constraint pj_files_path_id check (split_part(split_part(object_path, '/', 2), '.', 1) = id::text),
  constraint pj_files_mime_matches check (mime_type = private.pj_mime_for_ext(split_part(object_path, '.', 2))),
  constraint pj_files_name_valid check (char_length(btrim(file_name)) between 1 and 200 and file_name !~ '[/\\[:cntrl:]]'),
  -- Nom kengaytmasi turga mos (yuklab olishda nom brauzerga shu ko'rinishda boradi).
  constraint pj_files_name_type check (
    coalesce(private.pj_mime_for_ext(replace(lower(substring(file_name from '\.([A-Za-z0-9]+)$')), 'jpeg', 'jpg')) = mime_type, false)
  ),
  constraint pj_files_size_positive check (size_bytes > 0),
  constraint pj_files_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  constraint pj_files_removed_consistent check ((removed_at is null) = (removed_by is null))
);

create unique index pj_files_path_key on public.pj_files (object_path);
-- Bir fayl ishchi nusxada ikki marta bo'lmaydi.
create unique index pj_files_active_sha on public.pj_files (project_id, sha256) where removed_at is null;
create index pj_files_project_idx on public.pj_files (project_id, created_at);

create table public.pj_versions (
  id uuid primary key default private.uuidv7(),
  project_id uuid not null references public.pj_projects (id),
  version_no integer not null,
  kind text not null,
  title text not null,
  summary text not null,
  body text not null,
  allow_download boolean not null,
  change_note text not null default '',
  submitted_by uuid not null references public.profiles (id),
  submitted_at timestamptz not null default now(),
  decision text not null default 'pending',
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  constraint pj_versions_number unique (project_id, version_no),
  constraint pj_versions_number_positive check (version_no >= 1),
  constraint pj_versions_change_note_length check (char_length(change_note) <= 1000),
  constraint pj_versions_decision_known check (decision in ('pending', 'approved', 'changes_requested', 'rejected', 'withdrawn')),
  constraint pj_versions_decision_consistent check (
    (decision = 'pending' and decided_by is null and decided_at is null and decision_note is null)
    or (decision <> 'pending' and decided_by is not null and decided_at is not null)
  ),
  constraint pj_versions_note_required check (
    decision not in ('changes_requested', 'rejected') or (decision_note is not null and char_length(btrim(decision_note)) between 1 and 2000)
  ),
  constraint pj_versions_note_length check (char_length(decision_note) <= 2000)
);

comment on table public.pj_versions is 'Topshirilgan versiya: o''zgarmas nusxa (matn, fayllar, mualliflar); faqat moderatsiya qarori yoziladi.';

create index pj_versions_pending_idx on public.pj_versions (submitted_at) where decision = 'pending';

create table public.pj_version_files (
  version_id uuid not null references public.pj_versions (id),
  file_id uuid not null references public.pj_files (id),
  primary key (version_id, file_id)
);

create index pj_version_files_file_idx on public.pj_version_files (file_id);

create table public.pj_version_authors (
  version_id uuid not null references public.pj_versions (id),
  user_id uuid not null references public.profiles (id),
  role text not null,
  contribution text not null default '',
  primary key (version_id, user_id),
  constraint pj_version_authors_role_known check (role in ('owner', 'coauthor'))
);

create table public.pj_evaluations (
  id uuid primary key default private.uuidv7(),
  project_id uuid not null references public.pj_projects (id),
  version_id uuid not null references public.pj_versions (id),
  reviewer_id uuid not null references public.profiles (id),
  outcome text not null,
  comment text not null,
  defended_on date,
  created_at timestamptz not null default now(),
  constraint pj_evaluations_once unique (version_id, reviewer_id),
  constraint pj_evaluations_outcome_known check (outcome in ('passed', 'revise')),
  constraint pj_evaluations_comment_length check (char_length(btrim(comment)) between 1 and 4000)
);

comment on table public.pj_evaluations is 'Baholash va himoya xulosasi (Expert yoki Admin). Ball yo''q — rubrika tasdiqlanmagan (D-63).';

create table public.pj_events (
  id uuid primary key default private.uuidv7(),
  project_id uuid not null references public.pj_projects (id),
  actor_id uuid references public.profiles (id),
  event text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint pj_events_event_format check (event ~ '^[a-z_]{3,40}$')
);

comment on table public.pj_events is 'Loyiha tarixi: kim, qachon, nima qildi (muallif va hissa tarixi). Faqat qo''shiladi.';

create index pj_events_project_idx on public.pj_events (project_id, created_at desc);

create table public.pj_downloads (
  id uuid primary key default private.uuidv7(),
  project_id uuid not null references public.pj_projects (id),
  file_id uuid not null references public.pj_files (id),
  user_id uuid not null references public.profiles (id),
  -- Qaysi huquq bilan: muallif, Admin, biriktirilgan Expert yoki sotib olingan huquq (entitlement_id bilan).
  access text not null,
  entitlement_id uuid,
  created_at timestamptz not null default now(),
  constraint pj_downloads_access_known check (access in ('author', 'moderator', 'reviewer', 'purchase')),
  constraint pj_downloads_purchase_has_entitlement check ((access = 'purchase') = (entitlement_id is not null))
);

comment on table public.pj_downloads is 'Har bir yuklab olish (PAYMENT_ARCHITECTURE: downloads). Faqat qo''shiladi.';

create index pj_downloads_project_idx on public.pj_downloads (project_id, created_at desc);

create table public.pj_competitions (
  id uuid primary key default private.uuidv7(),
  title text not null,
  description text not null default '',
  -- Qatnashishi mumkin bo'lgan loyiha turlari; bo'sh — hammasi.
  kinds text[] not null default '{}',
  starts_on date,
  ends_on date,
  status text not null default 'draft',
  revision integer not null default 0,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint pj_competitions_title_length check (char_length(btrim(title)) between 3 and 200),
  constraint pj_competitions_description_length check (char_length(description) <= 4000),
  constraint pj_competitions_kinds_known check (kinds <@ private.pj_kinds()),
  constraint pj_competitions_dates check (starts_on is null or ends_on is null or ends_on >= starts_on),
  constraint pj_competitions_status_known check (status in ('draft', 'open', 'closed', 'finished')),
  constraint pj_competitions_finished check ((status = 'finished') = (finished_at is not null))
);

create table public.pj_competition_entries (
  id uuid primary key default private.uuidv7(),
  competition_id uuid not null references public.pj_competitions (id),
  project_id uuid not null references public.pj_projects (id),
  version_no integer not null,
  entered_by uuid not null references public.profiles (id),
  entered_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  place smallint,
  award text,
  constraint pj_competition_entries_once unique (competition_id, project_id),
  constraint pj_competition_entries_place check (place between 1 and 3),
  constraint pj_competition_entries_award_length check (char_length(btrim(award)) between 1 and 200),
  constraint pj_competition_entries_result_active check (withdrawn_at is null or (place is null and award is null))
);

create index pj_competition_entries_project_idx on public.pj_competition_entries (project_id);

-- ---------------------------------------------------------------------------------------------
-- 4. Ruxsat yordamchilari (jadvallarga tayanadi).
-- ---------------------------------------------------------------------------------------------
-- Faol muallif (egasi yoki hammuallif). Yuklash huquqi bilan bir xil shart: faol hisob, Student/Expert/Admin roli va
-- TOTP yoqilgan bo'lsa aal2 (D-67) — rol olib qo'yilgan yoki seans kod bilan tasdiqlanmagan a'zo hech narsa qila olmaydi.
create function private.pj_is_member(p_project uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.pj_can_author() and exists (
    select 1 from public.pj_members m
    join public.pj_projects p on p.id = m.project_id and p.deleted_at is null
    where m.project_id = p_project and m.user_id = (select auth.uid()) and m.status = 'active'
  );
$$;

-- Ko'rib chiquvchi Expert: loyiha egasiga shu modul bo'yicha biriktirilgan (D-64); faqat kamida bir marta topshirilgan loyiha.
create function private.pj_is_reviewer(p_project uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pj_projects p
    where p.id = p_project and p.deleted_at is null and p.first_submitted_at is not null
      and private.is_assigned_expert(p.owner_id, 'project_learning')
  );
$$;

-- Loyihani (ishchi nusxa, versiyalar, tarix) ko'rish: faol muallif, taklif qilingan; Admin yoki biriktirilgan Expert —
-- faqat kamida bir marta topshirilgan loyihani (hech qachon topshirilmagan qoralama — muallifning shaxsiy ishi).
create function private.pj_can_see(p_project uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pj_projects p where p.id = p_project and p.deleted_at is null)
    and (
      private.pj_is_member(p_project)
      or (private.pj_can_author() and exists (
        select 1 from public.pj_members m where m.project_id = p_project and m.user_id = (select auth.uid()) and m.status = 'invited'
      ))
      or (private.pj_can_moderate() and exists (
        select 1 from public.pj_projects p where p.id = p_project and p.first_submitted_at is not null
      ))
      or private.pj_is_reviewer(p_project)
    );
$$;

create function private.pj_can_see_version(p_version uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.pj_can_see(v.project_id) from public.pj_versions v where v.id = p_version), false);
$$;

-- Loyihaga aloqador (moderatsiya va baholashda o'z-o'zini tekshirish uchun): egasi, har qanday holatdagi a'zo
-- (taklif qilingan, chiqib ketgan, chiqarilgan ham) yoki shu versiyaning muallifi. Faol a'zolik yetarli emas:
-- muallif loyihadan chiqib, o'z versiyasini tasdiqlay olmasligi kerak.
create function private.pj_is_involved(p_project uuid, p_version uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pj_projects p where p.id = p_project and p.owner_id = (select auth.uid()))
    or exists (select 1 from public.pj_members m where m.project_id = p_project and m.user_id = (select auth.uid()))
    or exists (select 1 from public.pj_version_authors a where a.version_id = p_version and a.user_id = (select auth.uid()))
    or exists (
      select 1 from public.pj_version_authors a join public.pj_versions v on v.id = a.version_id
      where v.project_id = p_project and a.user_id = (select auth.uid())
    );
$$;

-- Ishchi nusxani tahrirlash mumkin bo'lgan holatlar.
create function private.pj_editable(p_status text) returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('draft', 'changes_requested', 'approved');
$$;

-- Loyiha tarixiga yozuv (faqat SECURITY DEFINER funksiyalar ichidan).
create function private.pj_log(p_project uuid, p_event text, p_details jsonb default '{}'::jsonb) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.pj_events (project_id, actor_id, event, details) values (p_project, (select auth.uid()), p_event, coalesce(p_details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. RLS va huquqlar: API rollariga faqat o'qish (yozish — funksiyalar orqali).
-- ---------------------------------------------------------------------------------------------
alter table public.pj_projects enable row level security;
alter table public.pj_members enable row level security;
alter table public.pj_license_consents enable row level security;
alter table public.pj_files enable row level security;
alter table public.pj_versions enable row level security;
alter table public.pj_version_files enable row level security;
alter table public.pj_version_authors enable row level security;
alter table public.pj_evaluations enable row level security;
alter table public.pj_events enable row level security;
alter table public.pj_downloads enable row level security;
alter table public.pj_competitions enable row level security;
alter table public.pj_competition_entries enable row level security;

create policy pj_projects_select on public.pj_projects for select to authenticated
  using (deleted_at is null and private.pj_can_see(id));
-- O'z taklifini (rad etilgan bo'lsa ham) ko'radi; boshqa a'zolar — loyihani ko'ra oladiganlarga.
create policy pj_members_select on public.pj_members for select to authenticated
  using ((user_id = (select auth.uid()) and (select private.is_active())) or private.pj_can_see(project_id));
create policy pj_license_consents_select on public.pj_license_consents for select to authenticated
  using (private.pj_can_see(project_id));
create policy pj_files_select on public.pj_files for select to authenticated
  using (private.pj_can_see(project_id));
create policy pj_versions_select on public.pj_versions for select to authenticated
  using (private.pj_can_see(project_id));
create policy pj_version_files_select on public.pj_version_files for select to authenticated
  using (private.pj_can_see_version(version_id));
create policy pj_version_authors_select on public.pj_version_authors for select to authenticated
  using (private.pj_can_see_version(version_id));
create policy pj_evaluations_select on public.pj_evaluations for select to authenticated
  using (private.pj_can_see(project_id));
create policy pj_events_select on public.pj_events for select to authenticated
  using (private.pj_can_see(project_id));
create policy pj_downloads_select on public.pj_downloads for select to authenticated
  using ((select private.pj_can_moderate()));
create policy pj_competitions_select on public.pj_competitions for select to authenticated
  using ((status <> 'draft' and (select private.is_active())) or (select private.pj_can_moderate()));
create policy pj_competition_entries_select on public.pj_competition_entries for select to authenticated
  using ((select private.pj_can_moderate()) or private.pj_is_member(project_id));

grant select on public.pj_projects, public.pj_members, public.pj_license_consents, public.pj_files, public.pj_versions,
  public.pj_version_files, public.pj_version_authors, public.pj_evaluations, public.pj_events, public.pj_downloads,
  public.pj_competitions, public.pj_competition_entries to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Yaxlitlik: tarix, rozilik, yuklab olish va versiya bog'lanishlari o'zgarmaydi; versiyada faqat qaror yoziladi.
-- ---------------------------------------------------------------------------------------------
create function private.pj_versions_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.project_id, new.version_no, new.kind, new.title, new.summary, new.body, new.allow_download, new.change_note, new.submitted_by, new.submitted_at)
     is distinct from (old.id, old.project_id, old.version_no, old.kind, old.title, old.summary, old.body, old.allow_download, old.change_note, old.submitted_by, old.submitted_at) then
    raise exception 'pj_versions: a submitted version is immutable' using errcode = 'restrict_violation';
  end if;
  if old.decision <> 'pending' then
    raise exception 'pj_versions: a decision cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

create function private.pj_files_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.project_id, new.uploaded_by, new.object_path, new.file_name, new.mime_type, new.size_bytes, new.sha256, new.created_at)
     is distinct from (old.id, old.project_id, old.uploaded_by, old.object_path, old.file_name, old.mime_type, old.size_bytes, old.sha256, old.created_at) then
    raise exception 'pj_files: file description is immutable' using errcode = 'restrict_violation';
  end if;
  if old.removed_at is not null then
    raise exception 'pj_files: a removed file cannot be restored' using errcode = 'restrict_violation';
  end if;
  return new;
end;
$$;

revoke all on function private.pj_versions_guard() from public;
revoke all on function private.pj_files_guard() from public;

create trigger pj_versions_guard before update on public.pj_versions for each row execute function private.pj_versions_guard();
create trigger pj_files_guard before update on public.pj_files for each row execute function private.pj_files_guard();
create trigger pj_projects_updated_at before update on public.pj_projects for each row execute function private.set_updated_at();
create trigger pj_competitions_updated_at before update on public.pj_competitions for each row execute function private.set_updated_at();

create trigger pj_events_forbid_update before update on public.pj_events for each row execute function private.forbid_mutation();
create trigger pj_events_forbid_delete before delete on public.pj_events for each row execute function private.forbid_mutation();
create trigger pj_license_consents_forbid_update before update on public.pj_license_consents for each row execute function private.forbid_mutation();
create trigger pj_license_consents_forbid_delete before delete on public.pj_license_consents for each row execute function private.forbid_mutation();
create trigger pj_downloads_forbid_update before update on public.pj_downloads for each row execute function private.forbid_mutation();
create trigger pj_downloads_forbid_delete before delete on public.pj_downloads for each row execute function private.forbid_mutation();
create trigger pj_version_files_forbid_update before update on public.pj_version_files for each row execute function private.forbid_mutation();
create trigger pj_version_files_forbid_delete before delete on public.pj_version_files for each row execute function private.forbid_mutation();
create trigger pj_version_authors_forbid_update before update on public.pj_version_authors for each row execute function private.forbid_mutation();
create trigger pj_version_authors_forbid_delete before delete on public.pj_version_authors for each row execute function private.forbid_mutation();
create trigger pj_versions_forbid_delete before delete on public.pj_versions for each row execute function private.forbid_mutation();
create trigger pj_evaluations_forbid_update before update on public.pj_evaluations for each row execute function private.forbid_mutation();
create trigger pj_evaluations_forbid_delete before delete on public.pj_evaluations for each row execute function private.forbid_mutation();
create trigger pj_files_forbid_delete before delete on public.pj_files for each row execute function private.forbid_mutation();
create trigger pj_projects_forbid_delete before delete on public.pj_projects for each row execute function private.forbid_mutation();
create trigger pj_members_forbid_delete before delete on public.pj_members for each row execute function private.forbid_mutation();

-- ---------------------------------------------------------------------------------------------
-- 6a. To'lov jadvallari (BR-21, BR-26, BR-27; docs/PAYMENT_ARCHITECTURE.md). Funksiyalar — 18-bo'lim.
--     Karta ma'lumoti saqlanmaydi. Holat faqat funksiyalar orqali o'zgaradi; hodisalar faqat qo'shiladi.
-- ---------------------------------------------------------------------------------------------
create table public.pj_orders (
  id uuid primary key default private.uuidv7(),
  user_id uuid not null references public.profiles (id),
  project_id uuid not null references public.pj_projects (id),
  amount_uzs integer not null,
  currency text not null default 'UZS',
  provider text not null,
  is_test boolean not null,
  status text not null default 'pending',
  idempotency_key text not null,
  provider_invoice_id text,
  provider_txn_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  closed_at timestamptz,
  constraint pj_orders_provider_known check (provider in ('test', 'click', 'payme')),
  constraint pj_orders_test_flag check (is_test = (provider = 'test')),
  constraint pj_orders_status_known check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  constraint pj_orders_amount_positive check (amount_uzs > 0),
  constraint pj_orders_currency check (currency = 'UZS'),
  constraint pj_orders_idempotency_format check (idempotency_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  constraint pj_orders_paid_consistent check ((status in ('paid', 'refunded')) = (paid_at is not null and provider_txn_id is not null)),
  constraint pj_orders_closed_consistent check ((status = 'pending') = (closed_at is null)),
  constraint pj_orders_idempotency unique (user_id, idempotency_key)
);

comment on table public.pj_orders is 'Yuklab olish buyurtmasi. Holatni faqat server (service_role) to''lov tasdig''i bilan paid qiladi.';

-- Bir foydalanuvchida bir loyiha uchun bittadan ochiq buyurtma; bitta provayder tranzaksiyasi bitta buyurtmaga.
create unique index pj_orders_one_pending on public.pj_orders (user_id, project_id) where status = 'pending';
create unique index pj_orders_txn_once on public.pj_orders (provider, provider_txn_id) where provider_txn_id is not null;
create index pj_orders_user_idx on public.pj_orders (user_id, created_at desc);
create index pj_orders_status_idx on public.pj_orders (status, created_at desc);

create table public.pj_payment_events (
  id uuid primary key default private.uuidv7(),
  order_id uuid not null references public.pj_orders (id),
  provider text not null,
  event text not null,
  provider_txn_id text,
  amount_uzs integer not null,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint pj_payment_events_event_known check (event in ('pending', 'paid', 'failed', 'cancelled', 'refunded', 'rejected')),
  constraint pj_payment_events_txn_format check (provider_txn_id is null or provider_txn_id ~ '^[A-Za-z0-9_.:-]{1,100}$')
);

comment on table public.pj_payment_events is 'To''lov tranzaksiyalari tarixi (payment_transactions). Faqat qo''shiladi; rad etilgan urinishlar ham yoziladi.';

create index pj_payment_events_order_idx on public.pj_payment_events (order_id, created_at);

create table public.pj_entitlements (
  id uuid primary key default private.uuidv7(),
  user_id uuid not null references public.profiles (id),
  project_id uuid not null references public.pj_projects (id),
  order_id uuid not null references public.pj_orders (id),
  is_test boolean not null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint pj_entitlements_order_once unique (order_id)
);

comment on table public.pj_entitlements is 'Yuklab olish huquqi: faqat tasdiqlangan (paid) buyurtmadan. Bitta to''lov — bitta huquq.';

create unique index pj_entitlements_active on public.pj_entitlements (user_id, project_id) where revoked_at is null;

alter table public.pj_orders enable row level security;
alter table public.pj_payment_events enable row level security;
alter table public.pj_entitlements enable row level security;

-- O'z buyurtmalari va huquqlari; hammasi — to'lov hisobotlarini ko'radigan Admin (`payments.read`).
create policy pj_orders_select on public.pj_orders for select to authenticated
  using ((user_id = (select auth.uid()) and (select private.is_active())) or (select private.has_permission('payments.read', 'all')));
create policy pj_payment_events_select on public.pj_payment_events for select to authenticated
  using ((select private.has_permission('payments.read', 'all')));
create policy pj_entitlements_select on public.pj_entitlements for select to authenticated
  using ((user_id = (select auth.uid()) and (select private.is_active())) or (select private.has_permission('payments.read', 'all')));

grant select on public.pj_orders, public.pj_payment_events, public.pj_entitlements to authenticated;

create trigger pj_orders_updated_at before update on public.pj_orders for each row execute function private.set_updated_at();
create trigger pj_orders_forbid_delete before delete on public.pj_orders for each row execute function private.forbid_mutation();
create trigger pj_payment_events_forbid_update before update on public.pj_payment_events for each row execute function private.forbid_mutation();
create trigger pj_payment_events_forbid_delete before delete on public.pj_payment_events for each row execute function private.forbid_mutation();
create trigger pj_entitlements_forbid_delete before delete on public.pj_entitlements for each row execute function private.forbid_mutation();

-- Buyurtmaning o'zgarmas qismi: summa, provayder, egasi, loyiha. Yakunlangan buyurtma qayta ochilmaydi.
create function private.pj_orders_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id or new.project_id <> old.project_id or new.amount_uzs <> old.amount_uzs
     or new.currency <> old.currency or new.provider <> old.provider or new.is_test <> old.is_test
     or new.idempotency_key <> old.idempotency_key or new.created_at <> old.created_at then
    raise exception 'immutable' using errcode = 'PL002', hint = 'immutable';
  end if;
  if old.provider_txn_id is not null and new.provider_txn_id is distinct from old.provider_txn_id then
    raise exception 'immutable' using errcode = 'PL002', hint = 'immutable';
  end if;
  if not (
    new.status = old.status
    or (old.status = 'pending' and new.status in ('paid', 'failed', 'cancelled'))
    or (old.status = 'paid' and new.status = 'refunded')
  ) then
    raise exception 'transition' using errcode = 'PL002', hint = 'transition';
  end if;
  return new;
end;
$$;

create function private.pj_entitlements_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id <> old.user_id or new.project_id <> old.project_id or new.order_id <> old.order_id
     or new.is_test <> old.is_test or new.granted_at <> old.granted_at
     or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at) then
    raise exception 'immutable' using errcode = 'PL002', hint = 'immutable';
  end if;
  return new;
end;
$$;

create trigger pj_orders_guard before update on public.pj_orders for each row execute function private.pj_orders_guard();
create trigger pj_entitlements_guard before update on public.pj_entitlements for each row execute function private.pj_entitlements_guard();

-- Katalogdan yuklab olinadigan fayl: nashr qilingan versiyada, loyiha katalogda, muallif yuklab olishga ruxsat bergan.
create function private.pj_downloadable_file(p_file uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pj_files f
    join public.pj_projects p on p.id = f.project_id and p.deleted_at is null and p.listed
    join public.pj_versions v on v.project_id = p.id and v.version_no = p.published_version and v.allow_download
    join public.pj_version_files vf on vf.version_id = v.id and vf.file_id = f.id
    where f.id = p_file
  );
$$;

-- So'rov egasining amaldagi yuklab olish huquqi (id) yoki null. Sinov huquqi faqat sinov rejimi yoqilganda amal qiladi.
create function private.pj_entitlement(p_project uuid) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id from public.pj_entitlements e
  where private.is_active() and private.mfa_satisfied()
    and e.user_id = (select auth.uid()) and e.project_id = p_project and e.revoked_at is null
    and (not e.is_test or (select s.payments_test_mode from private.pj_settings s))
  limit 1;
$$;

-- ---------------------------------------------------------------------------------------------
-- 7. Storage: yopiq bucket `project-files`, yo'l <loyiha id>/<fayl id>.<kengaytma>. Yangilash yo'q (xesh buziladi).
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-files', 'project-files', false, 20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg'
  ]
)
on conflict (id) do update set public = false;

create function private.pj_project_of_object(p_name text) returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|pptx|xlsx|png|jpg)$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

-- Yuklash mumkinmi (server faylni qabul qilishdan OLDIN so'raydi): faol muallif, ishchi nusxa tahrirlanadigan holatda,
-- yuklash yoqilgan, chegaralar ichida. Bucket'dagi obyektlar soni ham cheklangan (bog'lanmagan obyektlar bilan
-- to'ldirib bo'lmaydi). Storage'ga foydalanuvchi nomidan yozish siyosati YO'Q — yozuvchi faqat server.
create function public.pj_can_upload(p_project uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.pj_is_member(p.id) and private.pj_editable(p.status) and s.uploads_enabled
      and (select count(*) from public.pj_files f where f.project_id = p.id and f.removed_at is null) < s.max_files_per_project
      and (select count(*) from storage.objects o where o.bucket_id = 'project-files' and split_part(o.name, '/', 1) = p.id::text) < s.max_files_per_project * 5
    from public.pj_projects p cross join private.pj_settings s
    where p.id = p_project and p.deleted_at is null
  ), false);
$$;

-- O'qish: faol muallif (loyihaning har qanday fayli); Admin va biriktirilgan Expert (topshirilgan versiyadagi fayl);
-- katalog foydalanuvchisi — faqat tasdiqlangan to'lovdan keyin (BR-27) va faqat nashr qilingan, yuklab olishga ruxsat
-- etilgan versiyadagi fayl.
create function private.pj_can_read_object(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.pj_is_member(f.project_id)
      or (private.pj_can_moderate() and exists (select 1 from public.pj_version_files vf where vf.file_id = f.id))
      or (private.pj_is_reviewer(f.project_id) and exists (select 1 from public.pj_version_files vf where vf.file_id = f.id))
      or (private.pj_downloadable_file(f.id) and private.pj_entitlement(f.project_id) is not null)
    from public.pj_files f
    where f.object_path = p_name
  ), false);
$$;

-- O'chirish: (a) olib tashlangan va hech bir versiyaga kirmagan fayl — uni yuklagan yoki loyiha egasi;
-- (b) bazaga bog'lanmagan obyekt (fayl yozuvi yaratilmagan) — uni yuklagan foydalanuvchi.
create function private.pj_object_deletable(p_name text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active() and (
    exists (
      select 1 from public.pj_files f join public.pj_projects p on p.id = f.project_id
      where f.object_path = p_name and f.removed_at is not null
        and not exists (select 1 from public.pj_version_files vf where vf.file_id = f.id)
        and (f.uploaded_by = (select auth.uid()) or p.owner_id = (select auth.uid()))
    )
    or (
      not exists (select 1 from public.pj_files f where f.object_path = p_name)
      and exists (select 1 from private.pj_uploads u where u.object_path = p_name and u.user_id = (select auth.uid()))
    )
  );
$$;

create policy project_files_select on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and private.pj_can_read_object(name));
create policy project_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and private.pj_object_deletable(name));

-- ---------------------------------------------------------------------------------------------
-- 8. Loyiha: yaratish, tahrirlash, o'chirish.
-- ---------------------------------------------------------------------------------------------
create function public.pj_save_project(
  p_id uuid,
  p_revision integer,
  p_kind text,
  p_title text,
  p_summary text,
  p_body text,
  p_allow_download boolean default null
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.pj_projects;
  v_summary text := btrim(coalesce(p_summary, ''));
  v_body text := btrim(coalesce(p_body, ''));
begin
  if p_kind is null or not (p_kind = any (private.pj_kinds())) then raise exception 'invalid' using errcode = '22023', hint = 'kind'; end if;
  if not private.pj_text_ok(p_title, 3, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if char_length(v_summary) > 1000 then raise exception 'invalid' using errcode = '22023', hint = 'summary'; end if;
  if char_length(v_body) > 20000 then raise exception 'invalid' using errcode = '22023', hint = 'body'; end if;

  if p_id is null then
    if not private.pj_can_author() then raise exception 'not found' using errcode = 'PL001'; end if;
    insert into public.pj_projects (owner_id, kind, title, summary, body, allow_download)
    values (v_user, p_kind, btrim(p_title), v_summary, v_body, coalesce(p_allow_download, false))
    returning * into v_row;
    insert into public.pj_members (project_id, user_id, role, status, invited_by, responded_at)
    values (v_row.id, v_user, 'owner', 'active', v_user, now());
    perform private.pj_log(v_row.id, 'created', jsonb_build_object('kind', p_kind));
    perform private.audit('projects.created', 'project', v_row.id::text, jsonb_build_object('kind', p_kind));
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pj_projects p where p.id = p_id and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_id) then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pj_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  -- Yuklab olishga ruxsat — litsenziya qarori: faqat egasi o'zgartiradi.
  if p_allow_download is not null and p_allow_download <> v_row.allow_download and v_row.owner_id <> v_user then
    raise exception 'owner only' using errcode = 'PL001';
  end if;

  update public.pj_projects p set
    kind = p_kind,
    title = btrim(p_title),
    summary = v_summary,
    body = v_body,
    allow_download = coalesce(p_allow_download, p.allow_download),
    status = case when p.status = 'approved' then 'draft' else p.status end,
    revision = p.revision + 1
  where p.id = p_id
  returning * into v_row;

  perform private.pj_log(p_id, 'updated', jsonb_build_object('revision', v_row.revision));
  perform private.audit('projects.updated', 'project', p_id::text, jsonb_build_object('revision', v_row.revision));
  return query select v_row.id, v_row.revision;
end;
$$;

-- Hech qachon topshirilmagan loyihani egasi o'chiradi (yumshoq). Natija — Storage'dan o'chiriladigan obyektlar yo'llari.
create function public.pj_delete_project(p_id uuid) returns setof text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_projects;
begin
  select * into v_row from public.pj_projects p where p.id = p_id and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_id) or v_row.owner_id <> (select auth.uid()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.first_submitted_at is not null then raise exception 'submitted' using errcode = 'PL002', hint = 'submitted'; end if;
  if exists (select 1 from public.pj_competition_entries e where e.project_id = p_id) then
    raise exception 'entered' using errcode = 'PL002', hint = 'submitted';
  end if;

  update public.pj_files f set removed_at = now(), removed_by = (select auth.uid()) where f.project_id = p_id and f.removed_at is null;
  update public.pj_projects p set deleted_at = now(), listed = false where p.id = p_id;
  perform private.pj_log(p_id, 'deleted');
  perform private.audit('projects.deleted', 'project', p_id::text, '{}'::jsonb);
  return query select f.object_path from public.pj_files f where f.project_id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 9. Fayllar. Xesh serverda hisoblanadi (mijoz bergan xeshga ishonilmaydi; school_evaluations bilan bir xil).
--    O'lcham va tur Storage metama'lumoti bilan solishtiriladi.
-- ---------------------------------------------------------------------------------------------
-- Server tekshirgan yuklashni qayd etadi (faqat service_role, server faylni Storage'ga o'zi yozgandan keyin).
-- Obyekt mavjud, hali qayd etilmagan, tur kengaytmaga va Storage o'lchamiga mos bo'lishi shart.
create function public.pj_register_upload(p_user uuid, p_path text, p_sha256 text, p_mime text, p_size bigint) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metadata jsonb;
  v_sha text := lower(btrim(coalesce(p_sha256, '')));
begin
  if p_user is null or private.pj_project_of_object(p_path) is null or v_sha !~ '^[0-9a-f]{64}$'
     or p_mime is distinct from private.pj_mime_for_ext(split_part(p_path, '.', 2)) or p_size is null or p_size <= 0 then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  select o.metadata into v_metadata from storage.objects o where o.bucket_id = 'project-files' and o.name = p_path;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if (v_metadata ->> 'size') ~ '^[0-9]+$' and (v_metadata ->> 'size')::bigint <> p_size then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if coalesce(v_metadata ->> 'mimetype', p_mime) <> p_mime then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if exists (select 1 from public.pj_files f where f.object_path = p_path) then
    raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end if;
  insert into private.pj_uploads (object_path, user_id, sha256, mime_type, size_bytes) values (p_path, p_user, v_sha, p_mime, p_size)
  on conflict (object_path) do nothing;
  if not found then raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate'; end if;
end;
$$;

-- Faylni loyihaga biriktirish (muallif nomidan). Xesh, tur va o'lcham — server qayd etgan yuklashdan (`pj_uploads`),
-- fayl nomining kengaytmasi turga mos bo'lishi shart (yuklab olishda `hisobot.exe` kabi nom chiqmaydi).
create function public.pj_add_file(
  p_project uuid,
  p_id uuid,
  p_path text,
  p_name text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_projects;
  v_settings private.pj_settings;
  v_upload private.pj_uploads;
  v_name text := btrim(coalesce(p_name, ''));
  v_ext text;
begin
  select * into v_row from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pj_editable(v_row.status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  select * into v_settings from private.pj_settings;
  if not v_settings.uploads_enabled then raise exception 'uploads disabled' using errcode = 'PL002', hint = 'uploads'; end if;
  if (select count(*) from public.pj_files f where f.project_id = p_project and f.removed_at is null) >= v_settings.max_files_per_project then
    raise exception 'quota' using errcode = 'PL002', hint = 'quota';
  end if;
  if p_id is null or p_path is null or private.pj_project_of_object(p_path) is distinct from p_project
     or split_part(split_part(p_path, '/', 2), '.', 1) <> p_id::text then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  -- Faqat shu foydalanuvchi uchun server qayd etgan yuklash (boshqa birovning obyektini biriktirib bo'lmaydi).
  select * into v_upload from private.pj_uploads u where u.object_path = p_path and u.user_id = (select auth.uid()) for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_upload.size_bytes > v_settings.max_file_bytes then
    raise exception 'invalid' using errcode = '22023', hint = 'file';
  end if;
  if char_length(v_name) not between 1 and 200 or v_name ~ '[/\\[:cntrl:]]' then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;
  v_ext := lower(substring(v_name from '\.([A-Za-z0-9]+)$'));
  if private.pj_mime_for_ext(case when v_ext = 'jpeg' then 'jpg' else v_ext end) is distinct from v_upload.mime_type then
    raise exception 'invalid' using errcode = '22023', hint = 'fileName';
  end if;

  begin
    insert into public.pj_files (id, project_id, uploaded_by, object_path, file_name, mime_type, size_bytes, sha256)
    values (p_id, p_project, (select auth.uid()), p_path, v_name, v_upload.mime_type, v_upload.size_bytes, v_upload.sha256);
  exception
    when unique_violation then
      raise exception 'duplicate' using errcode = 'PL002', hint = 'duplicate';
  end;
  delete from private.pj_uploads u where u.object_path = p_path;

  -- Tasdiqlangan ishchi nusxa o'zgardi — yana qoralama.
  update public.pj_projects p set status = case when p.status = 'approved' then 'draft' else p.status end, revision = p.revision + 1
  where p.id = p_project;
  perform private.pj_log(p_project, 'file_added', jsonb_build_object('file_id', p_id, 'name', v_name, 'size', v_upload.size_bytes));
  perform private.audit('projects.file_added', 'project', p_project::text, jsonb_build_object('file_id', p_id, 'sha256', v_upload.sha256));
  return p_id;
end;
$$;

-- Faylni ishchi nusxadan olib tashlash. Versiyaga kirgan fayl saqlanadi (tarix); kirmagan bo'lsa — Storage yo'li
-- qaytariladi va server obyektni o'chiradi.
create function public.pj_remove_file(p_file uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.pj_files;
  v_status text;
begin
  select * into v_file from public.pj_files f where f.id = p_file for update;
  if not found or v_file.removed_at is not null or not private.pj_is_member(v_file.project_id) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select p.status into v_status from public.pj_projects p where p.id = v_file.project_id for update;
  if not private.pj_editable(v_status) then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;

  update public.pj_files f set removed_at = now(), removed_by = (select auth.uid()) where f.id = p_file;
  update public.pj_projects p set status = case when p.status = 'approved' then 'draft' else p.status end, revision = p.revision + 1
  where p.id = v_file.project_id;
  perform private.pj_log(v_file.project_id, 'file_removed', jsonb_build_object('file_id', p_file, 'name', v_file.file_name));
  perform private.audit('projects.file_removed', 'project', v_file.project_id::text, jsonb_build_object('file_id', p_file));
  if exists (select 1 from public.pj_version_files vf where vf.file_id = p_file) then
    return null;
  end if;
  return v_file.object_path;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 10. Hammualliflar: taklif (foydalanuvchi nomi bilan), javob, chiqish, chiqarish, hissa matni.
-- ---------------------------------------------------------------------------------------------
create function public.pj_invite_member(p_project uuid, p_username text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_projects;
  v_target uuid;
  v_status text;
begin
  select * into v_row from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) or v_row.owner_id <> (select auth.uid()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_row.status = 'rejected' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;

  -- Faqat loyiha yuklay oladigan faol foydalanuvchi (Student, Expert, Admin). Topilmasa — maydon xatosi.
  select pr.id into v_target
  from public.profiles pr
  where pr.username = lower(btrim(coalesce(p_username, ''))) and pr.status = 'active'
    and exists (
      select 1 from public.user_roles r
      where r.user_id = pr.id and r.revoked_at is null and r.scope_type is null and r.role_code in ('student', 'expert', 'admin')
    );
  if v_target is null then raise exception 'invalid' using errcode = '22023', hint = 'username'; end if;
  if v_target = (select auth.uid()) then raise exception 'own account' using errcode = 'PL003'; end if;

  select m.status into v_status from public.pj_members m where m.project_id = p_project and m.user_id = v_target for update;
  if v_status in ('invited', 'active') then raise exception 'member' using errcode = 'PL002', hint = 'member'; end if;
  if (select count(*) from public.pj_members m where m.project_id = p_project and m.status in ('invited', 'active')) >= 10 then
    raise exception 'too many authors' using errcode = 'PL002', hint = 'members';
  end if;

  insert into public.pj_members (project_id, user_id, role, status, invited_by, invited_at)
  values (p_project, v_target, 'coauthor', 'invited', (select auth.uid()), now())
  on conflict (project_id, user_id) do update
    set status = 'invited', role = 'coauthor', invited_by = excluded.invited_by, invited_at = now(), responded_at = null, contribution = '';

  perform private.pj_log(p_project, 'member_invited', jsonb_build_object('user_id', v_target));
  perform private.audit('projects.member_invited', 'project', p_project::text, jsonb_build_object('user_id', v_target));
  return v_target;
end;
$$;

create function public.pj_respond_invitation(p_project uuid, p_accept boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if p_accept is null then raise exception 'invalid' using errcode = '22023', hint = 'accept'; end if;
  if not private.pj_can_author()
     or not exists (
       select 1 from public.pj_members m join public.pj_projects p on p.id = m.project_id and p.deleted_at is null
       where m.project_id = p_project and m.user_id = v_user and m.status = 'invited'
     ) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  update public.pj_members m set status = case when p_accept then 'active' else 'declined' end, responded_at = now()
  where m.project_id = p_project and m.user_id = v_user;
  perform private.pj_log(p_project, case when p_accept then 'member_joined' else 'member_declined' end);
  perform private.audit(case when p_accept then 'projects.member_joined' else 'projects.member_declined' end, 'project', p_project::text, '{}'::jsonb);
end;
$$;

create function public.pj_leave_project(p_project uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if not private.pj_is_member(p_project) then raise exception 'not found' using errcode = 'PL001'; end if;
  if exists (select 1 from public.pj_members m where m.project_id = p_project and m.user_id = v_user and m.role = 'owner') then
    raise exception 'owner cannot leave' using errcode = 'PL002', hint = 'owner';
  end if;
  update public.pj_members m set status = 'left', responded_at = now() where m.project_id = p_project and m.user_id = v_user;
  perform private.pj_log(p_project, 'member_left');
  perform private.audit('projects.member_left', 'project', p_project::text, '{}'::jsonb);
end;
$$;

create function public.pj_remove_member(p_project uuid, p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.pj_is_member(p_project)
     or not exists (select 1 from public.pj_projects p where p.id = p_project and p.owner_id = (select auth.uid())) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not exists (
    select 1 from public.pj_members m where m.project_id = p_project and m.user_id = p_user and m.role = 'coauthor' and m.status in ('invited', 'active')
  ) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  update public.pj_members m set status = 'removed', responded_at = now() where m.project_id = p_project and m.user_id = p_user;
  perform private.pj_log(p_project, 'member_removed', jsonb_build_object('user_id', p_user));
  perform private.audit('projects.member_removed', 'project', p_project::text, jsonb_build_object('user_id', p_user));
end;
$$;

-- Har bir muallif o'z hissasini yozadi (versiyaga shu holatida kiradi).
create function public.pj_set_contribution(p_project uuid, p_contribution text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_text text := btrim(coalesce(p_contribution, ''));
begin
  if not private.pj_is_member(p_project) then raise exception 'not found' using errcode = 'PL001'; end if;
  if char_length(v_text) > 500 then raise exception 'invalid' using errcode = '22023', hint = 'contribution'; end if;
  update public.pj_members m set contribution = v_text where m.project_id = p_project and m.user_id = (select auth.uid());
  perform private.pj_log(p_project, 'contribution_updated');
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 11. Litsenziya roziligi (joriy shartlar versiyasi uchun).
-- ---------------------------------------------------------------------------------------------
create function public.pj_give_consent(p_project uuid) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_terms text := (select s.terms_version from private.pj_settings s);
  v_new boolean;
begin
  if not private.pj_is_member(p_project) then raise exception 'not found' using errcode = 'PL001'; end if;
  insert into public.pj_license_consents (project_id, user_id, terms_version)
  values (p_project, (select auth.uid()), v_terms)
  on conflict (project_id, user_id, terms_version) do nothing;
  get diagnostics v_new = row_count;
  if v_new then
    perform private.pj_log(p_project, 'consent_given', jsonb_build_object('terms_version', v_terms));
    perform private.audit('projects.consent_given', 'project', p_project::text, jsonb_build_object('terms_version', v_terms));
  end if;
  return v_terms;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 12. Topshirish, qaytarib olish, moderatsiya, katalogdagi ko'rinish.
-- ---------------------------------------------------------------------------------------------
create function public.pj_submit_project(p_project uuid, p_revision integer, p_change_note text default null) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_row public.pj_projects;
  v_note text := btrim(coalesce(p_change_note, ''));
  v_terms text := (select s.terms_version from private.pj_settings s);
  v_version_no integer;
  v_version uuid;
begin
  select * into v_row from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) or v_row.owner_id <> v_user then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status not in ('draft', 'changes_requested') then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  if char_length(v_note) > 1000 then raise exception 'invalid' using errcode = '22023', hint = 'changeNote'; end if;
  if char_length(btrim(v_row.summary)) < 1 then raise exception 'summary' using errcode = 'PL002', hint = 'summary'; end if;
  if not exists (select 1 from public.pj_files f where f.project_id = p_project and f.removed_at is null) then
    raise exception 'files' using errcode = 'PL002', hint = 'files';
  end if;
  -- Har bir faol muallif joriy shartlarga rozilik bergan bo'lishi shart.
  if exists (
    select 1 from public.pj_members m
    where m.project_id = p_project and m.status = 'active'
      and not exists (
        select 1 from public.pj_license_consents c where c.project_id = p_project and c.user_id = m.user_id and c.terms_version = v_terms
      )
  ) then
    raise exception 'consent' using errcode = 'PL002', hint = 'consent';
  end if;

  select coalesce(max(v.version_no), 0) + 1 into v_version_no from public.pj_versions v where v.project_id = p_project;
  insert into public.pj_versions (project_id, version_no, kind, title, summary, body, allow_download, change_note, submitted_by)
  values (p_project, v_version_no, v_row.kind, v_row.title, v_row.summary, v_row.body, v_row.allow_download, v_note, v_user)
  returning id into v_version;
  insert into public.pj_version_files (version_id, file_id)
    select v_version, f.id from public.pj_files f where f.project_id = p_project and f.removed_at is null;
  insert into public.pj_version_authors (version_id, user_id, role, contribution)
    select v_version, m.user_id, m.role, m.contribution from public.pj_members m where m.project_id = p_project and m.status = 'active';

  update public.pj_projects p set status = 'submitted', submitted_at = now(), first_submitted_at = coalesce(p.first_submitted_at, now()),
    revision = p.revision + 1
  where p.id = p_project;
  perform private.pj_log(p_project, 'submitted', jsonb_build_object('version', v_version_no));
  perform private.audit('projects.submitted', 'project', p_project::text, jsonb_build_object('version', v_version_no));
  return v_version_no;
end;
$$;

create function public.pj_withdraw_submission(p_project uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_projects;
begin
  select * into v_row from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) or v_row.owner_id <> (select auth.uid()) then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status <> 'submitted' then raise exception 'locked' using errcode = 'PL002', hint = 'status'; end if;
  update public.pj_versions v set decision = 'withdrawn', decided_by = (select auth.uid()), decided_at = now()
  where v.project_id = p_project and v.decision = 'pending';
  update public.pj_projects p set status = 'draft', revision = p.revision + 1 where p.id = p_project;
  perform private.pj_log(p_project, 'withdrawn');
  perform private.audit('projects.withdrawn', 'project', p_project::text, '{}'::jsonb);
end;
$$;

-- Admin qarori: approved — versiya katalogga chiqadi; changes_requested — muallifga qaytadi; rejected — yakuniy.
-- O'zi muallif bo'lgan loyihani moderatsiya qila olmaydi (PL003).
create function public.pj_decide_version(p_version uuid, p_decision text, p_note text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.pj_versions;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not private.pj_can_moderate() then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_version from public.pj_versions v where v.id = p_version for update;
  if not found or not exists (select 1 from public.pj_projects p where p.id = v_version.project_id and p.deleted_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if private.pj_is_involved(v_version.project_id, v_version.id) then
    raise exception 'own project' using errcode = 'PL003';
  end if;
  if p_decision is null or p_decision not in ('approved', 'changes_requested', 'rejected') then
    raise exception 'invalid' using errcode = '22023', hint = 'decision';
  end if;
  if char_length(v_note) > 2000 or (p_decision <> 'approved' and v_note is null) then
    raise exception 'invalid' using errcode = '22023', hint = 'note';
  end if;
  if v_version.decision <> 'pending' then raise exception 'decided' using errcode = 'PL002', hint = 'decided'; end if;

  perform 1 from public.pj_projects p where p.id = v_version.project_id for update;
  update public.pj_versions v set decision = p_decision, decided_by = (select auth.uid()), decided_at = now(), decision_note = v_note
  where v.id = p_version;
  update public.pj_projects p set
    status = case p_decision when 'approved' then 'approved' when 'changes_requested' then 'changes_requested' else 'rejected' end,
    published_version = case when p_decision = 'approved' then v_version.version_no else p.published_version end,
    published_at = case when p_decision = 'approved' then now() else p.published_at end,
    listed = case when p_decision = 'approved' then true else p.listed end,
    revision = p.revision + 1
  where p.id = v_version.project_id;

  perform private.pj_log(v_version.project_id, 'decision_' || p_decision, jsonb_build_object('version', v_version.version_no));
  perform private.audit('projects.decided', 'project', v_version.project_id::text,
    jsonb_build_object('version', v_version.version_no, 'decision', p_decision));
end;
$$;

-- Katalogdagi ko'rinish: Admin yoqadi va o'chiradi; muallif (egasi) faqat olib qo'yadi.
create function public.pj_set_listing(p_project uuid, p_listed boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_projects;
  v_moderator boolean := private.pj_can_moderate();
begin
  if p_listed is null then raise exception 'invalid' using errcode = '22023', hint = 'listed'; end if;
  select * into v_row from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not (v_moderator or (private.pj_is_member(p_project) and v_row.owner_id = (select auth.uid()))) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if p_listed and not v_moderator then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.published_version is null then raise exception 'not published' using errcode = 'PL002', hint = 'unpublished'; end if;
  if v_row.listed = p_listed then return; end if;
  update public.pj_projects p set listed = p_listed where p.id = p_project;
  perform private.pj_log(p_project, case when p_listed then 'listed' else 'unlisted' end);
  perform private.audit('projects.listing_changed', 'project', p_project::text, jsonb_build_object('listed', p_listed));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 13. Baholash va himoya (biriktirilgan Expert yoki Admin). Muallif o'z loyihasini baholamaydi (PL003).
-- ---------------------------------------------------------------------------------------------
create function public.pj_evaluate(p_version uuid, p_outcome text, p_comment text, p_defended_on date default null) returns uuid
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

-- ---------------------------------------------------------------------------------------------
-- 14. O'qish funksiyalari: mualliflar ismi, katalog, katalogdagi loyiha, yuklab olish.
-- ---------------------------------------------------------------------------------------------
-- Loyiha a'zolari ismi bilan (profil jadvali boshqa foydalanuvchiga yopiq). Faqat loyihani ko'ra oladiganlarga.
create function public.pj_people(p_project uuid)
returns table (user_id uuid, first_name text, last_name text, role text, status text, contribution text, consented boolean, invited_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, pr.first_name, pr.last_name, m.role, m.status, m.contribution,
    exists (
      select 1 from public.pj_license_consents c
      where c.project_id = m.project_id and c.user_id = m.user_id and c.terms_version = (select s.terms_version from private.pj_settings s)
    ),
    m.invited_at
  from public.pj_members m
  join public.profiles pr on pr.id = m.user_id
  where m.project_id = p_project and private.pj_can_see(p_project)
  order by m.role = 'owner' desc, m.invited_at;
$$;

-- Katalog: tasdiqlangan va ko'rinadigan loyihalar (oxirgi tasdiqlangan versiya). Faol foydalanuvchilarga.
create function public.pj_catalog(p_query text default null, p_kind text default null)
returns table (
  id uuid, kind text, title text, summary text, version_no integer, published_at timestamptz,
  authors text, file_count integer, allow_download boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, v.kind, v.title, v.summary, v.version_no, p.published_at,
    (select string_agg(btrim(pr.first_name || ' ' || pr.last_name), ', ' order by a.role = 'owner' desc, pr.last_name)
       from public.pj_version_authors a join public.profiles pr on pr.id = a.user_id where a.version_id = v.id),
    (select count(*)::integer from public.pj_version_files vf where vf.version_id = v.id),
    v.allow_download
  from public.pj_projects p
  join public.pj_versions v on v.project_id = p.id and v.version_no = p.published_version
  where private.is_active() and p.listed and p.deleted_at is null
    and (p_kind is null or v.kind = p_kind)
    and (
      nullif(btrim(coalesce(p_query, '')), '') is null
      or v.title ilike '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or v.summary ilike '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    )
  order by p.published_at desc
  limit 200;
$$;

-- Katalogdagi bitta loyiha: nashr qilingan versiya, mualliflar, fayllar ro'yxati (yo'lsiz), tanlov natijalari.
-- Ko'rinmaydigan (olib qo'yilgan) loyihani faqat uni ko'ra oladiganlar ochadi.
create function public.pj_catalog_project(p_id uuid) returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'kind', v.kind,
    'title', v.title,
    'summary', v.summary,
    'body', v.body,
    'version_no', v.version_no,
    'published_at', p.published_at,
    'listed', p.listed,
    'allow_download', v.allow_download,
    'price_uzs', (select s.download_price_uzs from private.pj_settings s),
    -- Yuklab olish: author / moderator / reviewer — bepul; purchased — to'langan; payment — to'lov kerak; none — ruxsat yo'q.
    'access', case
      when private.pj_is_member(p.id) then 'author'
      when private.pj_can_moderate() then 'moderator'
      when private.pj_is_reviewer(p.id) then 'reviewer'
      when not (p.listed and v.allow_download) then 'none'
      when private.pj_entitlement(p.id) is not null then 'purchased'
      else 'payment'
    end,
    'pending_order', (
      select o.id from public.pj_orders o
      where o.user_id = (select auth.uid()) and o.project_id = p.id and o.status = 'pending' limit 1
    ),
    'authors', coalesce((
      select jsonb_agg(jsonb_build_object('name', btrim(pr.first_name || ' ' || pr.last_name), 'role', a.role, 'contribution', a.contribution)
        order by a.role = 'owner' desc, pr.last_name)
      from public.pj_version_authors a join public.profiles pr on pr.id = a.user_id where a.version_id = v.id
    ), '[]'::jsonb),
    'files', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.file_name, 'mime', f.mime_type, 'size', f.size_bytes) order by f.created_at)
      from public.pj_version_files vf join public.pj_files f on f.id = vf.file_id where vf.version_id = v.id
    ), '[]'::jsonb),
    'awards', coalesce((
      select jsonb_agg(jsonb_build_object('competition_id', c.id, 'competition', c.title, 'place', e.place, 'award', e.award) order by c.finished_at desc)
      from public.pj_competition_entries e join public.pj_competitions c on c.id = e.competition_id
      where e.project_id = p.id and e.withdrawn_at is null and c.status = 'finished' and (e.place is not null or e.award is not null)
    ), '[]'::jsonb)
  )
  from public.pj_projects p
  join public.pj_versions v on v.project_id = p.id and v.version_no = p.published_version
  where p.id = p_id and p.deleted_at is null and private.is_active()
    and (p.listed or private.pj_can_see(p.id));
$$;

-- Yuklab olish: huquq tekshiruvi va yozuv. Huquq — faol muallif, Admin yoki biriktirilgan Expert (versiyadagi fayl) yoki
-- tasdiqlangan to'lov bilan olingan huquq (BR-21, BR-27). Katalogdagi ruxsat etilgan fayl, huquq yo'q — PL002 'payment'.
create function public.pj_file_for_download(p_file uuid)
returns table (object_path text, file_name text, mime_type text, size_bytes bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.pj_files;
  v_access text;
  v_entitlement uuid;
begin
  select * into v_file from public.pj_files f where f.id = p_file;
  if not found or not exists (select 1 from public.pj_projects p where p.id = v_file.project_id and p.deleted_at is null) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if private.pj_is_member(v_file.project_id)
     and (v_file.removed_at is null or exists (select 1 from public.pj_version_files vf where vf.file_id = v_file.id)) then
    v_access := 'author';
  elsif private.pj_can_moderate() and exists (select 1 from public.pj_version_files vf where vf.file_id = v_file.id) then
    v_access := 'moderator';
  elsif private.pj_is_reviewer(v_file.project_id) and exists (select 1 from public.pj_version_files vf where vf.file_id = v_file.id) then
    v_access := 'reviewer';
  elsif private.is_active() and private.pj_downloadable_file(v_file.id) then
    v_entitlement := private.pj_entitlement(v_file.project_id);
    if v_entitlement is null then
      raise exception 'payment required' using errcode = 'PL002', hint = 'payment';
    end if;
    v_access := 'purchase';
  else
    raise exception 'not found' using errcode = 'PL001';
  end if;
  insert into public.pj_downloads (project_id, file_id, user_id, access, entitlement_id)
  values (v_file.project_id, v_file.id, (select auth.uid()), v_access, v_entitlement);
  return query select v_file.object_path, v_file.file_name, v_file.mime_type, v_file.size_bytes;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 15. Tanlovlar.
-- ---------------------------------------------------------------------------------------------
create function public.pj_save_competition(
  p_id uuid,
  p_revision integer,
  p_title text,
  p_description text,
  p_kinds text[],
  p_starts_on date,
  p_ends_on date
) returns table (id uuid, revision integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_competitions;
  v_kinds text[] := coalesce(p_kinds, '{}');
  v_description text := btrim(coalesce(p_description, ''));
begin
  if not private.pj_can_moderate() then raise exception 'not found' using errcode = 'PL001'; end if;
  if not private.pj_text_ok(p_title, 3, 200) then raise exception 'invalid' using errcode = '22023', hint = 'title'; end if;
  if char_length(v_description) > 4000 then raise exception 'invalid' using errcode = '22023', hint = 'description'; end if;
  if not (v_kinds <@ private.pj_kinds()) or array_position(v_kinds, null) is not null then
    raise exception 'invalid' using errcode = '22023', hint = 'kinds';
  end if;
  if p_starts_on is not null and p_ends_on is not null and p_ends_on < p_starts_on then
    raise exception 'invalid' using errcode = '22023', hint = 'endsOn';
  end if;

  if p_id is null then
    insert into public.pj_competitions (title, description, kinds, starts_on, ends_on, created_by)
    values (btrim(p_title), v_description, (select coalesce(array_agg(distinct k order by k), '{}') from unnest(v_kinds) k), p_starts_on, p_ends_on, (select auth.uid()))
    returning * into v_row;
    perform private.audit('projects.competition_created', 'competition', v_row.id::text, '{}'::jsonb);
    return query select v_row.id, v_row.revision;
    return;
  end if;

  select * into v_row from public.pj_competitions c where c.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_row.status = 'finished' then raise exception 'finished' using errcode = 'PL002', hint = 'status'; end if;
  if p_revision is distinct from v_row.revision then raise exception 'stale' using errcode = 'PL002', hint = 'revision'; end if;
  update public.pj_competitions c set
    title = btrim(p_title), description = v_description,
    kinds = (select coalesce(array_agg(distinct k order by k), '{}') from unnest(v_kinds) k),
    starts_on = p_starts_on, ends_on = p_ends_on, revision = c.revision + 1
  where c.id = p_id
  returning * into v_row;
  perform private.audit('projects.competition_updated', 'competition', p_id::text, jsonb_build_object('revision', v_row.revision));
  return query select v_row.id, v_row.revision;
end;
$$;

-- Holat o'tishlari: draft → open; open → closed; closed → open; closed → finished (natijalar e'lon qilinadi);
-- open → draft faqat qatnashchi bo'lmasa.
create function public.pj_set_competition_status(p_id uuid, p_status text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.pj_competitions;
begin
  if not private.pj_can_moderate() then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_row from public.pj_competitions c where c.id = p_id for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_status is null or p_status not in ('draft', 'open', 'closed', 'finished') then raise exception 'invalid' using errcode = '22023', hint = 'status'; end if;
  if not (
    (v_row.status = 'draft' and p_status = 'open')
    or (v_row.status = 'open' and p_status = 'closed')
    or (v_row.status = 'closed' and p_status in ('open', 'finished'))
    or (v_row.status = 'open' and p_status = 'draft'
        and not exists (select 1 from public.pj_competition_entries e where e.competition_id = p_id and e.withdrawn_at is null))
  ) then
    raise exception 'transition' using errcode = 'PL002', hint = 'transition';
  end if;
  update public.pj_competitions c set status = p_status, finished_at = case when p_status = 'finished' then now() end, revision = c.revision + 1
  where c.id = p_id;
  perform private.audit('projects.competition_status', 'competition', p_id::text, jsonb_build_object('from', v_row.status, 'to', p_status));
end;
$$;

-- Qatnashish: loyiha egasi, tanlov ochiq (va sanalar ichida), loyiha katalogda, turi mos.
create function public.pj_enter_competition(p_competition uuid, p_project uuid) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_competition public.pj_competitions;
  v_project public.pj_projects;
  v_kind text;
  v_entry public.pj_competition_entries;
begin
  select * into v_project from public.pj_projects p where p.id = p_project and p.deleted_at is null for update;
  if not found or not private.pj_is_member(p_project) or v_project.owner_id <> (select auth.uid()) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  select * into v_competition from public.pj_competitions c where c.id = p_competition and c.status <> 'draft' for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_competition.status <> 'open'
     or (v_competition.starts_on is not null and current_date < v_competition.starts_on)
     or (v_competition.ends_on is not null and current_date > v_competition.ends_on) then
    raise exception 'closed' using errcode = 'PL002', hint = 'closed';
  end if;
  if not v_project.listed or v_project.published_version is null then raise exception 'unpublished' using errcode = 'PL002', hint = 'unpublished'; end if;
  select v.kind into v_kind from public.pj_versions v where v.project_id = p_project and v.version_no = v_project.published_version;
  if cardinality(v_competition.kinds) > 0 and not (v_kind = any (v_competition.kinds)) then
    raise exception 'kind' using errcode = 'PL002', hint = 'kind';
  end if;

  select * into v_entry from public.pj_competition_entries e where e.competition_id = p_competition and e.project_id = p_project for update;
  if found and v_entry.withdrawn_at is null then raise exception 'entered' using errcode = 'PL002', hint = 'entered'; end if;
  if found then
    update public.pj_competition_entries e set withdrawn_at = null, version_no = v_project.published_version, entered_by = (select auth.uid()), entered_at = now()
    where e.id = v_entry.id;
  else
    insert into public.pj_competition_entries (competition_id, project_id, version_no, entered_by)
    values (p_competition, p_project, v_project.published_version, (select auth.uid()))
    returning * into v_entry;
  end if;
  perform private.pj_log(p_project, 'competition_entered', jsonb_build_object('competition_id', p_competition, 'version', v_project.published_version));
  perform private.audit('projects.competition_entered', 'project', p_project::text, jsonb_build_object('competition_id', p_competition));
  return v_entry.id;
end;
$$;

create function public.pj_withdraw_entry(p_entry uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.pj_competition_entries;
begin
  select * into v_entry from public.pj_competition_entries e where e.id = p_entry for update;
  if not found or v_entry.withdrawn_at is not null or not private.pj_is_member(v_entry.project_id)
     or not exists (select 1 from public.pj_projects p where p.id = v_entry.project_id and p.owner_id = (select auth.uid())) then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if not exists (select 1 from public.pj_competitions c where c.id = v_entry.competition_id and c.status = 'open') then
    raise exception 'closed' using errcode = 'PL002', hint = 'closed';
  end if;
  update public.pj_competition_entries e set withdrawn_at = now() where e.id = p_entry;
  perform private.pj_log(v_entry.project_id, 'competition_withdrawn', jsonb_build_object('competition_id', v_entry.competition_id));
  perform private.audit('projects.competition_withdrawn', 'project', v_entry.project_id::text, jsonb_build_object('competition_id', v_entry.competition_id));
end;
$$;

-- Natija (o'rin 1–3 va/yoki mukofot nomi): Admin, tanlov yopilgan (e'lon qilinishidan oldin).
create function public.pj_set_entry_result(p_entry uuid, p_place smallint, p_award text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry public.pj_competition_entries;
  v_award text := nullif(btrim(coalesce(p_award, '')), '');
begin
  if not private.pj_can_moderate() then raise exception 'not found' using errcode = 'PL001'; end if;
  select * into v_entry from public.pj_competition_entries e where e.id = p_entry and e.withdrawn_at is null for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if not exists (select 1 from public.pj_competitions c where c.id = v_entry.competition_id and c.status = 'closed') then
    raise exception 'not closed' using errcode = 'PL002', hint = 'status';
  end if;
  if p_place is not null and p_place not between 1 and 3 then raise exception 'invalid' using errcode = '22023', hint = 'place'; end if;
  if char_length(v_award) > 200 then raise exception 'invalid' using errcode = '22023', hint = 'award'; end if;
  update public.pj_competition_entries e set place = p_place, award = v_award where e.id = p_entry;
  perform private.audit('projects.competition_result', 'competition', v_entry.competition_id::text,
    jsonb_build_object('entry_id', p_entry, 'place', p_place));
end;
$$;

-- Tanlov qatnashchilari: loyiha nomi va mualliflar; o'rin va mukofot — natija e'lon qilingach (Admin'ga doim).
create function public.pj_competition_entries_list(p_competition uuid)
returns table (
  entry_id uuid, project_id uuid, title text, kind text, authors text, version_no integer, entered_at timestamptz,
  place smallint, award text, mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.project_id, v.title, v.kind,
    (select string_agg(btrim(pr.first_name || ' ' || pr.last_name), ', ' order by a.role = 'owner' desc, pr.last_name)
       from public.pj_version_authors a join public.profiles pr on pr.id = a.user_id where a.version_id = v.id),
    e.version_no, e.entered_at,
    case when c.status = 'finished' or private.pj_can_moderate() then e.place end,
    case when c.status = 'finished' or private.pj_can_moderate() then e.award end,
    private.pj_is_member(e.project_id)
  from public.pj_competitions c
  join public.pj_competition_entries e on e.competition_id = c.id and e.withdrawn_at is null
  join public.pj_projects p on p.id = e.project_id and p.deleted_at is null
  join public.pj_versions v on v.project_id = e.project_id and v.version_no = e.version_no
  where c.id = p_competition and private.is_active() and (c.status <> 'draft' or private.pj_can_moderate())
    -- Katalogdan olib qo'yilgan loyiha faqat uni ko'ra oladiganlarga (muallif, Admin, biriktirilgan Expert) ko'rinadi.
    and (p.listed or private.pj_can_see(p.id))
  order by (case when c.status = 'finished' or private.pj_can_moderate() then e.place end) nulls last, e.entered_at;
$$;

-- ---------------------------------------------------------------------------------------------
-- 16. Sozlama va Admin ko'rinishi.
-- ---------------------------------------------------------------------------------------------
create function public.pj_settings()
returns table (
  uploads_enabled boolean, max_file_bytes bigint, max_files_per_project integer, terms_version text,
  download_price_uzs integer, payments_test_mode boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.uploads_enabled, s.max_file_bytes, s.max_files_per_project, s.terms_version, s.download_price_uzs, s.payments_test_mode
  from private.pj_settings s
  where private.is_active();
$$;

create function public.pj_set_settings(
  p_uploads_enabled boolean default null,
  p_max_file_bytes bigint default null,
  p_max_files_per_project integer default null,
  p_terms_version text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.pj_settings;
begin
  if not private.has_permission('settings.manage', 'all') then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_max_file_bytes is not null and (p_max_file_bytes <= 0 or p_max_file_bytes > 52428800) then
    raise exception 'invalid' using errcode = '22023', hint = 'maxFileBytes';
  end if;
  if p_max_files_per_project is not null and p_max_files_per_project not between 1 and 100 then
    raise exception 'invalid' using errcode = '22023', hint = 'maxFiles';
  end if;
  if p_terms_version is not null and p_terms_version !~ '^[a-z0-9][a-z0-9.-]{0,31}$' then
    raise exception 'invalid' using errcode = '22023', hint = 'termsVersion';
  end if;
  update private.pj_settings s set
    uploads_enabled = coalesce(p_uploads_enabled, s.uploads_enabled),
    max_file_bytes = coalesce(p_max_file_bytes, s.max_file_bytes),
    max_files_per_project = coalesce(p_max_files_per_project, s.max_files_per_project),
    terms_version = coalesce(p_terms_version, s.terms_version),
    updated_at = now()
  returning s.* into v_settings;
  update storage.buckets set file_size_limit = v_settings.max_file_bytes where id = 'project-files';
  perform private.audit('settings.project_files_changed', 'settings', 'project_files', jsonb_build_object(
    'uploads_enabled', v_settings.uploads_enabled, 'max_file_bytes', v_settings.max_file_bytes,
    'max_files_per_project', v_settings.max_files_per_project, 'terms_version', v_settings.terms_version
  ));
end;
$$;

-- Admin monitoringi: loyihalar (holat, tur, navbat, katalog), foydalanuvchilar (mualliflar), yuklab olishlar, tanlovlar.
create function public.pj_admin_overview() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.pj_can_moderate() then jsonb_build_object(
    'projects', (select count(*) from public.pj_projects p where p.deleted_at is null),
    'by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (
      select p.status, count(*) as n from public.pj_projects p where p.deleted_at is null group by p.status) s), '{}'::jsonb),
    'by_kind', coalesce((select jsonb_object_agg(k.kind, k.n) from (
      select p.kind, count(*) as n from public.pj_projects p where p.deleted_at is null group by p.kind) k), '{}'::jsonb),
    'pending', (select count(*) from public.pj_versions v join public.pj_projects p on p.id = v.project_id and p.deleted_at is null where v.decision = 'pending'),
    'listed', (select count(*) from public.pj_projects p where p.listed and p.deleted_at is null),
    'versions', (select count(*) from public.pj_versions v where v.decision <> 'withdrawn'),
    'decisions', coalesce((select jsonb_object_agg(d.decision, d.n) from (
      select v.decision, count(*) as n from public.pj_versions v where v.decision not in ('pending', 'withdrawn') group by v.decision) d), '{}'::jsonb),
    'authors', (select count(distinct m.user_id) from public.pj_members m join public.pj_projects p on p.id = m.project_id and p.deleted_at is null where m.status = 'active'),
    'published_authors', (select count(distinct a.user_id) from public.pj_version_authors a join public.pj_versions v on v.id = a.version_id
      join public.pj_projects p on p.id = v.project_id and p.deleted_at is null and p.published_version = v.version_no),
    'evaluations', (select count(*) from public.pj_evaluations),
    'downloads', (select count(*) from public.pj_downloads),
    'downloads_by_access', coalesce((select jsonb_object_agg(d.access, d.n) from (
      select access, count(*) as n from public.pj_downloads group by access) d), '{}'::jsonb),
    'competitions', coalesce((select jsonb_object_agg(c.status, c.n) from (
      select status, count(*) as n from public.pj_competitions group by status) c), '{}'::jsonb)
  ) end;
$$;

-- Admin navbati: barcha loyihalar (qoralamalarsiz — ular muallifniki), qidirish (nom, muallif), holat bo'yicha saralash.
create function public.pj_admin_projects(p_query text default null, p_status text default null, p_sort text default 'queue')
returns table (
  id uuid, kind text, title text, status text, owner_name text, authors integer, versions integer,
  pending_version uuid, pending_version_no integer, published_version integer, listed boolean,
  submitted_at timestamptz, updated_at timestamptz, downloads integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
begin
  if not private.pj_can_moderate() then return; end if;
  if p_status is not null and p_status not in ('submitted', 'changes_requested', 'approved', 'rejected', 'draft') then
    raise exception 'invalid' using errcode = '22023', hint = 'status';
  end if;
  if coalesce(p_sort, 'queue') not in ('queue', 'recent', 'updated', 'title') then raise exception 'invalid' using errcode = '22023', hint = 'sort'; end if;
  if char_length(v_query) > 100 then raise exception 'invalid' using errcode = '22023', hint = 'query'; end if;
  v_pattern := '%' || replace(replace(replace(coalesce(v_query, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
  select p.id, p.kind, p.title, p.status,
    btrim(pr.first_name || ' ' || pr.last_name),
    (select count(*)::integer from public.pj_members m where m.project_id = p.id and m.status = 'active'),
    (select count(*)::integer from public.pj_versions v where v.project_id = p.id),
    pv.id, pv.version_no, p.published_version, p.listed, p.submitted_at, p.updated_at,
    (select count(*)::integer from public.pj_downloads d where d.project_id = p.id)
  from public.pj_projects p
  join public.profiles pr on pr.id = p.owner_id
  left join public.pj_versions pv on pv.project_id = p.id and pv.decision = 'pending'
  where p.deleted_at is null
    -- Hech qachon topshirilmagan qoralama — muallifning shaxsiy ishi, navbatda ko'rinmaydi.
    and p.first_submitted_at is not null
    and (p_status is null or p.status = p_status)
    and (v_query is null or p.title ilike v_pattern or (pr.first_name || ' ' || pr.last_name) ilike v_pattern)
  order by
    case when coalesce(p_sort, 'queue') = 'queue' then (p.status <> 'submitted') end,
    case when coalesce(p_sort, 'queue') = 'queue' then p.submitted_at end asc,
    case when p_sort = 'recent' then p.submitted_at end desc nulls last,
    case when p_sort = 'updated' then p.updated_at end desc,
    case when p_sort = 'title' then lower(p.title) end asc,
    p.id
  limit 500;
end;
$$;

-- Loyiha tarixi ism bilan. Muallif ko'radi: mualliflar ismi, Admin/Expert amali — rol nomi bilan (ismi yashirin).
create function public.pj_history(p_project uuid)
returns table (id uuid, event text, details jsonb, created_at timestamptz, actor_kind text, actor_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.event,
    -- Fayl nomi va hissa tafsilotlari mualliflarga kerak; boshqa ichki identifikatorlar chiqmaydi.
    e.details - 'user_id',
    e.created_at,
    case
      when e.actor_id is null then 'system'
      when exists (select 1 from public.pj_members m where m.project_id = e.project_id and m.user_id = e.actor_id) then 'author'
      else 'staff'
    end,
    case
      when e.actor_id is not null and (
        private.pj_can_moderate()
        or exists (select 1 from public.pj_members m where m.project_id = e.project_id and m.user_id = e.actor_id)
      ) then (select btrim(pr.first_name || ' ' || pr.last_name) from public.profiles pr where pr.id = e.actor_id)
    end
  from public.pj_events e
  where e.project_id = p_project and private.pj_can_see(p_project)
  order by e.created_at desc, e.id desc
  limit 300;
$$;

-- ---------------------------------------------------------------------------------------------
-- 18. To'lov funksiyalari (docs/PAYMENT_ARCHITECTURE.md). Buyurtmani foydalanuvchi ochadi va bekor qiladi;
--     tasdiqlash, rad etish va qaytarish — faqat server (service_role): provayder javobi tekshirilgandan keyin.
-- ---------------------------------------------------------------------------------------------
create function public.pj_create_order(p_project uuid, p_provider text, p_idempotency_key text)
returns table (id uuid, status text, amount_uzs integer, is_test boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_settings private.pj_settings;
  v_order public.pj_orders;
begin
  if not (private.is_active() and private.mfa_satisfied()) then raise exception 'not found' using errcode = 'PL001'; end if;
  if p_idempotency_key is null or p_idempotency_key !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'invalid' using errcode = '22023', hint = 'idempotencyKey';
  end if;
  if p_provider is null or p_provider not in ('test', 'click', 'payme') then raise exception 'invalid' using errcode = '22023', hint = 'provider'; end if;

  -- Takroriy so'rov (tarmoq uzilib qayta yuborilgan): o'sha buyurtma qaytadi, yangisi ochilmaydi.
  select * into v_order from public.pj_orders o where o.user_id = v_user and o.idempotency_key = p_idempotency_key;
  if found then
    if v_order.project_id <> p_project or v_order.provider <> p_provider then
      raise exception 'invalid' using errcode = '22023', hint = 'idempotencyKey';
    end if;
    return query select v_order.id, v_order.status, v_order.amount_uzs, v_order.is_test;
    return;
  end if;

  -- Loyiha katalogda, nashr qilingan versiya yuklab olishga ruxsat etilgan. Ko'rinmasa — topilmadi.
  perform 1 from public.pj_projects p
    join public.pj_versions v on v.project_id = p.id and v.version_no = p.published_version
    where p.id = p_project and p.deleted_at is null and p.listed and v.allow_download
    for share of p;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if private.pj_is_member(p_project) or private.pj_can_moderate() or private.pj_is_reviewer(p_project) then
    raise exception 'free' using errcode = 'PL002', hint = 'free';
  end if;
  if private.pj_entitlement(p_project) is not null then raise exception 'owned' using errcode = 'PL002', hint = 'owned'; end if;

  select * into v_settings from private.pj_settings;
  -- Click va Payme hali ulanmagan (B-09): buyurtma ochilmaydi, soxta to'lov yo'q (BR-26).
  if p_provider <> 'test' or not v_settings.payments_test_mode then
    raise exception 'provider unavailable' using errcode = 'PL002', hint = 'provider';
  end if;

  -- Ochiq buyurtma bo'lsa — o'sha (ikki oynadan bosilganda ikki to'lov bo'lmaydi).
  select * into v_order from public.pj_orders o where o.user_id = v_user and o.project_id = p_project and o.status = 'pending';
  if found then
    return query select v_order.id, v_order.status, v_order.amount_uzs, v_order.is_test;
    return;
  end if;

  begin
    insert into public.pj_orders (user_id, project_id, amount_uzs, provider, is_test, idempotency_key)
    values (v_user, p_project, v_settings.download_price_uzs, p_provider, p_provider = 'test', p_idempotency_key)
    returning * into v_order;
  exception
    when unique_violation then
      -- Parallel so'rov xuddi shu paytda buyurtma ochdi.
      select * into v_order from public.pj_orders o
      where o.user_id = v_user and (o.idempotency_key = p_idempotency_key or (o.project_id = p_project and o.status = 'pending'))
      limit 1;
      if not found then raise; end if;
      return query select v_order.id, v_order.status, v_order.amount_uzs, v_order.is_test;
      return;
  end;
  update public.pj_orders o set provider_invoice_id = o.provider || '-' || o.id::text where o.id = v_order.id;
  insert into public.pj_payment_events (order_id, provider, event, amount_uzs, actor_id)
  values (v_order.id, v_order.provider, 'pending', v_order.amount_uzs, v_user);
  perform private.audit('payments.order_created', 'order', v_order.id::text,
    jsonb_build_object('project_id', p_project, 'amount_uzs', v_order.amount_uzs, 'provider', p_provider, 'is_test', v_order.is_test));
  return query select v_order.id, v_order.status, v_order.amount_uzs, v_order.is_test;
end;
$$;

create function public.pj_cancel_order(p_order uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
begin
  select * into v_order from public.pj_orders o where o.id = p_order for update;
  if not found or v_order.user_id <> (select auth.uid()) or not private.is_active() then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  if v_order.status <> 'pending' then raise exception 'closed' using errcode = 'PL002', hint = 'status'; end if;
  update public.pj_orders o set status = 'cancelled', closed_at = now() where o.id = p_order;
  insert into public.pj_payment_events (order_id, provider, event, amount_uzs, actor_id)
  values (p_order, v_order.provider, 'cancelled', v_order.amount_uzs, (select auth.uid()));
  perform private.audit('payments.order_cancelled', 'order', p_order::text, '{}'::jsonb);
end;
$$;

-- Provayder javobini qo'llash (ichki). Tekshiruvlar: buyurtma ochiq, provayder mos, summa aynan buyurtmadagi,
-- tranzaksiya raqami boshqa buyurtmada ishlatilmagan. Bir xil tranzaksiya qayta kelsa — natija o'zgarmaydi (idempotent).
-- Rad etilgan urinish ham tarixga yoziladi ('rejected').
create function private.pj_apply_payment(p_order uuid, p_provider text, p_txn text, p_amount integer, p_outcome text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
  v_reason text;
begin
  if p_outcome is null or p_outcome not in ('paid', 'failed') then raise exception 'invalid' using errcode = '22023', hint = 'outcome'; end if;
  if p_txn is null or p_txn !~ '^[A-Za-z0-9_.:-]{1,100}$' then raise exception 'invalid' using errcode = '22023', hint = 'transaction'; end if;
  select * into v_order from public.pj_orders o where o.id = p_order for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;

  -- Xuddi shu tranzaksiya qayta keldi (provayder qayta yubordi): natija o'zgarmaydi.
  if v_order.provider_txn_id = p_txn and v_order.provider = p_provider then
    return v_order.status;
  end if;

  if v_order.provider <> p_provider then v_reason := 'provider';
  elsif p_amount is distinct from v_order.amount_uzs then v_reason := 'amount';
  elsif v_order.status <> 'pending' then v_reason := 'status';
  elsif exists (select 1 from public.pj_orders o where o.provider = p_provider and o.provider_txn_id = p_txn) then v_reason := 'reused';
  end if;
  if v_reason is not null then
    insert into public.pj_payment_events (order_id, provider, event, provider_txn_id, amount_uzs)
    values (p_order, p_provider, 'rejected', p_txn, coalesce(p_amount, 0));
    perform private.audit('payments.rejected', 'order', p_order::text, jsonb_build_object('reason', v_reason));
    return 'rejected:' || v_reason;
  end if;

  if p_outcome = 'paid' then
    update public.pj_orders o set status = 'paid', paid_at = now(), closed_at = now(), provider_txn_id = p_txn where o.id = p_order;
    -- Avvalgi (masalan, sinov) huquq bo'lsa ham, yangi to'lov alohida huquq bermaydi — bittasi faol.
    insert into public.pj_entitlements (user_id, project_id, order_id, is_test)
    select v_order.user_id, v_order.project_id, p_order, v_order.is_test
    where not exists (
      select 1 from public.pj_entitlements e where e.user_id = v_order.user_id and e.project_id = v_order.project_id and e.revoked_at is null
    );
  else
    update public.pj_orders o set status = 'failed', closed_at = now() where o.id = p_order;
  end if;
  insert into public.pj_payment_events (order_id, provider, event, provider_txn_id, amount_uzs)
  values (p_order, p_provider, p_outcome, p_txn, p_amount);
  perform private.audit(case when p_outcome = 'paid' then 'payments.paid' else 'payments.failed' end, 'order', p_order::text,
    jsonb_build_object('provider', p_provider, 'amount_uzs', p_amount, 'is_test', v_order.is_test));
  return p_outcome;
end;
$$;

-- Haqiqiy provayder javobi (Click/Payme webhook): server imzoni tekshirgandan keyin chaqiradi. Faqat service_role.
create function public.pj_payment_confirm(p_order uuid, p_provider text, p_provider_txn_id text, p_amount_uzs integer, p_outcome text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_provider is null or p_provider not in ('click', 'payme') then raise exception 'invalid' using errcode = '22023', hint = 'provider'; end if;
  return private.pj_apply_payment(p_order, p_provider, p_provider_txn_id, p_amount_uzs, p_outcome);
end;
$$;

-- Sinov to'lovi (pul yechilmaydi): faqat sinov rejimi yoqilgan bo'lsa, faqat buyurtma egasi uchun. Faqat service_role —
-- server foydalanuvchini o'z seansidan aniqlaydi va muhit sinov muhiti ekanini tekshiradi.
create function public.pj_test_payment_complete(p_order uuid, p_user uuid, p_outcome text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
begin
  if not (select s.payments_test_mode from private.pj_settings s) then
    raise exception 'test mode off' using errcode = 'PL002', hint = 'provider';
  end if;
  select * into v_order from public.pj_orders o where o.id = p_order;
  if not found or v_order.user_id is distinct from p_user or v_order.provider <> 'test' then
    raise exception 'not found' using errcode = 'PL001';
  end if;
  return private.pj_apply_payment(p_order, 'test', 'test-' || replace(gen_random_uuid()::text, '-', ''), v_order.amount_uzs, p_outcome);
end;
$$;

-- Pulni qaytarish (provayder qaytarganini tasdiqlagach): huquq bekor qilinadi. Faqat service_role.
create function public.pj_payment_refund(p_order uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.pj_orders;
begin
  select * into v_order from public.pj_orders o where o.id = p_order for update;
  if not found then raise exception 'not found' using errcode = 'PL001'; end if;
  if v_order.status <> 'paid' then raise exception 'not paid' using errcode = 'PL002', hint = 'status'; end if;
  update public.pj_orders o set status = 'refunded' where o.id = p_order;
  update public.pj_entitlements e set revoked_at = now() where e.order_id = p_order and e.revoked_at is null;
  insert into public.pj_payment_events (order_id, provider, event, provider_txn_id, amount_uzs)
  values (p_order, v_order.provider, 'refunded', v_order.provider_txn_id, v_order.amount_uzs);
  perform private.audit('payments.refunded', 'order', p_order::text, jsonb_build_object('is_test', v_order.is_test));
end;
$$;

-- Sinov rejimini yoqish/o'chirish: faqat service_role (lokal skript yoki sinov muhiti sozlamasi). Admin interfeysida yo'q.
create function public.pj_set_payment_test_mode(p_enabled boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_enabled is null then raise exception 'invalid' using errcode = '22023', hint = 'enabled'; end if;
  update private.pj_settings s set payments_test_mode = p_enabled, updated_at = now();
  perform private.audit('settings.payments_test_mode', 'settings', 'project_files', jsonb_build_object('enabled', p_enabled));
end;
$$;

-- Foydalanuvchining to'lov tarixi (o'z buyurtmalari) loyiha nomi bilan.
create function public.pj_my_orders()
returns table (
  id uuid, project_id uuid, project_title text, amount_uzs integer, currency text, provider text, is_test boolean,
  status text, created_at timestamptz, paid_at timestamptz, entitled boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.project_id,
    coalesce((select v.title from public.pj_versions v where v.project_id = o.project_id and v.version_no = p.published_version), p.title),
    o.amount_uzs, o.currency, o.provider, o.is_test, o.status, o.created_at, o.paid_at,
    exists (
      select 1 from public.pj_entitlements e where e.order_id = o.id and e.revoked_at is null
        and (not e.is_test or (select s.payments_test_mode from private.pj_settings s))
    )
  from public.pj_orders o
  join public.pj_projects p on p.id = o.project_id
  where o.user_id = (select auth.uid()) and private.is_active()
  order by o.created_at desc
  limit 200;
$$;

-- Admin to'lov statistikasi (`payments.read`): haqiqiy va sinov alohida; daromad faqat haqiqiy to'lovlardan.
create function public.pj_payment_overview() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.has_permission('payments.read', 'all') then jsonb_build_object(
    'price_uzs', (select s.download_price_uzs from private.pj_settings s),
    'test_mode', (select s.payments_test_mode from private.pj_settings s),
    'real', jsonb_build_object(
      'by_status', coalesce((select jsonb_object_agg(x.status, x.n) from (
        select o.status, count(*) as n from public.pj_orders o where not o.is_test group by o.status) x), '{}'::jsonb),
      'revenue_uzs', (select coalesce(sum(o.amount_uzs), 0) from public.pj_orders o where not o.is_test and o.status = 'paid'),
      'refunded_uzs', (select coalesce(sum(o.amount_uzs), 0) from public.pj_orders o where not o.is_test and o.status = 'refunded'),
      'buyers', (select count(distinct o.user_id) from public.pj_orders o where not o.is_test and o.status = 'paid'),
      'entitlements', (select count(*) from public.pj_entitlements e where not e.is_test and e.revoked_at is null)
    ),
    'test', jsonb_build_object(
      'by_status', coalesce((select jsonb_object_agg(x.status, x.n) from (
        select o.status, count(*) as n from public.pj_orders o where o.is_test group by o.status) x), '{}'::jsonb),
      'amount_uzs', (select coalesce(sum(o.amount_uzs), 0) from public.pj_orders o where o.is_test and o.status = 'paid'),
      'entitlements', (select count(*) from public.pj_entitlements e where e.is_test and e.revoked_at is null)
    ),
    'rejected_attempts', (select count(*) from public.pj_payment_events ev where ev.event = 'rejected'),
    'purchase_downloads', (select count(*) from public.pj_downloads d where d.access = 'purchase'),
    'top_projects', coalesce((select jsonb_agg(t order by t.purchases desc, t.title) from (
      select o.project_id as id, max(p.title) as title, count(*) as purchases
      from public.pj_orders o join public.pj_projects p on p.id = o.project_id
      where not o.is_test and o.status = 'paid' group by o.project_id order by count(*) desc limit 10) t), '[]'::jsonb)
  ) end;
$$;

-- Admin uchun so'nggi buyurtmalar ro'yxati (`payments.read`): xaridor ismi va loyiha nomi bilan.
create function public.pj_payment_orders(p_status text default null, p_test boolean default null)
returns table (
  id uuid, user_name text, project_id uuid, project_title text, amount_uzs integer, provider text, is_test boolean,
  status text, created_at timestamptz, paid_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, btrim(pr.first_name || ' ' || pr.last_name), o.project_id, p.title, o.amount_uzs, o.provider, o.is_test,
    o.status, o.created_at, o.paid_at
  from public.pj_orders o
  join public.profiles pr on pr.id = o.user_id
  join public.pj_projects p on p.id = o.project_id
  where private.has_permission('payments.read', 'all')
    and (p_status is null or o.status = p_status)
    and (p_test is null or o.is_test = p_test)
  order by o.created_at desc
  limit 200;
$$;

-- ---------------------------------------------------------------------------------------------
-- 17. Huquqlar: hamma funksiya avval yopiladi, keyin faqat kerakli rollarga ochiladi.
-- ---------------------------------------------------------------------------------------------
revoke all on function private.pj_kinds() from public;
revoke all on function private.pj_text_ok(text, integer, integer) from public;
revoke all on function private.pj_mime_for_ext(text) from public;
revoke all on function private.pj_can_moderate() from public;
revoke all on function private.pj_can_author() from public;
revoke all on function private.pj_is_member(uuid) from public;
revoke all on function private.pj_is_reviewer(uuid) from public;
revoke all on function private.pj_can_see(uuid) from public;
revoke all on function private.pj_can_see_version(uuid) from public;
revoke all on function private.pj_editable(text) from public;
revoke all on function private.pj_log(uuid, text, jsonb) from public;
revoke all on function private.pj_project_of_object(text) from public;
revoke all on function private.pj_can_read_object(text) from public;
revoke all on function private.pj_object_deletable(text) from public;
revoke all on function private.pj_is_involved(uuid, uuid) from public;
revoke all on function private.pj_downloadable_file(uuid) from public;
revoke all on function private.pj_entitlement(uuid) from public;
revoke all on function private.pj_apply_payment(uuid, text, text, integer, text) from public;
revoke all on function private.pj_orders_guard() from public;
revoke all on function private.pj_entitlements_guard() from public;

-- Siyosatlar ichida so'rov egasi nomidan bajariladiganlar.
grant execute on function private.pj_can_moderate() to authenticated;
grant execute on function private.pj_is_member(uuid) to authenticated;
grant execute on function private.pj_can_see(uuid) to authenticated;
grant execute on function private.pj_can_see_version(uuid) to authenticated;
grant execute on function private.pj_can_read_object(text) to authenticated;
grant execute on function private.pj_object_deletable(text) to authenticated;

revoke all on function public.pj_save_project(uuid, integer, text, text, text, text, boolean) from public;
revoke all on function public.pj_delete_project(uuid) from public;
revoke all on function public.pj_add_file(uuid, uuid, text, text) from public;
revoke all on function public.pj_can_upload(uuid) from public;
revoke all on function public.pj_register_upload(uuid, text, text, text, bigint) from public;
revoke all on function public.pj_remove_file(uuid) from public;
revoke all on function public.pj_invite_member(uuid, text) from public;
revoke all on function public.pj_respond_invitation(uuid, boolean) from public;
revoke all on function public.pj_leave_project(uuid) from public;
revoke all on function public.pj_remove_member(uuid, uuid) from public;
revoke all on function public.pj_set_contribution(uuid, text) from public;
revoke all on function public.pj_give_consent(uuid) from public;
revoke all on function public.pj_submit_project(uuid, integer, text) from public;
revoke all on function public.pj_withdraw_submission(uuid) from public;
revoke all on function public.pj_decide_version(uuid, text, text) from public;
revoke all on function public.pj_set_listing(uuid, boolean) from public;
revoke all on function public.pj_evaluate(uuid, text, text, date) from public;
revoke all on function public.pj_people(uuid) from public;
revoke all on function public.pj_catalog(text, text) from public;
revoke all on function public.pj_catalog_project(uuid) from public;
revoke all on function public.pj_file_for_download(uuid) from public;
revoke all on function public.pj_save_competition(uuid, integer, text, text, text[], date, date) from public;
revoke all on function public.pj_set_competition_status(uuid, text) from public;
revoke all on function public.pj_enter_competition(uuid, uuid) from public;
revoke all on function public.pj_withdraw_entry(uuid) from public;
revoke all on function public.pj_set_entry_result(uuid, smallint, text) from public;
revoke all on function public.pj_competition_entries_list(uuid) from public;
revoke all on function public.pj_settings() from public;
revoke all on function public.pj_set_settings(boolean, bigint, integer, text) from public;
revoke all on function public.pj_admin_overview() from public;
revoke all on function public.pj_admin_projects(text, text, text) from public;
revoke all on function public.pj_history(uuid) from public;
revoke all on function public.pj_create_order(uuid, text, text) from public;
revoke all on function public.pj_cancel_order(uuid) from public;
revoke all on function public.pj_payment_confirm(uuid, text, text, integer, text) from public;
revoke all on function public.pj_test_payment_complete(uuid, uuid, text) from public;
revoke all on function public.pj_payment_refund(uuid) from public;
revoke all on function public.pj_set_payment_test_mode(boolean) from public;
revoke all on function public.pj_my_orders() from public;
revoke all on function public.pj_payment_overview() from public;
revoke all on function public.pj_payment_orders(text, boolean) from public;

grant execute on function public.pj_save_project(uuid, integer, text, text, text, text, boolean) to authenticated;
grant execute on function public.pj_delete_project(uuid) to authenticated;
grant execute on function public.pj_add_file(uuid, uuid, text, text) to authenticated;
grant execute on function public.pj_can_upload(uuid) to authenticated;
grant execute on function public.pj_remove_file(uuid) to authenticated;
grant execute on function public.pj_invite_member(uuid, text) to authenticated;
grant execute on function public.pj_respond_invitation(uuid, boolean) to authenticated;
grant execute on function public.pj_leave_project(uuid) to authenticated;
grant execute on function public.pj_remove_member(uuid, uuid) to authenticated;
grant execute on function public.pj_set_contribution(uuid, text) to authenticated;
grant execute on function public.pj_give_consent(uuid) to authenticated;
grant execute on function public.pj_submit_project(uuid, integer, text) to authenticated;
grant execute on function public.pj_withdraw_submission(uuid) to authenticated;
grant execute on function public.pj_decide_version(uuid, text, text) to authenticated;
grant execute on function public.pj_set_listing(uuid, boolean) to authenticated;
grant execute on function public.pj_evaluate(uuid, text, text, date) to authenticated;
grant execute on function public.pj_people(uuid) to authenticated;
grant execute on function public.pj_catalog(text, text) to authenticated;
grant execute on function public.pj_catalog_project(uuid) to authenticated;
grant execute on function public.pj_file_for_download(uuid) to authenticated;
grant execute on function public.pj_save_competition(uuid, integer, text, text, text[], date, date) to authenticated;
grant execute on function public.pj_set_competition_status(uuid, text) to authenticated;
grant execute on function public.pj_enter_competition(uuid, uuid) to authenticated;
grant execute on function public.pj_withdraw_entry(uuid) to authenticated;
grant execute on function public.pj_set_entry_result(uuid, smallint, text) to authenticated;
grant execute on function public.pj_competition_entries_list(uuid) to authenticated;
grant execute on function public.pj_settings() to authenticated;
grant execute on function public.pj_set_settings(boolean, bigint, integer, text) to authenticated;
grant execute on function public.pj_admin_overview() to authenticated;
grant execute on function public.pj_admin_projects(text, text, text) to authenticated;
grant execute on function public.pj_history(uuid) to authenticated;
grant execute on function public.pj_create_order(uuid, text, text) to authenticated;
grant execute on function public.pj_cancel_order(uuid) to authenticated;
grant execute on function public.pj_my_orders() to authenticated;
grant execute on function public.pj_payment_overview() to authenticated;
grant execute on function public.pj_payment_orders(text, boolean) to authenticated;
-- To'lovni tasdiqlash, sinov to'lovi, qaytarish va sinov rejimi — faqat server (maxfiy kalit), foydalanuvchi tokeni bilan emas.
grant execute on function public.pj_payment_confirm(uuid, text, text, integer, text) to service_role;
grant execute on function public.pj_test_payment_complete(uuid, uuid, text) to service_role;
grant execute on function public.pj_payment_refund(uuid) to service_role;
grant execute on function public.pj_set_payment_test_mode(boolean) to service_role;
-- Yuklashni qayd etish — faqat server (fayl imzosi, o'lchami va xeshi serverda tekshirilgandan keyin).
grant execute on function public.pj_register_upload(uuid, text, text, text, bigint) to service_role;
