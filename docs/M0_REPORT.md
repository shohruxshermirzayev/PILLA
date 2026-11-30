# M0 hisoboti — migratsiyaga tayyorgarlik

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m0-prep` (asosi: `f0-poydevor`) · **Ruxsat:** D-40 · **Reja:** [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md), [M0_READINESS.md](M0_READINESS.md)

M0 — migratsiyaning tayyorgarlik bosqichi. Ilova kodi o'zgarmagan: faqat CI, yordamchi skriptlar va hujjatlar qo'shilgan. Hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

## 1. Bajarilgan ishlar

| № | Ish | Natija | Dalil |
|---|---|---|---|
| 1 | Orqaga qaytish nuqtasi | `f0-final` tegi `600bc76` ga qo'yildi va GitHub'ga yuklandi. Bu holatda K-07 tuzatilgan (D-41) | [teg](https://github.com/shohruxshermirzayev/PILLA/tree/f0-final); teg qo'yilgan commitning CI natijasi: run [46347934464](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46347934464) |
| 2 | O'chirishdan himoya | CI'da `guard` ishi: `f0-final` dagi har bir fayl saqlanganini tekshiradi; ko'chirish ruxsat etiladi | [guard-deletions.sh](../tools/ci/guard-deletions.sh); 158 ta faylning barchasi saqlangan |
| 3 | Test sonidan himoya | Umumiy paket testlari 73 dan, baza va API testlari 42 dan kamaysa yoki birortasi yiqilsa CI to'xtaydi | [assert-test-count.mjs](../tools/ci/assert-test-count.mjs); `check`, `postgres`, `compose`, `supabase-probe` ishlarida |
| 4 | Supabase PostgreSQL tekshiruvi | CI'da `supabase-probe` ishi: qotirilgan CLI 3.4.0 (sha256 bilan), vaqtinchalik papkada | [supabase-probe.sh](../tools/ci/supabase-probe.sh); natijalar 2-bo'limda |
| 5 | Lokal Docker va Supabase CLI | Ishlaydi: Colima, Docker serveri 29.5.2, Supabase CLI 3.4.0 | [F0_FINAL_REPORT.md](F0_FINAL_REPORT.md) §5, [M0_READINESS.md](M0_READINESS.md) §1a |

CI: run [46348262749](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46348262749) (`a3ea32c`) — beshta ishning barchasi muvaffaqiyatli.

| CI ishi | Natija |
|---|---|
| Yig'ish, lint, turlar, testlar | O'tdi; umumiy paket 73/73, baza va API (PGlite) 42/42 |
| Haqiqiy PostgreSQL ustida | O'tdi; 42/42 (PostgreSQL 18) |
| Docker Compose muhiti | O'tdi; 42/42. MinIO tasviri yo'qligi ogohlantirish sifatida qayd etiladi (K-04) |
| Himoya: eski fayllar o'chirilmagan | O'tdi |
| Supabase PostgreSQL tekshiruvi | O'tdi; 42/42 (Supabase PostgreSQL 17.12) |

## 2. Supabase PostgreSQL: aniqlangan faktlar

CI'da (GitHub serveri, amd64) va lokal (Apple Silicon, arm64) bir xil natija.

| Savol | Javob |
|---|---|
| CLI va tasvir | Supabase CLI 3.4.0; `public.ecr.aws/supabase/postgres:17.12.0.002` |
| PostgreSQL versiyasi | 17.12 (`server_version_num` 170012) |
| `uuidv7()` | Yo'q. `pg_uuidv7` kengaytmasi ham yo'q |
| Mavjud migratsiya o'zgarishsiz | Qo'llanmaydi: `ERROR: function uuidv7() does not exist` |
| Sof SQL `uuidv7()` bilan (D-38) | Migratsiyalar ikki marta qo'llandi; 6 ta jadval yaratildi; funksiya 1000 ta qiymatda to'g'ri (versiya, variant, takrorlanmaslik) |
| Eski 42 ta test shu bazada | 42/42 |
| Kerakli kengaytmalar | `vector` 0.8.2, `pg_cron` 1.6.4, `pg_net` 0.20.4, `pg_trgm` 1.6, `unaccent` 1.1, `pgaudit` 17.1, `moddatetime` 1.0, `pgtap` 1.3.3, `pgcrypto` 1.3, `uuid-ossp` 1.1, `supabase_vault` 0.3.2 |
| Sozlama fayli | `supabase/config.jsonc` (CLI 3.4.0 da `config.toml` emas) |

Xulosa: X-01 xavfi tasdiqlandi va D-38 bilan hal qilinadi — M2 da `uuidv7()` funksiyasi birinchi migratsiyaga kiradi.

## 3. Qabul shartlari

| Shart ([M0_READINESS.md](M0_READINESS.md) §3) | Holat |
|---|---|
| `check`, `postgres`, `compose`, `supabase-probe` va himoya qadamlari yashil | Bajarildi (run 46348262749) |
| Hech qaysi fayl o'chirilmagan | Bajarildi (`guard` ishi) |
| X-01 bo'yicha qaror hujjatlangan | Bajarildi (D-38, egasi tasdiqlagan) |
| `supabase start` lokal ishlaydi; versiya hujjatlangan ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) M0) | **Qisman:** `supabase db start` lokal va CI'da ishlaydi, versiya hujjatlangan. To'liq `supabase start` (barcha xizmatlar) M1 da CI'da tekshiriladi |

## 4. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Pull request ochish | Claude'da GitHub'da PR yaratish vositasi yo'q; PR'ni egasi ochadi | Istalgan payt: [`f0-poydevor` ← `migration/m0-prep`](https://github.com/shohruxshermirzayev/PILLA/compare/f0-poydevor...migration/m0-prep?expand=1) |
| To'liq `supabase start` (Auth, Storage, Realtime, API shlyuzi) | M0 ga faqat baza kerak edi; qolgan tasvirlar lokal yuklanmagan | M1 (CI'da) |
| MinIO xizmati (K-04) | Tasvir Docker Hub'da yo'q; eski fayl o'zgartirilmaydi | Migratsiyada Supabase Storage bilan almashtiriladi |
| `main` uchun branch protection | Bu GitHub sozlamasi; faqat egasi yoqa oladi | Tavsiya |

## 5. Orqaga qaytish

M0 faqat qo'shimcha kiritadi. Bekor qilish kerak bo'lsa: `migration/m0-prep` tarmog'i birlashtirilmaydi yoki `git revert` qilinadi. `f0-final` tegi saqlanadi.

## 6. Keyingi bosqich

M1 — Supabase loyihasi: `supabase/config.jsonc` (ochiq ro'yxatdan o'tish o'chiq, email tasdiqlash, TOTP), CI'da `supabase start` va `supabase db reset`. Tarmoq: `migration/m1-supabase` (asosi: `migration/m0-prep`).
