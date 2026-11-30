-- API rollari yangi obyektlarga hech qanday huquqni avtomatik olmaydi (D-30).
--
-- Supabase `public` sxemasida yaratilgan har bir jadvalga API rollari (anon, authenticated,
-- service_role) uchun standart huquqlar beradi. `auto_expose_new_tables: false` sozlamasi
-- (supabase/config.jsonc) ulardan faqat o'qish va yozishni olib tashlaydi; TRUNCATE, REFERENCES,
-- TRIGGER va MAINTAIN qoladi. TRUNCATE huquqi RLS'ga bo'ysunmaydi: bu huquqqa ega rol jadvalni
-- to'liq tozalay oladi (docs/M2_REPORT.md, K-11).
--
-- Shu sababli standart huquqlar bu yerda to'liq olib tashlanadi. Bundan keyin har bir jadval,
-- ketma-ketlik va funksiyaga kerakli huquq migratsiyada aniq GRANT bilan beriladi; test
-- (supabase/tests/rls-defaults.test.ts) ortiqcha huquq yo'qligini har bir jadval uchun tekshiradi.
--
-- Bu migratsiya birinchi bo'lib qo'llanadi: undan keyin yaratilgan obyektlar toza holatda tug'iladi.

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;
