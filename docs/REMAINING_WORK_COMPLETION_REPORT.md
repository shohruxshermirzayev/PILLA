# Qolgan ishlarni aniqlash va yakunlash — hisobot

Kim uchun: loyiha egasi. Boshlangan: 2026-12-01 02:40. Holat: **ish davom etmoqda** — bu fayl har bir bosqichdan keyin yangilanadi; yakuniy bo'limlar (2–9) ish tugagach to'ldiriladi.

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

## 2–9. (Ish tugagach to'ldiriladi)
