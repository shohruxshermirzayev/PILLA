# PILLA'ga hissa qo'shish

Ish tartibi, branch'lar, har bir vazifa yakunidagi commit/push va avtomatik GitHub zaxirasi:
**[docs/development-workflow.md](docs/development-workflow.md)** (doimiy qoida — loyiha topshirilguncha).

Kompyuter yo'qolsa tiklash: [docs/RESTORE_FROM_GITHUB.md](docs/RESTORE_FROM_GITHUB.md).

Qisqacha:

- Har bir vazifa — alohida `feat/…` / `fix/…` / `docs/…` branch; tekshirish (tsc, lint, testlar) → commit → push.
- `main`, `develop`, `preview/*`'ga merge va production deploy — faqat buyurtmachining aniq ruxsati bilan.
- `git push --force` ishlatilmaydi. `.env`, kalitlar, parollar va shaxsiy ma'lumotlar commit qilinmaydi
  (`node tools/ci/scan-secrets.mjs`).
