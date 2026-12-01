# Qolgan ishlarni aniqlash va yakunlash — hisobot

Kim uchun: loyiha egasi. Boshlangan: 2026-12-01 02:40. Holat: **oraliq hisobot (2026-12-01 11:35)** — DB va AI qismi integratsiya qilingan; WEB qismi bloklangan (9-bo'lim).

Asos: `develop` @ `2773e6a`. Hujjatlardagi da'volar kod, testlar va CI bilan solishtirildi; "hujjatda bor" degani "bajarilgan" degani emas.

## 1. Dastlab topilgan tugallanmagan ishlar

Tasnif: **1** — umuman bajarilmagan · **2** — qisman · **3** — placeholder yoki mock · **4** — kod bor, integratsiya yo'q · **5** — testdan o'tmagan yoki xato · **6** — tashqi ruxsat yoki credential sababli bloklangan.

### 1.1. Kirish va hisob (Phase 1)

| Qism | Haqiqiy holat (kod bo'yicha) | Tasnif | Kim / qanday |
|---|---|---|---|
| WEB-02: 404 sahifa JavaScript'siz | Commit qilinmagan ish bor; unda `[...rest]/page.tsx` o'chirilgan — o'chirishga ruxsat yo'q | 2 | WEB: fayl o'chirmasdan yakunlash |
| Seanslar (AUTH-09) | Baza ✅ (DB-01, seansga bog'langan ruxsat); sahifa yo'q | 4 | WEB-03 |
| Xavfsizlik hodisalari, yangi qurilma (AUTH-10) | Baza ✅ (DB-02); server qatlami va sahifa yo'q | 4 | WEB-04 |
| Muassasalarni yuritish | Baza ✅ (DB-03); Admin sahifasi yo'q | 4 | WEB-05 |
| Email tasdiqlash va tiklash (AUTH-05, AUTH-07) | Baza ✅ (DB-04); sahifa yo'q; xat yuborish yo'q | 4 + 6 (SMTP — B-06) | WEB-06: yuborish qatlami interfeys bilan, ishchi rejimda SMTP'siz halol "ishlamaydi" |
| Tech Admin vaqtinchalik kirishi (RBAC-04) | Baza ✅ (DB-05); panel yo'q | 4 | WEB-07 |
| IP saqlash muddati va o'chirish siyosati | Yo'q; IP `security_events` da ochiq saqlanadi | 1 (mexanizm) + 6 (muddat — egasi/huquqshunos, B-05) | DB-08: muddat parametr sifatida, rejalashtirish yoqilmaydi |
| Hisobni o'chirish yoki anonimlashtirish | Yo'q; jadvallarning bir qismiga faqat qo'shiladi | 1 | DB-08 |
| Lokal integratsiya testlari | Migratsiyasiz lokal bazada ishlamaydi (himoya qo'yilgan); 26 ta sinov qoldig'i | 6 (Q-1, o'chirish ruxsati) | BLOCKED; CI'da yuradi |

### 1.2. AI tizimi

| Qism | Haqiqiy holat | Tasnif | Kim / qanday |
|---|---|---|---|
| Pedagogik promptlar (8 vazifa) | Faqat joy egallovchi, ishchi chaqiruvda ishlatib bo'lmaydi | 3 | AI-07: DRAFT qoralamalar; ishchi chaqiruv faqat Expert tasdiqlagandan keyin |
| Claude, OpenAI, Gemini adapterlari | Kod bor, jonli API bilan hech qachon tekshirilmagan; testlar soxta provayder bilan | 4 + 6 (kalitlar — B-07) | AI-08: rasmiy hujjatga muvofiqlik va shartnoma testlari; jonli sinov — BLOCKED |
| Matn yaratish manzili | Ishlaydi, faqat `fake` provayder bilan; Next.js tomonidan ulanmagan | 3 + 4 | Next.js ulanishi — keyingi WEB vazifasi (AI-01 shartnomasi tayyor) |
| Agentlar o'zaro ishlashi (orkestrator, Auditor) | Yo'q: faqat `REVIEWERS` jadvali (kim kimni tekshiradi) | 1 | Phase 4; promptlar tasdiqlangach |
| RAG, bilim bazasi, manba ko'rsatish | Yo'q | 1 | AI-09: manba va iqtibos talabi, retrieval interfeysi; `kb_*` jadvallari va embedding — keyingi bosqich |

### 1.3. Beshta modul (Phase 2–3)

| Modul | Kod bo'yicha | Tasnif | Sabab |
|---|---|---|---|
| Pedagogik kuzatuv | Faqat bosh sahifada tavsif; jadval, sahifa, API yo'q | 1 + 6 | Egasining ochiq qarorlari: 08 (kuzatuv videolari), 06 (Expert biriktirish), 10 (umumiy yadro), 11 (qurish tartibi), 12 (tugallanish). **Hal qilingan qism:** yopiq video saqlash (02) → DB-07 |
| Innovatsion va integratsion amaliy darslar | Yo'q | 1 + 6 | 05 (AI'siz amaliy darslar), 10, 11 |
| Lingvistik bilimlarni mustahkamlash | Yo'q | 1 + 6 | 01 va 09 (Milliy sertifikat formati va simulyatori), 03 (kontent tayyorligi), 04; rasmiy BMBA savollari o'ylab topilmaydi (B-11) |
| Loyiha asosida mustaqil ta'lim (10 000 so'mlik yuklab olish) | Yo'q | 1 + 6 | 10, 11, 12; to'lov — B-09 |
| Amaliyotga joriy qilish | Yo'q | 1 + 6 | 07 (maktab o'qituvchisi bahosi), 08; voyaga yetmaganlar roziligi — B-05 |

Tasdiqlangan baza sxemasida bu modullar uchun faqat **jadval nomlari** bor (ustunlar, qoidalar va birinchi qurilish qamrovi — ochiq ticket'larda). Qurish egasi qarorni `docs/` ga ko'chirgandan keyin boshlanadi (`.scratch/modullar/map.md`). 12 ta ticket'dan 11 tasi ochiq.

### 1.4. To'lov va ilmiy tadqiqot

| Qism | Kod bo'yicha | Tasnif | Sabab |
|---|---|---|---|
| Click va Payme, buyurtma, huquq (entitlement), yuklab olish | Yo'q | 1 + 6 | Merchant hisoblari (B-09); yuklab olinadigan obyekt (loyiha moduli) hali yo'q |
| Tadqiqot: rozilik, psevdonim, tajriba va nazorat guruhlari, o'lchov | Yo'q (`research` sxemasi ham yo'q) | 1 + 6 | Tadqiqot vositalari va guruhlar (B-10), rozilik matni (B-05) |
| Tadqiqot statistikasi | Yo'q | 1 | Ma'lumot yo'q; soxta statistika yaratilmaydi |

## 2. Tuzatilgan xatolar

| Xato | Qayerda topildi | Tuzatish |
|---|---|---|
| Storage `protect_delete` trigger'i testlardagi to'g'ridan-to'g'ri o'chirishni rad etardi (PGlite'da yo'q edi) | CI, run 46578973851 | `3a5d6df`: testlar Storage API'ni taqlid qiladi; PGlite nusxasiga xuddi shu trigger qo'shildi |
| `bigint` haqiqiy PostgreSQL'da string, PGlite'da number | CI annotatsiyasi, run 46581340744 | `d361ec6`: taqqoslash ikkala muhitda bir xil, qo'shimcha tekshiruvlar bilan |
| CI yiqilganda sababni ko'rib bo'lmasdi (jurnal administrator huquqini talab qiladi) | — | `efbc914`: Vitest `github-actions` reporter — yiqilgan test nomi va xatosi ochiq annotatsiyada |
| CI kuzatuvchisi API kvotasi tugaganda (umumiy IP) to'xtab qolardi; qisqa SHA bilan run topilmasdi; nusxalar bir-biriga xalaqit berardi | Orkestrator | Kuzatuvchi Actions veb-sahifasidagi JSON'dan o'qiydi (kvotasiz), to'liq SHA, yagona nusxa qulfi |
| Agentlarga taqiqlangan `git merge` yozilgan edi — DB to'xtadi, AI ruxsat so'rovida qotdi | Koordinator xatosi | Branchlarni koordinator yangilaydi; topshiriqlarda taqiqlangan buyruqlar yo'q |
| WEB-02 dagi saqlangan ishda fayl o'chirish bor edi (ruxsatsiz) | Kod tekshiruvi | Yangi WEB sessiyasiga faylni tiklash va o'chirmasdan hal qilish topshirildi |

## 3. To'ldirilgan funksiyalar (develop'da, CI yashil)

| Funksiya | Vazifa | Qatlam |
|---|---|---|
| Yopiq video saqlash: bucket, RLS, `<user_id>/<uuid>.mp4`, yuklash bayrog'i (standart o'chiq), sozlanadigan chegaralar, audit | DB-07 (D-66) | Baza |
| IP va qurilma ma'lumotini muddat bo'yicha tozalash (`purge_security_events`, muddat — parametr, rejalashtirish yoqilmagan); hisobni qaytarib bo'lmas anonimlashtirish (`anonymize_profile`) | DB-08 | Baza |
| Expert biriktirish: muassasa/guruh × modul, `is_assigned_expert`, niqoblangan talabalar ro'yxati, 5 modul kodi | DB-09 (D-64) | Baza, umumiy paket |
| Maktab o'qituvchisi bahosi hujjati: yopiq bucket, xesh, o'zgarmas yozuv, Expert/Admin ko'rib chiqishi, audit | DB-10 (D-65) | Baza |
| Sinov tozalagichi ixtiyoriy jadvallarsiz | DB-06 | Testlar |
| Prompt qoralamalari (8 vazifa, DRAFT — ishchi chaqiruvda ishlatilmaydi) | AI-07 | AI |
| Claude/OpenAI/Gemini adapterlari: rasmiy hujjatga muvofiqlik va shartnoma testlari; Claude oqim xatosi tasnifi tuzatildi | AI-08 | AI |
| Manba va iqtibos talabi (`citations`, `unknown_citations`, `grounded`), Retriever interfeysi | AI-09 | AI |
| Tana hajmi chegarasi (ASGI middleware), budjetni band qilish, uzilgan oqim | AI-06 | AI |
| Veb ↔ baza rpc kontrakt tekshiruvi (har merge oldidan) | Koordinator | Integratsiya |

## 4. Kim nima bajardi

| Agent | Bajargan |
|---|---|
| DB (Sonnet) | DB-06…DB-10, ikki test tuzatmasi |
| AI (Sonnet) | AI-06…AI-09 |
| WEB (Sonnet) | WEB-02 boshlangan (fayl tiklangan); ruxsat so'rovida to'xtagan |
| 01-A tadqiqoti (yordamchi agent) | `docs/research/MILLIY_SERTIFIKAT_ONA_TILI_FORMAT.md` — egasi tasdiqlamagan |
| Koordinator (egasi-sessiyasi) | Review, regression, kontrakt tekshiruvi, merge, CI, diagnostika, hujjatlar (D-60–D-66, savollar ro'yxati, qarorlar umumlashmasi) |

## 5. Testlar (CI, run 46590128294, `c13d6c2`)

| To'plam | Son |
|---|---|
| Umumiy paket | 208 |
| Baza — PGlite / haqiqiy Supabase | 529 / **560** |
| Veb — birlik / yig'ilgan server / haqiqiy Supabase | 213 / 45 / 30 |
| AI | 281 |
| Eski tizim | 42 |

CI chegaralari haqiqiy songa ko'tarilgan.

## 6. Merge'lar va CI

| Vazifa | Merge | CI |
|---|---|---|
| AI-07 | `6111cf5` | [46576577212](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46576577212) ✅ |
| DB-07 | `46bba34` | [46578973851](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46578973851) ❌ → tuzatildi |
| DB-08…DB-10 + tuzatma | `5860570` | [46580730560](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46580730560) ❌ → tuzatildi |
| Tuzatma 2 | `d7410c1` | [46582304652](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46582304652) ❌ (infratuzilma) → qayta: [46586266545](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46586266545) ✅ |
| AI-08 | navbat | [46587310936](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46587310936) ✅ |
| AI-09 | navbat | [46589136261](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46589136261) ✅ |

## 7. Bloklangan ishlar

| Ish | Sabab |
|---|---|
| WEB-02…WEB-07 | WEB sessiyasi lokal `curl` ruxsat so'rovida; egasi kutishni tanladi |
| Lokal integratsiya va brauzer testlari | Q-1 (lokal bazaga migratsiya); CI'da yuradi |
| 26 ta sinov qoldig'i, `~/` fayllari | Egasining ruxsati |
| 5 modul (04, 05 qarorlari amalga oshirilishi) | Umumiy yadro qarori (ticket 10) ochiq; 09, 11, 12 ochiq |
| 01-A natijasi, 03 mijoz javoblari | Egasining tasdig'i |
| To'lov | B-09 |
| Tadqiqot | B-10, B-05 |

## 8. Mock yoki credential talab qiladiganlar

- AI provayderlari: jonli sinov yo'q — kalitlar (B-07). Gemini adapterining bir qismi rasmiy hujjatda tasdiqlanmagan.
- AI matn yaratish faqat `fake` provayder bilan ishlaydi.
- Email yuborish: SMTP yo'q (B-06).
- Pedagogik promptlar: DRAFT, Expert tasdig'i kerak.

## 9. Real tayyorlik darajasi

- **Ishlaydi (brauzerda):** ro'yxatdan o'tish, kirish, Admin tasdig'i, TOTP, foydalanuvchilar, parolni Admin kodi bilan tiklash.
- **Baza tayyor, sahifa yo'q:** seanslar, xavfsizlik hodisalari, muassasalar, email tokenlari, Tech Admin kirishi, video va hujjat saqlash, Expert biriktirish, maktab bahosi, anonimlashtirish.
- **AI:** xavfsiz manzil, budjet, iqtibos tekshiruvi — faqat soxta provayder bilan.
- **Yo'q:** 5 modulning o'quv qismi, to'lov, tadqiqot.
