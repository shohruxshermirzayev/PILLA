-- 20261210110000_linguistic_media qaytarish. Storage'dagi fayllar shu yerda o'chirilmaydi (SQL orqali Storage obyektini
-- o'chirish tavsiya etilmaydi): materiallar bo'lsa qaytarish to'xtaydi — avval ularni ilova orqali o'chiring.
do $$
begin
  if exists (select 1 from public.lg_media) or exists (select 1 from storage.objects where bucket_id = 'lg-media') then
    raise exception 'lg_media bo''sh emas: avval materiallarni ilova orqali o''chiring';
  end if;
end;
$$;

drop trigger lg_lectures_media_guard on public.lg_lectures;
drop function private.lg_lecture_media_guard();
drop function public.lg_delete_media(uuid);
drop function public.lg_update_media(uuid, text, text);
drop function public.lg_attach_media(text, text, text, text, text, bigint);
drop function public.lg_media_reserve(uuid, text, bigint);
drop function private.lg_media_changed(uuid);
drop function private.lg_media_lecture_open(uuid);
drop function private.lg_media_mime(text);
drop table private.lg_media_uploads;
drop table public.lg_media;
set local storage.allow_delete_query = 'true';
delete from storage.buckets where id = 'lg-media';
reset storage.allow_delete_query;
