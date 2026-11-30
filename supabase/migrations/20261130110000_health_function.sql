-- Salomatlik tekshiruvi uchun funksiya (docs/M5_REPORT.md).
--
-- Veb-server `/api/health` manzilida shu funksiyani REST API orqali chaqiradi: javob kelsa, API shlyuzi,
-- REST xizmati va baza ishlayapti. Funksiya hech qanday ma'lumot o'qimaydi va doim bir xil qiymat qaytaradi,
-- shuning uchun anonim so'rovga ham ochiq — bu API orqali anonim chaqiriladigan yagona narsa.

create function public.health() returns text
language sql
stable
set search_path = ''
as $$
  select 'ok'::text;
$$;

comment on function public.health() is 'Salomatlik tekshiruvi: doim ''ok'' qaytaradi. Ma''lumot o''qimaydi.';

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated, service_role;
