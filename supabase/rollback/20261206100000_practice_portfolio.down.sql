-- A (Amaliyot) migratsiyasini orqaga qaytarish: 20261206100000_practice_portfolio.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261206100000_practice_portfolio.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261206100000'"
--
-- Ta'siri: A modulining BARCHA ma'lumotlari o'chadi — davrlar, joylar, biriktirishlar, kundaliklar, darslar, topshiriqlar
-- va javoblar, fayl yozuvlari, izohlar, portfolio, hisobot versiyalari, mezonlar, baholar va tarix. Qaytarib bo'lmaydi:
-- avval zaxira nusxa oling (pg_dump). Audit jurnalidagi yozuvlar qoladi. `school_evaluations` va `practice-documents`
-- (A moduliga oldindan tegishli, boshqa migratsiyada) bu skriptda o'zgarmaydi.
--
-- `practice-files` bucket'ida fayl bo'lsa skript to'xtaydi: fayllarni avval Storage API orqali o'chiring
-- (to'g'ridan-to'g'ri SQL bilan o'chirish Storage'dagi fayllarni yetim qoldiradi).
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'practice-files') then
    raise exception 'practice-files bucket is not empty: remove files through the Storage API first';
  end if;
end;
$$;

drop policy if exists practice_files_select on storage.objects;
drop policy if exists practice_files_delete on storage.objects;

set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'practice-files';
reset storage.allow_delete_query;

-- Jadval qator turini qaytaradigan funksiya jadvaldan oldin o'chiriladi (tur bog'liqligi).
drop function if exists private.pp_require_writer(uuid);

-- Jadvallar (bog'liqlik tartibida). Triggerlar jadval bilan birga o'chadi.
drop table if exists public.pp_ai_feedback;
drop table if exists public.pp_events;
drop table if exists public.pp_assessments;
drop table if exists public.pp_rubrics;
drop table if exists public.pp_report_versions;
drop table if exists public.pp_reports;
drop table if exists public.pp_portfolio_items;
drop table if exists public.pp_comments;
drop table if exists public.pp_attachments;
drop table if exists public.pp_files;
drop table if exists public.pp_submissions;
drop table if exists public.pp_tasks;
drop table if exists public.pp_lessons;
drop table if exists public.pp_entries;
drop table if exists public.pp_enrollments;
drop table if exists public.pp_periods;
drop table if exists public.pp_places;
drop table if exists private.pp_uploads;
drop table if exists private.pp_settings;

-- Funksiyalar: `pp_` prefiksi faqat A moduliga tegishli (boshqa modullarda yo'q — rollback testi tekshiradi).
do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.proname like 'pp\_%'
  loop
    execute format('drop function %s', v_fn);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
