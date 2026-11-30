# Beshta modulni qurish yo'li

Label: wayfinder:map
Boshlangan: 2026-11-30 · Tracker: lokal markdown (`.scratch/modullar/`) · Ticket'lar: [issues/](issues/)

## Destination (manzil)

Beshta modulni (Phase 2–3) qurish yo'li aniq: modullarni qurish tartibi, har bir modulning birinchi versiyasiga nima kirishi va modullardan oldin qurilishi kerak bo'lgan umumiy yadro hal qilingan. Natija [docs/ROADMAP.md](../../docs/ROADMAP.md) dagi Phase 2–3 bo'limiga va [docs/DECISIONS.md](../../docs/DECISIONS.md) ga ko'chiriladi; qurish odatdagi ish tartibida ([PROGRESS.md](../../PROGRESS.md)) davom etadi.

## Notes (eslatmalar)

- Soha: pedagogika oliy ta'limi talabalari uchun ona tili o'qitish metodikasi platformasi. Barcha matn o'zbek lotin yozuvida.
- Atamalar: [GLOSSARY.md](../../GLOSSARY.md). Modullar to'liq nomi bilan aytiladi; yolg'iz "L" ishlatilmaydi.
- Manba hujjatlar: [MODULE_SPECIFICATIONS.md](../../docs/MODULE_SPECIFICATIONS.md), [FUNCTIONAL_SPECIFICATION.md](../../docs/FUNCTIONAL_SPECIFICATION.md), [DATABASE_SCHEMA.md](../../docs/DATABASE_SCHEMA.md), [DECISIONS.md](../../docs/DECISIONS.md) (D-, Q- raqamlari), [BLOCKERS.md](../../BLOCKERS.md). Hujjatlarda allaqachon hal qilingan narsani qayta ochmang.
- Faqat rejalashtirish (egasining tanlovi, 2026-11-30): ticket'lar qaror chiqaradi, kod yozilmaydi. Qurish `develop` da odatdagi tartibda davom etadi.
- Skill'lar: grilling ticket'larida `grilling` va `domain-modeling`; research ticket'larida `research`; prototype ticket'larida `prototype`.
- Egasi qisqa javob beradi: savollarni harfli variantlar va tavsiya bilan bering.
- Pedagogik mazmun (dars matni, savollar, rubrika mezonlari) va ilmiy metodika egasi va mijozniki — o'ylab topilmaydi. Rasmiy BMBA savollari hech qachon o'ylab topilmaydi (B-11, ASM-04).
- Shu repo'da boshqa sessiyalar parallel ishlaydi: faqat o'zingiz o'zgartirgan fayllarni commit qiling.

## Decisions so far (hal qilingan qarorlar)

<!-- har bir yopilgan ticket uchun bitta qator: [ticket nomi](issues/NN-....md): javobning qisqa mazmuni -->

- [Yopiq videolarni saqlash va ko'rsatish: o'z serverimizdagi Supabase imkoniyatlari](issues/02-yopiq-video-saqlash.md): yopiq bucket + RLS va signed URL + Range bilan oddiy MP4 hozir ishlaydi; qayta kodlash, HLS va CDN yo'q; signed URL egasini tekshirmaydi.

## Not yet specified (hali aniq emas)

- Student va Expert panellarining tarkibi (DASH-02, DASH-03) — modullarning birinchi versiyalari aniq bo'lgach.
- Voyaga yetmaganlar ko'ringan video va rasmlar uchun ota-ona roziligi jarayoni (Pedagogik kuzatuv: o'z darsi videosi; Amaliyotga joriy qilish: portfolio) — huquqshunos xulosasi (B-05) va video qarori kutilmoqda.
- Har bir modulning rubrika mezonlari mazmuni — mijoz va Expert'lar bilan.
- Modullarning kompetensiyalar xaritasi bilan bog'lanishi (LRN-06).
- Tanlovlar qoidalari ("Yil talabasi", "Eng yaxshi metodik ishlanma"): kim e'lon qiladi, kim baholaydi.

## Out of scope (xaritadan tashqari)

- Modullardagi AI funksiyalari (Phase 4): AI video tahlili, AI yaratadigan materiallar, adaptiv mashq, AI shaxsiy reja.
- Ilmiy tadqiqot qismi (Phase 5): ekvivalent pre/post shakllar, tajriba va nazorat guruhlari (B-10).
- Katalogdagi haqiqiy to'lov (Phase 6): to'lov test rejimida qoladi (D-11–D-14).
- Hech bir modulga tegishli bo'lmagan Phase 3 funksiyalari: reyting va gamifikatsiya, chat, bildirishnomalar, yordam markazi.
- Phase 1 ning qolgan ishi (Admin sahifalari, TOTP, parolni tiklash) — odatdagi tartibda davom etadi.
