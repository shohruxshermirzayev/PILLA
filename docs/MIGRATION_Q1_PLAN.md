# Q-1: kutilayotgan migratsiyalarni lokal Supabase'ga qo'llash rejasi

**Holat:** RUXSAT KUTILMOQDA. Hech narsa qo'llanmagan. · **Yozilgan:** 2026-12-01 · **Asos:** `develop` @ `b64949c`

Bu reja faqat **lokal** Supabase muhiti uchun (Mac, Colima; `supabase/config.jsonc`, `project_id: "pilla"`). Production yoki boshqa masofaviy baza bu rejaga kirmaydi. U yerga qo'llash — alohida qaror va alohida ruxsat.

## 1. Kutilayotgan migratsiyalar (11 ta)

Manba: `docs/CLAUDE_DESKTOP_HANDOFF.md` §5 (Q-1) — 9 ta, ustiga keyingi ikkitasi.

| # | Fayl | Nima qo'shadi yoki o'zgartiradi | Jadval / ustun | Indeks | RLS / Storage |
|---|---|---|---|---|---|
| 1 | `20261130160000_sessions.sql` | Seanslar ro'yxati va tugatish (o'zi, Admin) | — (Auth `auth.sessions` dan o'qiydi) | — | 4 ta funksiya, audit bilan |
| 2 | `20261130170000_security_events.sql` | Xavfsizlik hodisalari, tanish qurilmalar | `public.security_events`, `private.known_devices`, ko'rinish `security_events_masked` | `security_events_seq_key` (noyob), `_type_idx`, `_user_idx` | `security_events_select_all`; o'zgartirish/TRUNCATE taqiqlangan |
| 3 | `20261130180000_institutions_admin.sql` | Muassasalarni Admin yuritishi | — | **`institutions_name_uz_key` (noyob)** | 3 ta Admin funksiyasi |
| 4 | `20261130190000_email_tokens.sql` | Email tasdiqlash va tiklash tokenlari (faqat xesh) | `private.email_tokens` | `email_tokens_hash_key` (noyob), `_active_idx` | faqat funksiyalar orqali |
| 5 | `20261130200000_sensitive_access.sql` | Tech Admin'ning vaqtinchalik to'liq kirishi | `public.sensitive_access_grants` | 2 ta | 2 ta siyosat |
| 6 | `20261130210000_session_bound_access.sql` | **`has_permission()` va `is_active()` seansga bog'lanadi** | — | — | Mavjud siyosatlarning xulqi o'zgaradi |
| 7 | `20261201090000_private_video_storage.sql` | Yopiq video saqlash | `private.video_upload_settings` | — | Bucket `private-videos` (yopiq, MP4, yuklash standart o'chiq), 6 ta Storage siyosati |
| 8 | `20261201100000_data_retention.sql` | IP tozalash, hisobni anonimlashtirish | — | — | `security_events_forbid_change` trigger'i **o'chirilib**, ikkita aniqroq trigger bilan almashtiriladi |
| 9 | `20261201110000_expert_assignments.sql` | Expert biriktirish | `public.expert_assignments`, ko'rinish `assigned_students` | `expert_assignments_active_key` (noyob), `_expert_idx` | 2 ta siyosat |
| 10 | `20261201120000_school_evaluations.sql` | Maktab baho hujjati | `public.school_evaluations`, `private.practice_document_settings` | `school_evaluations_path_key` (noyob), 2 ta | Bucket `practice-documents` (yopiq), 9 ta siyosat |
| 11 | `20261201130000_admin_portfolio.sql` | **Admin portfoliosi** | `public.portfolio_achievements` | `portfolio_achievements_path_key` (noyob), `_published_idx` | Bucketlar `portfolio-originals`, `portfolio-previews`, `portfolio-profile` (hammasi yopiq), 13 ta siyosat |

Barcha migratsiyalar **qo'shimcha** xarakterda: mavjud jadval yoki ustun o'chirilmaydi, ma'lumot o'zgartirilmaydi. Istisnolar 6 va 8-qatorlarda (funksiya yoki trigger almashtiriladi) — xulqi pastda.

## 2. Mavjud lokal ma'lumot bilan xavflar

| Xavf | Nima bo'ladi | Oldindan tekshiruv |
|---|---|---|
| 3-migratsiya: muassasa nomlari takrorlansa | Noyob indeks yaratilmaydi, migratsiya to'xtaydi (o'zi qaytariladi) | 4-bo'limdagi 3-buyruq |
| 6-migratsiya: ruxsatlar seansga bog'lanadi | Mavjud lokal kirishlar (Supabase Auth seansi yo'q bo'lsa) ruxsatsiz qoladi — qayta kirish kerak | Kutilgan xulq; sinov hisoblariga ta'sir qiladi |
| Lokal bazadagi 26 ta sinov hisobi | Migratsiyaga xalaqit bermaydi | Ularni o'chirish — alohida ruxsat (bu reja ularga tegmaydi) |

Har bir migratsiya fayli alohida tranzaksiyada qo'llanadi. Xato bo'lsa shu fayl to'liq qaytariladi va keyingilari qo'llanmaydi.

## 3. Production'ga tegmaslik kafolatlari

1. **Masofaviy loyihaga ulanmagan:** `supabase/.temp/project-ref` fayli yo'q (2026-12-01 tekshirildi). `supabase link` qilinmaydi.
2. **Faqat `--local`** bilan buyruqlar: `supabase migration list --local`, `supabase migration up --local`.
3. Buyruqdan oldin `supabase status` manzillari faqat `127.0.0.1` (API `:54321`, DB `:54322`) ekani ko'riladi.
4. `supabase db push`, `supabase db reset` va `--db-url` ishlatilmaydi (`db reset` D-57 bilan taqiqlangan).
5. Bu sessiyadagi Supabase connector'i (bulutli hisob) ishlatilmaydi.

## 4. Buyruqlar (egasi ruxsat bergandan keyin, `~/Dev/PILLA` da)

```bash
# 0. Muhit lokal ekanini tekshirish
ls supabase/.temp/project-ref 2>/dev/null && echo "DIQQAT: loyiha ulangan — TO'XTANG" || echo "ulanmagan: OK"
supabase status | grep -E "API URL|DB URL"            # faqat 127.0.0.1 bo'lishi kerak

# 1. Qaysilari qo'llanmaganini ko'rish (Local ustuni bo'sh bo'lganlar)
supabase migration list --local

# 2. Zaxira — ikki xil (birinchisi asosiy)
mkdir -p ~/PILLA-backups/q1-$(date +%Y%m%d-%H%M)
B=$(ls -d ~/PILLA-backups/q1-* | tail -1)
supabase db dump --local -f "$B/schema.sql"
supabase db dump --local --data-only -f "$B/data.sql"
supabase stop                                          # konteynerlar to'xtaydi, ma'lumot (volume) qoladi
docker run --rm -v supabase_db_pilla:/v -v "$B":/b alpine tar czf /b/db-volume.tgz -C /v .
docker run --rm -v supabase_storage_pilla:/v -v "$B":/b alpine tar czf /b/storage-volume.tgz -C /v .
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta

# 3. Takroriy muassasa nomlari (3-migratsiya uchun) — natija bo'sh bo'lishi kerak
docker exec supabase_db_pilla psql -U postgres -tAc \
  "select name->>'uz', count(*) from public.institutions group by 1 having count(*) > 1"

# 4. Qo'llash (faqat qo'llanmaganlar, tartib bilan)
supabase migration up --local

# 5. Tekshirish
supabase migration list --local                        # hammasi Local ustunida
pnpm --filter @pilla/web test:integration              # lokal haqiqiy Supabase bilan
```

## 5. Orqaga qaytarish (rollback)

- **Bitta migratsiya xato bersa:** o'sha fayl avtomatik qaytariladi. Sababini tuzatib, 4-qadam qayta bajariladi.
- **To'liq oldingi holatga qaytish** (aniq nusxa):
  ```bash
  B=~/PILLA-backups/q1-YYYYMMDD-HHMM
  supabase stop
  docker run --rm -v supabase_db_pilla:/v -v "$B":/b alpine sh -c "rm -rf /v/* && tar xzf /b/db-volume.tgz -C /v"
  docker run --rm -v supabase_storage_pilla:/v -v "$B":/b alpine sh -c "rm -rf /v/* && tar xzf /b/storage-volume.tgz -C /v"
  supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta
  ```
  Bu qaytarish lokal volume'ni zaxiradan qayta yozadi. Uni ham faqat egasining ruxsati bilan bajarish kerak.
- `schema.sql` va `data.sql` — qo'shimcha, o'qiladigan nusxa (tekshirish yoki qisman tiklash uchun).

## 6. Ruxsat

Egasidan aniq so'z kerak: **"Q-1: lokal migratsiyani qo'llashga ruxsat"**. Ungacha 0–3-qadamlar ham bajarilmaydi. Ular faqat o'qiydi va zaxira oladi, lekin konteynerlarni to'xtatadi.
