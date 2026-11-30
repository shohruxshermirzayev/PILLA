-- PILLA 2-versiya: yordamchi sxema va funksiyalar.
--
-- `private` sxemasi API orqali ochilmaydi (supabase/config.jsonc: api.schemas faqat `public`).
-- Unda yordamchi funksiyalar va keyinchalik maxfiy jadvallar turadi (docs/DATABASE_SCHEMA.md §2).

create schema if not exists private;

comment on schema private is 'Yordamchi funksiyalar va maxfiy jadvallar. API orqali ochilmaydi.';

-- ---------------------------------------------------------------------------------------------
-- uuidv7(): vaqt bo'yicha tartiblangan identifikator (D-38).
--
-- Supabase PostgreSQL 17 da o'rnatilgan uuidv7() yo'q (docs/M0_REPORT.md §2). Ustunlar bu funksiyani
-- sxema nomi bilan (`private.uuidv7()`) chaqiradi: PostgreSQL 18+ da ham aynan shu funksiya ishlaydi,
-- natija muhitdan muhitga farq qilmaydi.
--
-- RFC 9562 bo'yicha 7-versiya: 48 bit Unix vaqti (millisekund), 4 bit versiya, 2 bit variant,
-- qolgani tasodifiy. Tasodifiy v4 UUID olinadi, dastlabki 6 bayti vaqt bilan almashtiriladi va
-- versiya bitlari 0100 dan 0111 ga o'tkaziladi (52- va 53-bitlar yoqiladi).
-- Cheklov: bir millisekund ichida yaratilgan qiymatlarning o'zaro tartibi kafolatlanmaydi.
-- ---------------------------------------------------------------------------------------------
create function private.uuidv7() returns uuid
language sql
volatile
parallel safe
set search_path = ''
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

comment on function private.uuidv7() is 'Vaqt bo''yicha tartiblangan UUID (7-versiya, RFC 9562). D-38.';

-- ---------------------------------------------------------------------------------------------
-- set_updated_at(): `updated_at` ustunini baza soati bilan yuritadi (D-39).
--
-- Ilova yuborgan qiymat hisobga olinmaydi: vaqt manbai doim baza. Eski sxemada yangilanish vaqti
-- ilova soatidan olinardi va soatlar farq qilganda orqaga ketardi (K-07).
-- ---------------------------------------------------------------------------------------------
create function private.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

comment on function private.set_updated_at() is 'BEFORE UPDATE triggeri: updated_at = now(). D-39.';

-- ---------------------------------------------------------------------------------------------
-- forbid_mutation(): faqat qo'shiladigan jadvallar himoyasi (docs/DATABASE_SCHEMA.md §1).
--
-- Funksiya umumiy: har bir faqat qo'shiladigan jadval (audit_logs, keyinchalik security_events,
-- attempt_answers, payment_transactions, downloads, agent_messages, ai_usage) unga ikki trigger ulaydi:
-- UPDATE/DELETE uchun va TRUNCATE uchun.
-- ---------------------------------------------------------------------------------------------
create function private.forbid_mutation() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append-only table "%": % is not allowed', tg_table_name, tg_op
    using errcode = 'restrict_violation';
end;
$$;

comment on function private.forbid_mutation() is 'Faqat qo''shiladigan jadvallarda UPDATE, DELETE va TRUNCATE ni taqiqlaydi.';
