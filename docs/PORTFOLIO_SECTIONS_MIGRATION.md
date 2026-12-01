# Portfolio guruhlari: `20261201140000_portfolio_sections.sql`

Kim uchun: loyiha egasi (qo'llashga ruxsat beradi) va keyingi sessiya. Holat: **tayyorlangan, lokal bazaga QO'LLANMAGAN** — egasining alohida ruxsati kutilmoqda (Q-1 tartibi).

## Nima uchun

Egasining qarori (2026-12-01): ochiq portfolio sahifasida hujjatlar guruhlab ko'rsatiladi. Guruhlar tartibi:
davlat mukofotlari → xalqaro → mualliflik guvohnomalari → Milliy sertifikat → malaka oshirish → institut.
Har guruh ichida yangisi birinchi (sana bo'yicha kamayish).

## O'zgarishlar

| Obyekt | O'zgarish |
|---|---|
| `portfolio_achievements.section` | Yangi ustun, `text not null default 'other'`. Ruxsat etilgan kodlar: `state_award`, `international`, `copyright`, `national_certificate`, `professional_development`, `institute`, `other` |
| `portfolio_achievements_published_idx` | Qayta yaratiladi: `(section, issued_on desc, sort_order, created_at desc)` |
| `published_portfolio_achievements()` | Qaytaradigan ustunlarga `section` qo'shiladi; tartib: sana kamayishi, keyin `sort_order` |
| `create_portfolio_achievement(...)` | Oxiriga ikki ixtiyoriy parametr: `p_section` (standart `other`) va `p_sort_order` (standart 0) |
| `update_portfolio_achievement(...)` | Oxiriga ixtiyoriy `p_section` (berilmasa avvalgi qiymat qoladi) |

Ruxsatlar o'zgarmaydi: yozish funksiyalari faqat `authenticated` ga (ichida Admin tekshiruvi), ochiq ro'yxat `anon` va `authenticated` ga.

Guruhlar **tartibi va nomlari bazada emas**:
- tartib — `apps/web/src/lib/portfolio/shared.ts` (`PORTFOLIO_SECTIONS`);
- nomlar — 4 tilda `apps/web/messages/*.json` (`Portfolio.fields.sections`).

Tartibni o'zgartirish migratsiya talab qilmaydi. Yangi guruh qo'shish — shu tekshiruvga kod (yangi migratsiya) va 4 tilda nom.

Shu migratsiya bilan topilgan va tuzatilgan kamchilik: yangi hujjat yuklashda formadagi "Tartib raqami" bazaga yetib bormas edi (yaratish funksiyasida bu parametr yo'q edi).

## Ta'siri

- **Mavjud ma'lumot:** o'chirilmaydi va o'zgarmaydi. Mavjud yutuqlar `other` ("Boshqa hujjatlar") guruhiga tushadi; Admin keyin tahrirlaydi. Lokal bazada hozir portfolio yozuvlari yo'q.
- **Eski chaqiruvlar** (yangi parametrlarsiz) o'zgarishsiz ishlaydi: parametrlar standart qiymatli.
- **Qulf:** `alter table … add column … default` PostgreSQL 17 da jadvalni qayta yozmaydi; jadval kichik.
- **Ilova kodi** (`feat/portfolio-launch`) `section` ustunini o'qiydi. Migratsiya qo'llanmaguncha lokal Admin portfolio sahifasi "ko'rsatib bo'lmadi" deydi; ochiq sahifa ishlaydi (guruh kelmasa — "Boshqa hujjatlar").

## Testlar

- PGlite: `pnpm --filter @pilla/supabase exec vitest run tests/admin-portfolio.test.ts` — 24 test (5 tasi shu migratsiya uchun: guruh saqlanishi, noma'lum kod rad etilishi, tahrirlashda saqlanib qolishi, ochiq ro'yxat tartibi, yaratishda tartib raqami; anon yozish funksiyalarini chaqira olmasligi).
- Orqaga qaytarish PGlite'da tekshirildi: qo'llash → orqaga qaytarish (ustun yo'q, funksiyalar 9/7 parametrli, `anon` ruxsatlari avvalgidek) → qayta qo'llash.

## Qo'llash (egasining ruxsati bilan)

Zaxira va himoya tekshiruvlari bilan — avvalgi Q-1 skripti bilan bir xil tartib:

```bash
cd ~/Dev/PILLA
supabase migration list --local          # 20261201140000 "local" ustunida bor, "remote" da yo'q
B="$HOME/PILLA-backups/sections-$(date +%Y%m%d-%H%M%S)"; mkdir -p "$B"
supabase db dump --local --data-only -f "$B/data.sql"
supabase migration up --local            # faqat qo'llanmaganlar; db reset ishlatilmaydi
supabase migration list --local
```

## Orqaga qaytarish

`supabase/rollback/20261201140000_portfolio_sections.down.sql` (migratsiyalar papkasidan tashqarida — avtomatik qo'llanmaydi):

```bash
docker exec -i supabase_db_pilla psql -U postgres -v ON_ERROR_STOP=1 -1 < supabase/rollback/20261201140000_portfolio_sections.down.sql
docker exec supabase_db_pilla psql -U postgres -c "delete from supabase_migrations.schema_migrations where version = '20261201140000'"
```

Ta'siri: `section` qiymatlari yo'qoladi (yutuqlar, fayllar va e'lon holati qoladi). Ilova kodi ham `section` siz versiyaga qaytariladi.
