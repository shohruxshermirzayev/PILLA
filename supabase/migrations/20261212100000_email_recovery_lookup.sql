-- Email orqali parolni tiklash: havoladagi token qaysi hisobga tegishli ekanini (username) ishlatmasdan bilish.
--
-- Tiklash tokenlari 20261130190000_email_tokens.sql da (issue_email_recovery, consume_email_recovery). Veb server yangi
-- parolni tokenni ishlatishdan OLDIN tekshiradi: parol username'ni o'z ichiga olmasligi kerak (validatePassword). Aks
-- holda zaif parol tokenni yoqib yuborardi va foydalanuvchi yangi xat so'rashga majbur bo'lardi (recover.ts dagidek qoida).
--
-- Funksiya faqat amal qiladigan (eskirmagan, ishlatilmagan, bekor qilinmagan, email hanuz tasdiqlangan) token uchun
-- username qaytaradi, aks holda null. Tokenning o'zi saqlanmaydi, faqat xeshi solishtiriladi. Faqat server (service_role).
--
-- Orqaga qaytarish: supabase/rollback/20261212100000_email_recovery_lookup.down.sql.

create function public.email_recovery_username(p_token text) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  return (
    select p.username
    from private.email_tokens t
    join public.profiles p on p.id = t.user_id
    where t.token_hash = private.email_token_hash(p_token)
      and t.purpose = 'recover' and t.used_at is null and t.revoked_at is null and t.expires_at > now()
      and p.email = t.email and p.email_verified_at is not null
      and p.status in ('active', 'pending', 'info_requested')
  );
end;
$$;

comment on function public.email_recovery_username(text) is
  'Email tiklash tokeni amal qilsa — hisob username''i (tokenni ishlatmaydi), aks holda null. Faqat server uchun.';

revoke all on function public.email_recovery_username(text) from public;
grant execute on function public.email_recovery_username(text) to service_role;
