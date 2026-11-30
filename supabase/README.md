# supabase/ — baza va lokal Supabase muhiti

PILLA 2-versiyasining ma'lumot qatlami (D-26, D-29). Bu papka baza sxemasining yagona manbai.

| Narsa | Joyi |
|---|---|
| Lokal va CI muhiti sozlamasi | [config.jsonc](config.jsonc) |
| SQL migratsiyalar | [migrations/](migrations) |
| Baza testlari (Vitest) | [tests/](tests) |
| Test yordamchilari va Supabase o'rnini bosuvchi | [tests/support/](tests/support) |

## Lokal ishga tushirish

Talab: Docker (masalan, Colima) va Supabase CLI **3.4.0** (CI'dagi bilan bir xil versiya: [.github/actions/setup-supabase-cli](../.github/actions/setup-supabase-cli/action.yml)).

```bash
colima start                      # Docker serveri
supabase start                    # birinchi marta tasvirlarni yuklaydi
supabase status                   # manzillar va lokal kalitlar
node tools/ci/supabase-stack-check.mjs   # sozlamalar amal qilishini tekshiradi
supabase db reset                 # bazani migratsiyalardan qayta yaratadi
supabase stop                     # to'xtatish (ma'lumot saqlanadi); --no-backup bilan o'chiriladi
```

Yengilroq variant (boshqaruv panelisiz): `supabase start -x studio,imgproxy,postgres-meta`.

| Xizmat | Manzil |
|---|---|
| API (Auth, REST, Storage, Realtime) | http://127.0.0.1:54321 |
| PostgreSQL | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Boshqaruv paneli (Studio) | http://127.0.0.1:54323 |
| Pochta tutqich (xatlar haqiqatan yuborilmaydi) | http://127.0.0.1:54324 |

`supabase status` ko'rsatadigan kalitlar faqat lokal muhit uchun; ular maxfiy emas, lekin ishchi serverda hech qachon ishlatilmaydi. Ishchi server kalitlari repozitoriyga yozilmaydi.

Supabase CLI foydalanish statistikasini tashqi xizmatga yuboradi. Loyihada bu o'chiriladi (D-21): bir marta `supabase telemetry disable` bajaring.

## Testlar

Bitta test to'plami ikki muhitda yuradi (D-32). Har bir test tranzaksiya ichida ishlaydi va oxirida bekor qilinadi, shuning uchun bazada iz qolmaydi.

```bash
pnpm --filter @pilla/shared build      # testlar umumiy paketdagi rollar ro'yxatini ishlatadi

# 1. Tez yo'l: jarayon ichidagi PostgreSQL (PGlite). Docker kerak emas.
pnpm --filter @pilla/supabase test

# 2. To'liq yo'l: ishlab turgan Supabase (supabase start yoki supabase db reset dan keyin).
SUPABASE_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres pnpm --filter @pilla/supabase test

# 3. To'liq yo'l + REST API orqali haqiqiy tokenlar bilan rol testlari (tests/api).
eval "$(supabase status -o env 2> /dev/null | sed 's/^/export /')"
SUPABASE_DB_URL="$DB_URL" SUPABASE_API_URL="$API_URL" SUPABASE_PUBLISHABLE_KEY="$PUBLISHABLE_KEY" SUPABASE_SECRET_KEY="$SECRET_KEY" \
  pnpm --filter @pilla/supabase test
```

Tez yo'lda Supabase yo'q; uning kerakli qismi (API rollari, `auth` sxemasi, `auth.uid()`) [tests/support/supabase-shim.sql](tests/support/supabase-shim.sql) bilan almashtiriladi. Bu almashtirish haqiqiy muhitga mosligi `tests/environment.test.ts` da tekshiriladi. Ba'zi narsalar faqat haqiqiy Supabase'da ko'rinadi (masalan, standart huquqlar), shuning uchun CI har doim ikkala yo'lni yuritadi.

Yangi migratsiya: `migrations/<YYYYMMDDHHMMSS>_<nom>.sql` faylini yarating, test yozing, ikkala yo'lda tekshiring.

## Qoidalar

1. **Ochiq ro'yxatdan o'tish o'chiq.** Hisobni faqat server yaratadi; Admin tasdiqlamaguncha hisob hech qanday ma'lumot ko'rmaydi (D-31).
2. **Har bir jadvalda RLS yoqiladi** va API rollariga aniq `GRANT` beriladi. Yangi jadval avtomatik ochilmaydi (`auto_expose_new_tables: false` va birinchi migratsiya, D-30); test ortiqcha huquq yo'qligini har bir jadval uchun tekshiradi.
3. **API orqali faqat `public` sxemasi ochiladi.** Yordamchi funksiyalar va maxfiy jadvallar `private` sxemasida, tadqiqot ma'lumoti `research` sxemasida.
4. **Qo'llangan migratsiya fayli tahrirlanmaydi:** tuzatish yangi migratsiya bilan kiritiladi.
5. **Maxfiy qiymat bu papkaga yozilmaydi.** Kerak bo'lsa sozlamada `env(NOM)` ishlatiladi.
6. PostgreSQL versiyasi 17: o'rnatilgan `uuidv7()` yo'q, `private.uuidv7()` ishlatiladi (D-38). `updated_at` ni `private.set_updated_at()` triggeri yuritadi (D-39). Faqat qo'shiladigan jadvalga `private.forbid_mutation()` uchun ikki trigger ulanadi (namuna: `audit_logs`).
7. Yangi enum qiymati alohida migratsiyada qo'shiladi: PostgreSQL uni qo'shilgan tranzaksiya ichida ishlatishga ruxsat bermaydi.
8. **Siyosatlar `private.is_active()` va `private.has_permission(ruxsat, qamrov)` ga tayanadi** (faol hisob, faol rol, kerak bo'lsa TOTP'dan o'tgan seans). Yangi jadval uchun: RLS yoqing → kerakli eng kam `GRANT` → siyosat → `tests/rls-defaults.test.ts` dagi huquqlar ro'yxatini yangilang → rol testini yozing.
9. **Imtiyozli yozish (holat, rol, audit) ustun huquqi bilan ochilmaydi:** foydalanuvchi o'z qatorini o'zgartira olgani uchun bunday huquq o'zini faollashtirish yo'lini ochadi. Bunday amallar alohida funksiya orqali, ruxsat tekshiruvi va audit bilan qo'shiladi.
