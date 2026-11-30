-- PostgreSQL 18 dan past versiyalar uchun uuidv7() (docs/DECISIONS.md D-38).
-- Bu fayl faqat tools/ci/supabase-probe.sh uchun: yondashuv Supabase PostgreSQL'ida ishlashini
-- tekshiradi. Haqiqiy funksiya M2 da supabase/migrations/ ichidagi migratsiyaga kiradi.
--
-- RFC 9562 bo'yicha 7-versiya: 48 bit Unix vaqti (millisekund), 4 bit versiya, 2 bit variant,
-- qolgani tasodifiy. Tasodifiy v4 UUID olinadi, dastlabki 6 bayti vaqt bilan almashtiriladi va
-- versiya bitlari 0100 dan 0111 ga o'tkaziladi (52- va 53-bitlar yoqiladi).
--
-- PostgreSQL 18 dagi o'rnatilgan uuidv7() dan farqi: bir millisekund ichida yaratilgan qiymatlar
-- o'zaro tartiblanishi kafolatlanmaydi (o'rnatilgan funksiya millisekunddan mayda vaqtni ham yozadi).
create or replace function public.uuidv7() returns uuid
language sql
volatile
parallel safe
as $$
  select encode(
    set_bit(
      set_bit(
        overlay(
          uuid_send(gen_random_uuid())
          placing substring(int8send(floor(extract(epoch from clock_timestamp()) * 1000)::bigint) from 3)
          from 1 for 6
        ),
        52, 1
      ),
      53, 1
    ),
    'hex'
  )::uuid;
$$;
