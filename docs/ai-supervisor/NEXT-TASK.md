# NEXT-TASK

**Yangilangan:** 2026-12-02

## Vazifa

P moduli hujjatlarini egasining 2026-12-02 qarorlariga moslash:
- D-68 ni «shartli tasdiqlangan» deb belgilash;
- katta video yuklashni texnik qarzlar roʻyxatiga kiritish;
- resumable upload texnik loyihasini yozish (kod yozilmaydi);
- Q-1 tayyorlik roʻyxati, zaxira va rollback rejasi;
- metodikaning 7-boʻlimidagi ochiq savollarni 7 maydonli shaklda chiqarish;
- CI 99 natijasi va CI–lokal farqlari.

## Nima uchun muhim

Egasi ekspertga paket yuborishi va Q-1 boʻyicha ruxsat berishi uchun tayyor, tekshirilgan hujjat kerak.

## Fayllar

- `docs/modules/pedagogical-observation/docs/{d68-security-audit,migration-audit,testing-report,implementation-report}.md`
- yangi: `docs/modules/pedagogical-observation/docs/{tech-debt,resumable-upload-design,work-log}.md`
- yangi: `docs/modules/pedagogical-observation/expert-review/open-questions.md`
- `docs/DECISIONS.md` (D-68 holati, D-70)

## Testlar

Hujjat oʻzgarishi uchun: `pnpm i18n:check` talab qilinmaydi; lekin keyin toʻliq regressiya (tsc, eslint, build, vitest, PGlite, sinov stekida Supabase, e2e, brauzer) ishga tushiriladi, chunki tekshiruv agentlari topgan kamchiliklar tuzatiladi.

## Kutilayotgan natija

Commit + push, CI yashil, holat fayllari yangilangan.
