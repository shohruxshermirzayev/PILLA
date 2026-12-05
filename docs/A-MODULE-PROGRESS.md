# A — Amaliyot moduli: ish jurnali

Branch: `feat/a-practice-portfolio` (asosi: `fix/textarea-hydration` → P + I + L-1 + L-2 + umumiy `Textarea` tuzatishi).
Spetsifikatsiya: [modules/practice-portfolio/SPEC.md](modules/practice-portfolio/SPEC.md). Ish joyi: `/Users/macbook/Dev/PILLA-KOORDINATOR`.

Qoidalar: `main`/`develop` ga merge yo'q, production yo'q, migratsiya faqat PGlite → sinov steki (`pilla_iso`) → asosiy
baza nusxasida repetitsiya → (egasi ruxsati bilan) asosiy lokal baza. Pulli AI yoqilmaydi, kalit taxmin qilinmaydi.

## Holat

| Bosqich | Holat | Dalil |
|---|---|---|
| 1. Spetsifikatsiya | ✅ | `docs/modules/practice-portfolio/SPEC.md`, `CLAUDE-CODE-PROMPT.md` |
| 2. Baza va RLS | ✅ PGlite, iso | `supabase/migrations/20261206100000_practice_portfolio.sql`, rollback, 45 test |
| 3. Server qatlami (web) | ⏳ | — |
| 4. Talaba interfeysi | ⏳ | — |
| 5. Rahbar / Admin interfeysi | ⏳ | — |
| 6. Tarjimalar (4 til) | ⏳ | — |
| 7. Brauzer testlari, 360 px, axe | ⏳ | — |
| 8. Lokal preview integratsiyasi | ⏳ | — |
| 9. CI | ⏳ | — |

## 2. Baza (2026-12-05)

- 17 jadval (`public.pp_*`) + 2 yopiq jadval (`private.pp_settings`, `private.pp_uploads`), yopiq bucket `practice-files`.
- API rollariga faqat `SELECT` (RLS); yozish — 40 ta `pp_*` funksiyasi (SECURITY DEFINER, `search_path=''`), xatolar kod bilan
  (PL001 topilmadi, PL002+hint holat, PL003 o'z ishi, 22023+hint maydon). Hamma yozuvda `revision` (eski oynadan yozib bo'lmaydi).
- Ko'rinish: talaba — faqat o'zi (TOTP yoqilgan bo'lsa aal2); rahbar — biriktirishda belgilangan VA `practice_portfolio`
  bo'yicha biriktirilgan Expert (biriktirish bekor qilinsa darhol yo'qoladi); Admin — `practice.review/all`. Qoralamalar
  faqat talabaga ko'rinadi.
- Fayllar: L-2 ishonch chegarasi (server tekshiradi → `pp_register_upload` faqat service_role → `pp_add_file` talaba nomidan).
  Voyaga yetmaganlar belgisi qo'yilmagan fayl rahbarga ko'rinmaydi; rahbar faylni yopadi, faqat Admin ochadi. Video alohida
  yoqiladi (standart — o'chiq). Yuborilgan ishga biriktirilgan fayl olib tashlanmaydi.
- Baho: 9 mezonli `practice-core` to'plami **AI qoralamasi** sifatida (status `draft`) — Admin ekspert xulosasi (≥ 40 belgi)
  bilan tasdiqlamaguncha ishlatilmaydi. Rahbar baholaydi → yuboradi → Admin tasdiqlaydi yoki sabab bilan qaytaradi.
  Tasdiqlash uchun yakuniy hisobot qabul qilingan bo'lishi shart; tasdiqlangan baho o'zgarmaydi, amaliyot yakunlanadi.
- AI: `pp_ai_feedback` (faqat service_role yozadi, `official = false` CHECK bilan, o'zgarmaydi). AI ulanmagan — modul to'liq ishlaydi.
- Tarix: `pp_events` (faqat qo'shiladi) + `audit_logs` (muhim amallar, eksport).

### Testlar

| To'plam | Natija |
|---|---|
| `supabase/tests/practice-portfolio.test.ts` (PGlite) | 45/45 |
| Supabase to'liq to'plami (PGlite) | 723 o'tdi, 31 o'tkazib yuborildi (avval 677) |
| `rls-defaults`, `test-account-cleanup` | yangilandi (A huquqlari ro'yxati, sinov hisoblarini tozalash + Storage) |
| iso stekiga qo'llash | ✅ (71 funksiya, mezonlar qoralamasi) |

CI chegaralari: Supabase PGlite 677 → 723, haqiqiy Supabase 708 → 754.

## Topilgan muammolar va yechimlar

| Muammo | Yechim |
|---|---|
| Storage `delete ... where` SELECT siyosatini ham qo'llaydi: olib tashlangan faylni yuklagan o'chira olmasdi | `practice_files_select` ga `pp_object_deletable` qo'shildi |
| Rollback: `pp_require_writer` jadval qator turini qaytaradi — jadval o'chmasdi | rollback'da funksiya jadvaldan oldin o'chiriladi |
| P testidagi `textarea` gidratatsiya nosozligi (CI run 188, 192, 193) | umumiy `Textarea` (`fix/textarea-hydration`, CI run 194: brauzer 96/96) |
| CI run 194: «Supabase PostgreSQL tekshiruvi» ishidagi eski 42 API testi yiqildi (veb o'zgarishiga aloqasi yo'q, run 193 da o'tgan) | ikkinchi namuna: `feat/project-learning` shu commit bilan qayta ishga tushirildi |

## Keyingi qadamlar

1. Server qatlami: `apps/web/src/lib/practice/*` (seans, xatolar, fayl yuklash/yuklab olish, CSV eksport, shaxsiy eksport).
2. Sahifalar: talaba (bosh sahifa, kundalik, darslar, topshiriqlar, fayllar, portfolio, hisobot), ko'rib chiqish, boshqaruv, statistika.
3. Tarjimalar, brauzer testlari, mustaqil xavfsizlik ko'rigi, CI, lokal preview.
