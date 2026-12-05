-- L-2 (Loyihalar) migratsiyasini orqaga qaytarish: 20261205130000_project_learning.sql (egasining ruxsati bilan, qo'lda).
-- Bu fayl migratsiyalar papkasida emas: Supabase CLI uni avtomatik qo'llamaydi.
--
--   docker exec -i <db konteyner> psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261205130000_project_learning.down.sql
--   docker exec <db konteyner> psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261205130000'"
--
-- Ta'siri: L-2 modulining BARCHA ma'lumotlari o'chadi — loyihalar, versiyalar, fayl yozuvlari, tarix, tanlovlar,
-- buyurtmalar, to'lov tranzaksiyalari va yuklab olish huquqlari. Qaytarib bo'lmaydi: avval zaxira nusxa oling (pg_dump).
-- To'lov yozuvlari moliyaviy hisobot uchun kerak bo'lishi mumkin — haqiqiy to'lov bo'lgan bazada qaytarishdan oldin
-- buyurtmalarni alohida eksport qiling. Audit jurnalidagi yozuvlar qoladi.
--
-- `project-files` bucket'ida fayl bo'lsa skript to'xtaydi: fayllarni avval Storage API orqali o'chiring
-- (to'g'ridan-to'g'ri SQL bilan o'chirish Storage'dagi fayllarni yetim qoldiradi).
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'project-files') then
    raise exception 'project-files bucket is not empty: remove files through the Storage API first';
  end if;
end;
$$;

-- Oldingi qoralama (sinov stekida qo'llangan) foydalanuvchi nomidan yozish siyosati — bo'lsa o'chiriladi.
drop policy if exists project_files_insert on storage.objects;
drop policy if exists project_files_select on storage.objects;
drop policy if exists project_files_delete on storage.objects;

set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'project-files';
reset storage.allow_delete_query;

drop function if exists public.pj_save_project(uuid, integer, text, text, text, text, boolean);
drop function if exists public.pj_delete_project(uuid);
drop function if exists public.pj_add_file(uuid, uuid, text, text);
drop function if exists public.pj_register_upload(uuid, text, text, text, bigint);
drop function if exists public.pj_can_upload(uuid);
drop function if exists public.pj_remove_file(uuid);
drop function if exists public.pj_invite_member(uuid, text);
drop function if exists public.pj_respond_invitation(uuid, boolean);
drop function if exists public.pj_leave_project(uuid);
drop function if exists public.pj_remove_member(uuid, uuid);
drop function if exists public.pj_set_contribution(uuid, text);
drop function if exists public.pj_give_consent(uuid);
drop function if exists public.pj_submit_project(uuid, integer, text);
drop function if exists public.pj_withdraw_submission(uuid);
drop function if exists public.pj_decide_version(uuid, text, text);
drop function if exists public.pj_set_listing(uuid, boolean);
drop function if exists public.pj_evaluate(uuid, text, text, date);
drop function if exists public.pj_people(uuid);
drop function if exists public.pj_catalog(text, text);
drop function if exists public.pj_catalog_project(uuid);
drop function if exists public.pj_file_for_download(uuid);
drop function if exists public.pj_save_competition(uuid, integer, text, text, text[], date, date);
drop function if exists public.pj_set_competition_status(uuid, text);
drop function if exists public.pj_enter_competition(uuid, uuid);
drop function if exists public.pj_withdraw_entry(uuid);
drop function if exists public.pj_set_entry_result(uuid, smallint, text);
drop function if exists public.pj_competition_entries_list(uuid);
drop function if exists public.pj_settings();
drop function if exists public.pj_set_settings(boolean, bigint, integer, text);
drop function if exists public.pj_admin_overview();
drop function if exists public.pj_admin_projects(text, text, text);
drop function if exists public.pj_history(uuid);
drop function if exists public.pj_create_order(uuid, text, text);
drop function if exists public.pj_cancel_order(uuid);
drop function if exists public.pj_payment_confirm(uuid, text, text, integer, text);
drop function if exists public.pj_test_payment_complete(uuid, uuid, text);
drop function if exists public.pj_payment_refund(uuid);
drop function if exists public.pj_set_payment_test_mode(boolean);
drop function if exists public.pj_my_orders();
drop function if exists public.pj_payment_overview();
drop function if exists public.pj_payment_orders(text, boolean);

drop table if exists public.pj_entitlements;
drop table if exists public.pj_payment_events;
drop table if exists public.pj_orders;
drop table if exists public.pj_competition_entries;
drop table if exists public.pj_competitions;
drop table if exists public.pj_downloads;
drop table if exists public.pj_events;
drop table if exists public.pj_evaluations;
drop table if exists public.pj_version_authors;
drop table if exists public.pj_version_files;
drop table if exists public.pj_versions;
drop table if exists public.pj_files;
drop table if exists public.pj_license_consents;
drop table if exists public.pj_members;
drop table if exists public.pj_projects;

drop function if exists private.pj_kinds();
drop function if exists private.pj_text_ok(text, integer, integer);
drop function if exists private.pj_mime_for_ext(text);
drop function if exists private.pj_can_moderate();
drop function if exists private.pj_can_author();
drop function if exists private.pj_is_member(uuid);
drop function if exists private.pj_is_reviewer(uuid);
drop function if exists private.pj_can_see(uuid);
drop function if exists private.pj_can_see_version(uuid);
drop function if exists private.pj_is_involved(uuid, uuid);
drop function if exists private.pj_editable(text);
drop function if exists private.pj_log(uuid, text, jsonb);
drop function if exists private.pj_versions_guard();
drop function if exists private.pj_files_guard();
drop function if exists private.pj_orders_guard();
drop function if exists private.pj_entitlements_guard();
drop function if exists private.pj_downloadable_file(uuid);
drop function if exists private.pj_entitlement(uuid);
drop function if exists private.pj_project_of_object(text);
drop function if exists private.pj_can_upload_object(text);
drop function if exists private.pj_can_read_object(text);
drop function if exists private.pj_object_deletable(text);
drop function if exists private.pj_apply_payment(uuid, text, text, integer, text);
drop table if exists private.pj_uploads;
drop table if exists private.pj_settings;
