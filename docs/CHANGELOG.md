# O'zgarishlar tarixi

Format: [Keep a Changelog](https://keepachangelog.com/). Sanalar Toshkent vaqti bo'yicha.

## [Chiqarilmagan]

### Qo'shildi

- 2-versiya hujjatlar to'plami (`docs/`, 23 ta hujjat) va qarorlar jurnali ([DECISIONS.md](DECISIONS.md)).
- Phase 0 auditi ([PHASE0_AUDIT.md](PHASE0_AUDIT.md)).
- Talablarni moslashtirish auditi ([REQUIREMENTS_ALIGNMENT_AUDIT.md](REQUIREMENTS_ALIGNMENT_AUDIT.md)) va uning hujjat tuzatishlari: 1-versiya hujjatlariga "ESKIRGAN" belgisi, agentlarning o'zaro baholashi, bildirishnoma arxitekturasi, D-27 va D-36 (egasining qarori va ish tartibi).
- GitHub Actions CI: yig'ish, lint, turlar, birlik testlari, baza testlari (PGlite va haqiqiy PostgreSQL 18).
- CI `compose` ishi: `infra/docker/compose.dev.yml` dagi PostgreSQL va Redis GitHub serverida ishga tushiriladi, migratsiyalar va 42 ta baza testi ular ustida. Topilma: `minio/minio` tasviri Docker Hub'da yo'q (K-04).
- [M0_READINESS.md](M0_READINESS.md): M0 tayyorgarligi tahlili, tarmoq va PR rejasi, himoya choralari.

### O'zgartirildi

- 1-versiya spetsifikatsiya `docs/v1/` ga ko'chirildi (tarix sifatida).

## 2026-11-29 — F0 poydevori (1-versiya bo'yicha)

### Qo'shildi

- pnpm monorepo: `apps/web` (Next.js 16.4), `apps/api` (NestJS 12), `packages/shared`, `tools/content-templates`.
- Bosh sahifa: o'zbek, rus, ingliz tillari; yorug' va qorong'i mavzu; ipak tolasi chizmasi.
- Umumiy qoidalar: telefonni me'yorlashtirish, username tekshiruvi, o'zbek apostroflari, rollar va ruxsatlar (73 test).
- Baza asosi: foydalanuvchilar, rollar, ruxsatlar, faqat qo'shiladigan audit jurnali (42 ta baza va API testi).
- Mijoz uchun 5 ta kontent shabloni (Excel, Word).
