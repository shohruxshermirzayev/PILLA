-- Orqaga qaytarish: 20261202100000_pedagogical_observation.sql va 20261202100100_po_seed_content.sql
-- (egasining ruxsati bilan, qo'lda). Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261202100000_pedagogical_observation.down.sql
--   docker exec supabase_db_pilla psql -U postgres -c "delete from supabase_migrations.schema_migrations where version in ('20261202100000', '20261202100100')"
--
-- Ta'siri: P modulining BARCHA ma'lumotlari o'chadi — darslar, kuzatuvlar, qaydlar, topshirishlar, baholar, xarita va
-- rubrika versiyalari. Qaytarib bo'lmaydi: avval zaxira nusxa oling (pg_dump). Audit jurnalidagi yozuvlar qoladi.
-- `observation-media` bucket'ida fayl bo'lsa skript to'xtaydi: fayllarni avval Storage API orqali o'chiring
-- (Storage jadvalidan SQL bilan o'chirish faylning o'zini qoldiradi).

do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'observation-media') then
    raise exception 'observation-media bucket is not empty: remove files through the Storage API first';
  end if;
end;
$$;

drop policy if exists po_media_insert on storage.objects;
drop policy if exists po_media_select on storage.objects;
drop policy if exists po_media_delete on storage.objects;
-- Bucket bo'sh (yuqorida tekshirildi): Storage himoyasi faqat shu tranzaksiya uchun ochiladi.
set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'observation-media';
reset storage.allow_delete_query;

-- Ochiq funksiyalar (ilova chaqiradiganlar).
drop function public.po_record_media_cleanup(text[]);
drop function public.po_media_orphans(integer);
drop function public.po_statistics();
drop function public.po_review_queue(text, timestamptz, uuid, integer);
drop function public.po_review_counts();
drop function public.po_submission_student(uuid);
drop function public.po_review_submission(uuid, jsonb, text, text, text, text);
drop function public.po_observation_missing(uuid);
drop function public.po_submit_observation(uuid);
drop function public.po_delete_note(uuid);
drop function public.po_update_note(uuid, integer, text, text);
drop function public.po_add_note(uuid, integer, text, text);
drop function public.po_save_position(uuid, integer);
drop function public.po_save_observation(uuid, jsonb, integer, integer);
drop function public.po_start_observation(uuid);
drop function public.po_set_lesson_status(uuid, text);
drop function public.po_set_lesson_minors(uuid, boolean);
drop function public.po_set_lesson_consent(uuid, boolean);
drop function public.po_attach_lesson_media(uuid, text, text, bigint, integer);
drop function public.po_save_lesson(uuid, text, text, integer, text, text, text, text, text, uuid, uuid, integer);
drop function public.po_set_rubric_status(uuid, text, text);
drop function public.po_set_map_status(uuid, text, text);
drop function public.po_update_rubric_draft(uuid, jsonb, jsonb);
drop function public.po_create_rubric_version(text, jsonb, jsonb);
drop function public.po_update_map_draft(uuid, jsonb, jsonb);
drop function public.po_create_map_version(text, jsonb, jsonb);

-- Jadval turini qaytaradigan yordamchi — jadvaldan oldin.
drop function private.po_own_editable_observation;

-- Jadvallar (siyosatlar, triggerlar va indekslar bilan birga). Bog'liqlik tartibida.
drop table public.po_reviews;
drop table public.po_submissions;
drop table public.po_notes;
drop table public.po_observations;
drop table public.po_lessons;
drop table public.po_rubrics;
drop table public.po_maps;

-- Ichki yordamchi funksiyalar (nomi yagona — argumentlarsiz).
drop function private.po_missing_sections;
drop function private.po_valid_section;
drop function private.po_media_deletable;
drop function private.po_media_writable;
drop function private.po_media_readable;
drop function private.po_storage_download;
drop function private.po_media_lesson;
drop function private.po_archived_lesson_visible;
drop function private.po_rubric_in_readable_submission;
drop function private.po_map_in_readable_submission;
drop function private.po_can_read_observation;
drop function private.po_map_valid;
drop function private.po_rubric_valid;
drop function private.po_text_ok;
drop function private.po_can_review;
drop function private.po_can_edit;
drop function private.po_can_manage;
drop function private.po_is_module_expert;
