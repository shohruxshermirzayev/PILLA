# P moduli — asosiy muhitda ishga tushirishga tayyorlik

**Sana:** 2026-12-03. **Kim uchun:** loyiha egasi va koordinator. Faqat tekshiruv va reja: asosiy bazaga hech narsa yozilmagan.
**Asos:** `feat/p-pedagogical-observation` @ `73a4490` (CI Run 124 ✅) va tuzatish `fix/p-upload-cancel` @ `212f3a7` (J-22).

## 1. Nima uchun sahifa «ishga tushirilmagan» deydi

Asosiy lokal bazada (`supabase_db_pilla`, `project_id: pilla`) P migratsiyalari qo'llanmagan: `po_*` jadvallari 0 ta, PostgREST `PGRST205`. Bu Q-1 (egasining ruxsati). Kodda xato yo'q: J-21 dan keyin sahifa aynan shu holatni to'g'ri ko'rsatadi.

## 2. Asosiy baza holati (faqat o'qib tekshirildi, 2026-12-03)

| Tekshiruv | Natija |
|---|---|
| Qo'llangan migratsiyalar | 26 / 28. Yetishmaydiganlar faqat `20261202100000_pedagogical_observation`, `20261202100100_po_seed_content` |
| Repoda yo'q, bazada bor migratsiya | 0 |
| Xeshlar | Ikkala fayl `migration-audit.md` dagi SHA-256 bilan teng (`49a25f26…`, `39e22ee5…`); rollback `e80674a5…` |
| Tashqi bog'liqliklar | `private.audit`, `has_permission`, `is_active`, `is_assigned_expert`, `set_updated_at`, `public.profiles` — hammasi bor |
| Ruxsatlar | `assessments.grade` (admin, expert), `content.manage` (admin) — bor |
| To'qnashuv | `po_*` jadval/funksiya/siyosat va `observation-media` bucket — 0 |
| Hisoblar | 2 ta haqiqiy (Admin; ekspert+talaba) + 26 ta test qoldig'i (alohida, o'chirilmagan) |
| P ekspert biriktiruvi | 0 (qo'llashdan keyin Admin beradi) |

## 3. Migratsiyalar tartibi va bog'liqligi

1. `20261202100000_pedagogical_observation.sql` — jadvallar, RLS, `SECURITY DEFINER` funksiyalar, Storage bucket va siyosatlar. Bog'liq: `20261130…`–`20261202090000` (hammasi bazada).
2. `20261202100100_po_seed_content.sql` — v1 xarita va rubrika **qoralama** holatida. 1-ga bog'liq.

Ikkalasi muzlatilgan (COORDINATOR-AUDIT 12.1): ekspert tuzatishlari **yangi** `po_` migratsiyasi bilan kiritiladi. Shuning uchun Q-1 ni ekspert ko'rigidan oldin qo'llash texnik jihatdan mumkin: tasdiqlanmagan mazmun e'lon qilinmaydi — bu bazada majburiy (D-69: ekspert xulosasisiz tasdiqlash `22023`; e'lon uchun tasdiqlangan xarita, rubrika, rozilik va `minors_visible = false`). Bu D-70 dagi «ekspert ko'rigidan keyin» shartini o'zgartiradi — **egasining qarori**.

## 4. Qo'llash, zaxira va orqaga qaytarish

Buyruqlar — [migration-audit.md](migration-audit.md) 7.3 (zaxira: sxema, rollar, ma'lumot, Storage), 7.4 (`supabase migration up`, tekshiruv), 7.5 (orqaga qaytarish qarori), 5-bo'lim (rollback faqat `psql -v ON_ERROR_STOP=1 -1`).

Qo'shimcha (2026-12-03):
- **Sinov:** shu ikki fayl sinov stekida bir necha marta rollback → qayta qo'llash bilan sinalgan (oxirgisi 2026-12-03, `PGRST205` holatini takrorlash uchun); ma'lumotli holat brauzerda tekshirilgan.
- **Dev server:** P kodi bo'lgan branchda bo'lishi kerak (`feat/p-pedagogical-observation` yoki undan keyingi), aks holda `/observation` marshruti yo'q.
- **Vaqt:** zaxira ~10 daqiqa, qo'llash < 1 daqiqa, tekshiruv ~30 daqiqa.

| Xavf | Daraja | Kamaytirish |
|---|---|---|
| Migratsiya yarim qo'llanishi | Juda past | Har fayl bitta tranzaksiya; xato bo'lsa hech narsa o'zgarmaydi |
| Mavjud ma'lumotga ta'sir | Juda past | Migratsiya mavjud jadvallarni o'zgartirmaydi (faqat yangi obyektlar) |
| Rollback ma'lumot o'chiradi | O'rta (faqat rollback qilinsa) | Zaxira majburiy; bucket'da fayl bo'lsa rollback to'xtaydi |
| Qoralama mazmun «tasdiqlangan» deb tushunilishi | Past | Interfeysda ogohlantirish; bazada tasdiqlash ekspert xulosasisiz rad etiladi |
| Katta video (TD-1, server 5 daqiqa chegarasi) | O'rta (sekin tarmoqda) | Admin oldindan ogohlantiriladi; production yechimi — infratuzilma qarori |

## 5. Funksiyalar: tayyor va kutayotganlar

| Funksiya | Kod va testlar | Asosiy muhitda ishlatish uchun kerak |
|---|---|---|
| Darslar kutubxonasi, filtrlar (talaba) | ✅ | Q-1 + kamida bitta e'lon qilingan dars |
| Video ko'rish (Range, server orqali) | ✅ | Q-1 + yuklangan video |
| Vaqt belgili qaydlar | ✅ | Q-1 + e'lon qilingan dars |
| Diagnostik xarita (13 bo'lim), avtosaqlash, tiklash | ✅ | Q-1 + **tasdiqlangan** xarita (ekspert) |
| Topshirish, natija, qaytarilgan ishni qayta topshirish | ✅ | Yuqoridagilar |
| Baholash navbati, rubrika (7 mezon) bo'yicha baholash | ✅ | Q-1 + **tasdiqlangan** rubrika (ekspert) |
| Admin: dars yaratish, video/muqova yuklash, bekor qilish (J-22) | ✅ | Q-1 + haqiqiy dars videolari |
| Admin: rozilik, voyaga yetmaganlar belgisi, e'lon/arxiv | ✅ | Yozma rozilik; voyaga yetmaganlar ko'rinsa — B-05 |
| Admin: xarita/rubrika versiyalari, tasdiqlash | ✅ | Ekspert xulosasi (D-69) |
| Statistika, yetim fayllarni tozalash | ✅ | Q-1 |
| 4 til, a11y (axe), 360 px | ✅ | — |

## 6. Qabul sinovi ssenariylari (Q-1 dan keyin, asosiy muhitda)

**Admin (ekspert xulosasidan oldin bajarish mumkin):**
1. `/uz/observation/manage` ochiladi, statistika 0, xato yo'q.
2. `/manage/versions`: xarita v1 (13 bo'lim) va rubrika v1 (7 mezon) — «Qoralama»; «tasdiqlangan versiya yo'q» ogohlantirishi.
3. Ekspert xulosasisiz tasdiqlashga urinish rad etiladi (formada xulosa maydoni majburiy).
4. Admin → Foydalanuvchilar: ekspertni P moduliga (muassasa, ixtiyoriy guruh) biriktirish; ekspert biriktirilgan talabalar ishini ko'radi. **Tuzatish (2026-12-03):** bu interfeys P branch'ida **yo'q** — avvalgi matn xato edi. Interfeys alohida `feat/admin-expert-assignments` branch'ida (Portfolio asosida) qo'shilmoqda; u birlashtirilguncha biriktirish faqat `public.assign_expert` funksiyasi orqali (Admin seansi, aal2) bajariladi.
5. Yangi dars (qoralama): maydonlar, kutilgan davomiylik; video va muqova yuklash; davomiylik ogohlantirishi; «Bekor qilish» faylni biriktirmaydi.
6. E'lon tugmasi faol emas va sababi ko'rsatiladi (tasdiqlangan xarita/rubrika yo'q).
7. Til almashtirish (uz, Ўз, Рус, Eng), telefon kengligi.

**Ekspert xulosasi va tuzatish migratsiyasidan keyin:**
8. Admin xarita va rubrikani ekspert xulosasi matni bilan tasdiqlaydi.
9. Darsni rozilik + «voyaga yetmaganlar ko'rinmaydi» bilan e'lon qiladi.

**Talaba (8–9 dan keyin):**
10. Kutubxonada dars ko'rinadi; video ijro etiladi; qaydlar qo'shiladi.
11. Xarita to'ldiriladi; sahifa yangilansa javoblar saqlangan; internet uzilsa tiklanadi.
12. Topshirish → baholovchi navbatida ko'rinadi.

**Ekspert/Admin:**
13. Baholash: rubrika bo'yicha ball, qaytarish yoki baholash; o'z ishini baholay olmaydi.
14. Talaba natija va tavsiyalarni ko'radi; qaytarilgan bo'lsa qayta topshiradi.

Asosiy oqimlar (2, 5–6, 8–14) sinov stekidagi avtomatik brauzer testlarida tekshiriladi (`tests/browser/observation.spec.ts`). 2026-12-04 funksional auditi (`fix/p-functional-audit`): 4 rol (Admin, talaba, biriktirilgan va biriktirilmagan Expert) × 11 sahifa — xato, bo'sh sahifa va singan havola yo'q, ruxsatlar matritsasi; biriktirilgan Expert brauzerda baholaydi; Admin boshqaruvi (dars tahriri, rozilik, qayta e'lon, arxiv, versiya nusxasi va JSON tahriri, foydalanishdan chiqarish) brauzerda; 4-qadam (ekspert biriktirish) — Admin bo'limining umumiy funksiyasi; interfeysi `feat/admin-expert-assignments` branch'ida va o'sha branch'ning brauzer testida (`tests/browser/admin.spec.ts`) tekshiriladi, asosiy muhitda qo'lda tekshiriladi.

## 7. Tayyorlik ro'yxati

| № | Shart | Holat | Kim |
|---|---|---|---|
| 1 | Funksional kod (talaba, baholovchi, Admin) | ✅ | Claude |
| 2 | Avtomatik testlar va CI | ✅ Run 124 (`73a4490`); J-22 — Run 130; funksional audit — Run 147 (`6d9aee0`) | Claude |
| 3 | Xavfsizlik auditi (D-68, 8/8) | ✅ | Claude |
| 4 | 4 til, a11y, 360 px | ✅ | Claude |
| 5 | Migratsiyalar: xesh, bog'liqlik, rollback sinovi | ✅ | Claude |
| 6 | Qo'llash, zaxira, orqaga qaytarish rejasi; asosiy baza nusxasida repetitsiya | ✅ (shu hujjat, migration-audit, OWNER-ACTIONS 2-bo'lim — 2026-12-04 repetitsiyasi: sxema farqi 0) | Claude |
| 7 | Q-1 ruxsati (ekspertdan oldin yoki keyin — 3-bo'lim) | ✅ 2026-12-04 (egasi) | Egasi |
| 8 | Zaxira va qo'llash | ✅ 2026-12-04: zaxira `2026-12-04-0832-before-q1`, `supabase migration up`, tekshiruv (OWNER-ACTIONS 2) | Claude |
| 9 | Ekspertni tanlash va paketni yuborish | ❌ | Egasi |
| 10 | Ekspert xulosasi → tuzatish migratsiyasi → testlar | ❌ (9-banddan keyin; Claude ~1–2 kun) | Ekspert, Claude |
| 11 | Haqiqiy dars videolari va yozma rozilik | ❌ | Egasi / mijoz |
| 12 | B-05 (faqat voyaga yetmaganlar ko'rinadigan videolar) | ❌ | Egasi (huquqiy) |
| 13 | Ekspertni P'ga biriktirish | ❌ (8-banddan va `feat/admin-expert-assignments` birlashtirilgandan keyin, 1 daqiqa) | Admin |
| 14 | Asosiy muhitda qabul sinovi (6-bo'lim) | ❌ | Egasi + Claude |

**Bajarilgani: 8 / 14.** Claude bajara oladigan qismning hammasi tayyor; qolgan 8 tasi egasi, ekspert yoki mijozga bog'liq.

## 8. Muddat (taxmin emas — bog'liqliklar bilan)

| Bosqich | Davomiyligi | Bog'liq |
|---|---|---|
| Q-1: zaxira, qo'llash, Admin qabul sinovi (1–7) | ~1 soat | Faqat ruxsat |
| Admin: qoralama darslar, videolar | Kontent tayyor bo'lsa — 1 kun | Mijoz kontenti (D-61) |
| Ekspert ko'rigi | **Noma'lum** — ekspert hali tanlanmagan | Egasi |
| Ekspert tuzatishlari (yangi migratsiya, testlar, CI) | 1–2 kun | Ekspert xulosasi |
| Talabalar uchun ochish (8–14) | 1 kun | Yuqoridagilar |

Asosiy lokal muhitda Admin uchun ishlashi — ruxsat berilgan kuni. Talabalar uchun to'liq ishga tushish — ekspert xulosasi kelgandan keyin 2–3 kun. Production — alohida infratuzilma qarorlari (server, gateway G-1…G-3, TD-1); muddat aytib bo'lmaydi.
