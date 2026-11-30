# supabase/ — baza va lokal Supabase muhiti

PILLA 2-versiyasining ma'lumot qatlami (D-26, D-29). Bu papka baza sxemasining yagona manbai.

| Narsa | Joyi |
|---|---|
| Lokal va CI muhiti sozlamasi | [config.jsonc](config.jsonc) |
| SQL migratsiyalar | `migrations/` (M2 dan boshlab) |
| SQL va RLS testlari | `tests/` (M2–M4) |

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

## Qoidalar

1. **Ochiq ro'yxatdan o'tish o'chiq.** Hisobni faqat server yaratadi; Admin tasdiqlamaguncha hisob hech qanday ma'lumot ko'rmaydi (D-31).
2. **Har bir jadvalda RLS yoqiladi** va API rollariga aniq `GRANT` beriladi. Yangi jadval avtomatik ochilmaydi (`auto_expose_new_tables: false`, D-30).
3. **API orqali faqat `public` sxemasi ochiladi.** Yordamchi funksiyalar va maxfiy jadvallar `private` sxemasida, tadqiqot ma'lumoti `research` sxemasida.
4. **Qo'llangan migratsiya fayli tahrirlanmaydi:** tuzatish yangi migratsiya bilan kiritiladi.
5. **Maxfiy qiymat bu papkaga yozilmaydi.** Kerak bo'lsa sozlamada `env(NOM)` ishlatiladi.
6. PostgreSQL versiyasi 17: `uuidv7()` o'rnatilgan emas, o'zimizning funksiya ishlatiladi (D-38). `updated_at` ni baza triggeri yuritadi (D-39).
