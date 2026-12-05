-- Ichki chat migratsiyasini orqaga qaytarish: 20261207100000_internal_chat.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261207100000_internal_chat.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261207100000'"
--
-- Ta'siri: barcha suhbatlar, xabarlar, fayl yozuvlari va o'qilganlik belgilari o'chadi. Qaytarib bo'lmaydi: avval zaxira
-- oling. Audit jurnalidagi yozuvlar qoladi. `chat-files` bucket'ida fayl bo'lsa skript to'xtaydi: avval Storage API orqali.
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'chat-files') then
    raise exception 'chat-files bucket is not empty: remove files through the Storage API first';
  end if;
end;
$$;

set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'chat-files';
reset storage.allow_delete_query;

drop function if exists public.ch_threads_list(text, integer, integer);
drop function if exists public.ch_hidden_messages(uuid, integer);
drop function if exists public.ch_file_for_download(uuid);
drop function if exists public.ch_attach_file(uuid, text, text, text, text, bigint, uuid, text);
drop function if exists public.ch_can_upload(uuid, bigint);
drop function if exists public.ch_unread_count();
drop function if exists public.ch_hide_message(uuid, text);
drop function if exists public.ch_set_status(uuid, text);
drop function if exists public.ch_mark_read(uuid);
drop function if exists public.ch_send(uuid, text, uuid);
drop function if exists public.ch_start_thread(text, text, uuid, uuid);
drop function if exists private.ch_insert_message(uuid, uuid, text, uuid, uuid);
drop function if exists private.ch_check_rate();
drop function if exists private.ch_thread_of_object(text);
drop function if exists private.ch_file_name_ok(text);

drop table if exists public.ch_reads;
-- ch_messages/ch_files siyosatlari jadval bilan birga o'chadi; ulardan keyin yordamchi funksiya.
drop table if exists public.ch_messages;
drop table if exists public.ch_files;
drop table if exists private.ch_uploads;
drop table if exists public.ch_threads;
drop function if exists private.ch_file_hidden(uuid);
drop function if exists private.is_active_mfa();

drop function if exists private.ch_can_read(uuid);
drop function if exists private.ch_is_admin();
