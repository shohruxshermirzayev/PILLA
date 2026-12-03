# NEXT-TASK

**Yangilangan:** 2026-12-03 (+0500), avtonom rejim.

## Claude (davom etmoqda)

1. ✅ I moduli MVP — `feat/i-integration` (`e711202`); CI natijasi va keyingi kichik ishlar (kartochka nomi, fayl biriktirish — egasi qarori bilan). Doira: integratsiyalashgan dars rejasini yaratish/tahrirlash, fanlar, maqsad, kompetensiyalar, bosqichlar va metodlar, materiallar (matn/havola), topshirish; Admin/ekspert ko'rib chiqishi (qaytarish/tasdiqlash); uz/ru/en (+ uz-Cyrl generator); telefon/kompyuter; testlar va hujjat.
2. CI natijalarini commit SHA bilan qayd etish.

## Egasi (tasdiq kerak)

1. Q-1: P migratsiyalarini asosiy lokal bazaga qo'llash — ekspertdan oldin yoki keyin ([launch-readiness.md](../modules/pedagogical-observation/docs/launch-readiness.md) 3-bo'lim).
2. 26 ta test qoldig'ini o'chirish (`delete-test-residue.sql`, `-v confirm=DELETE`).
3. Ekspert paketi; B-05; O-1…O-9.
4. PR'lar va merge tartibi: PL → P (+ J-22) → auth → I.
5. Q-3…Q-13 (COORDINATOR-AUDIT 12.2–12.3).

## Testlar

Har o'zgarishdan keyin: tsc, ESLint, i18n, birlik, PGlite, e2e, build, brauzer (sinov stekida), maxfiy kalit skaneri (`node tools/ci/scan-secrets.mjs`) — push'dan oldin; keyin CI.
