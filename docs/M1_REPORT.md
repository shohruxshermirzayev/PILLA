# M1 hisoboti — Supabase loyihasi

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m1-supabase` (asosi: `migration/m0-prep`) · **Ruxsat:** D-40 · **Reja:** [ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md)

M1 — lokal va CI uchun Supabase muhitini sozlash. Eski kod o'zgarmagan, hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan. Baza jadvallari hali yo'q: ular M2 da.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Supabase muhiti sozlamasi | [supabase/config.jsonc](../supabase/config.jsonc) |
| 2 | Sozlamalar haqiqatan amal qilishini tekshiruvchi skript (12 tekshiruv) | [tools/ci/supabase-stack-check.mjs](../tools/ci/supabase-stack-check.mjs) |
| 3 | CI ishi: to'liq to'plamni ishga tushirish, tekshirish, bazani qayta yaratish, qayta tekshirish | [ci.yml](../.github/workflows/ci.yml) (`supabase` ishi) |
| 4 | Supabase CLI ni o'rnatish bitta qayta ishlatiladigan qadamda: versiya 3.4.0 va sha256 bitta joyda qotirilgan | [setup-supabase-cli](../.github/actions/setup-supabase-cli/action.yml) |
| 5 | Lokal ishga tushirish yo'riqnomasi va qoidalar | [supabase/README.md](../supabase/README.md) |

## 2. Sozlama va uning tekshiruvi

Tekshiruv sozlama faylini o'qimaydi: xizmatlarga haqiqiy so'rov yuboradi va javobni baholaydi.

| Qoida | Sozlama | Tekshiruv natijasi |
|---|---|---|
| Ochiq ro'yxatdan o'tish o'chiq (D-31) | `auth.enable_signup: false` | Ro'yxatdan o'tish so'rovi rad etiladi: HTTP 422, `signup_disabled` |
| Hisobni faqat server yaratadi | — | Maxfiy kalit bilan hisob yaratiladi; ochiq kalit bilan boshqaruv manziliga kirib bo'lmaydi (HTTP 403) |
| Parol kamida 10 belgi | `auth.minimum_password_length: 10` | 9 belgili parol rad etiladi: HTTP 422, `weak_password` |
| Email tasdiqlash majburiy | `auth.email.enable_confirmations: true` | Tasdiqlanmagan email bilan kirib bo'lmaydi: HTTP 400, `email_not_confirmed` |
| Parol bilan kirish | `auth.email.enabled: true` | To'g'ri parol qabul qilinadi, noto'g'risi rad etiladi (`invalid_credentials`) |
| Ikki bosqichli kirish (TOTP) | `auth.mfa.totp` yoqilgan | Omil qo'shiladi; noto'g'ri kod rad etiladi; to'g'ri kod bilan seans `aal2` darajasiga o'tadi |
| SMS va anonim kirish yo'q (D-35) | `auth.sms.enabled: false`, `enable_anonymous_sign_ins: false` | Auth sozlamalari javobida ikkalasi o'chiq |
| API orqali faqat `public` sxemasi | `api.schemas: ["public"]` | REST API javob beradi |
| Yangi jadval avtomatik ochilmaydi (D-30) | `api.auto_expose_new_tables: false` | M2 va M4 da jadvallar bilan tekshiriladi |
| Fayl ombori | `storage.enabled: true` | Storage javob beradi |
| Pochta tutqich (xatlar yuborilmaydi) | `local_smtp.enabled: true` | Javob beradi |
| Ishlatilmaydigan xizmatlar o'chiq | `edge_runtime`, `analytics` o'chiq | — |

## 3. Dalillar

| Qayerda | Natija |
|---|---|
| CI: run [46349032882](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46349032882) (`3238093`) | Oltita ishning barchasi muvaffaqiyatli. `Supabase lokal muhiti`: 12/12 tekshiruv, `supabase db reset` dan keyin yana 12/12 |
| Lokal (Colima, Apple Silicon), 2026-11-30 | To'plam ~20 soniyada ishga tushdi; 12/12; `db reset` dan keyin 12/12; `supabase stop --no-backup` dan keyin konteyner qolmadi |
| Eski tizim | O'zgarmagan: 73 + 42 test (PGlite, PostgreSQL 18, compose, Supabase PostgreSQL) o'tadi; `guard` ishi — hech qaysi fayl o'chirilmagan |

Ishga tushirilgan xizmatlar: PostgreSQL 17.12, Auth (GoTrue 2.198.0), REST (PostgREST 16.6), Realtime 2.177.1, Storage 1.98.8, API shlyuzi (Kong 2.8.1), pochta tutqich (Mailpit 1.31.3). CI'da boshqaruv paneli (Studio) va ishlatilmaydigan xizmatlar ishga tushirilmaydi.

## 4. Qabul sharti

| Shart | Holat |
|---|---|
| Yangi CI ishi va eski 3 ish o'tadi | Bajarildi (run 46349032882) |
| M0 dan qolgan: to'liq `supabase start` ishlaydi | Bajarildi (CI va lokal) |

## 5. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Pull request ochish | PR'ni egasi ochadi | [`migration/m0-prep` ← `migration/m1-supabase`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m0-prep...migration/m1-supabase?expand=1) |
| Username bilan kirish (D-31) | Bu kirish funksiyasi; M1 faqat muhitni sozlaydi | Kirish ishlari (M5 dan keyin) |
| Ishchi server sozlamasi | Lokal CLI sozlamasi serverga o'tmaydi; self-hosted Supabase alohida sozlanadi | Sinov serveri (Q-01, X-05) |
| Haqiqiy email yuborish | SMTP xizmati tanlanmagan (Q-03); lokalda pochta tutqich ishlatiladi | Q-03 |
| Qo'shimcha qattiqlashtirish (parolni almashtirishda qayta kirish, seans muddati, urinishlar chegarasi) | Spetsifikatsiyada umumiy talab bor, aniq qiymatlar belgilanmagan | Kirish ishlari bilan birga |

## 6. Eslatmalar

- Supabase CLI 3.4.0 yangi turdagi kalitlarni ham beradi (`sb_publishable_…`, `sb_secret_…`); tekshiruv ular bo'lsa o'shalarni, bo'lmasa eski JWT kalitlarni ishlatadi. Lokal kalitlar maxfiy emas va repozitoriyga yozilmaydi.
- CLI "yangi, yengilroq lokal to'plam" (tajriba rejimi) haqida xabar chiqaradi. U yoqilmagan: barqaror rejim ishlatiladi. Yoqish alohida qaror talab qiladi.
- CLI telemetriyasi CI'da ham o'chirilgan (D-21).

## 7. Keyingi bosqich

M2 — sxema pariteti: `supabase/migrations/` ga `profiles`, rollar, ruxsatlar, rol biriktirish va faqat qo'shiladigan audit jurnali; avval 1:1, keyin 4 rol. Tarmoq: `migration/m2-schema`.
