# Funksional spetsifikatsiya

Har bir talabda: raqam, faza, holat (✅ bajarildi · ⏳ rejalashtirilgan). Manba: 2-versiya spetsifikatsiya (CONFIRMED), boshqacha ko'rsatilmasa. Modullar tafsiloti: [MODULE_SPECIFICATIONS.md](MODULE_SPECIFICATIONS.md).

## 1. Ro'yxatdan o'tish va kirish (AUTH)

| ID | Talab | Faza | Holat |
|---|---|---|---|
| AUTH-01 | Majburiy va ixtiyoriy maydonlar (BR-01, BR-02) | 1 | ✅ baza, server va forma (4 til; brauzer testlari bilan) |
| AUTH-02 | Username yagona, harf registriga bog'liq emas; qoidalar `packages/shared` | 1 | ✅ (yozish paytida bandlik tekshiruvi bilan) |
| AUTH-03 | Telefon `+998XXXXXXXXX` ga keltiriladi va yagona | 1 | ✅ |
| AUTH-04 | Ariza `pending` holatda; Admin tasdiqlaydi, rad etadi yoki qo'shimcha ma'lumot so'raydi; foydalanuvchiga bildirishnoma | 1 | ✅ ariza, holat sahifasi, Admin arizalar navbati va qarorlar (D-53); ⏳ bildirishnoma |
| AUTH-05 | Email berilsa tasdiqlanadi | 1 | ⏳ |
| AUTH-06 | Kirish username + parol bilan; tasdiqlanmagan hisob faqat ariza holatini ko'radi | 1 | ✅ (baza, server, sahifa; brauzer testlari bilan) |
| AUTH-07 | Parol tiklash: email orqali yoki Admin yaratgan bir martalik kod bilan; Admin parolni ko'rmaydi | 1 | 🔄 Admin kodi: baza qismi ✅ (D-56), server va sahifa ⏳; email orqali ⏳ (AUTH-05, B-06) |
| AUTH-08 | 2FA (TOTP) — ixtiyoriy, Admin va Expert'ga tavsiya (D-67; avval majburiy) | 1 | ✅ hisob sahifasida yoqiladi; yoqilgan bo'lsa kirishda so'raladi va bazada tekshiriladi, brauzer testlari bilan |
| AUTH-09 | Seanslar ro'yxati, masofadan tugatish, avtomatik muddat | 1 | ⏳ |
| AUTH-10 | Yangi qurilmadan kirish haqida ogohlantirish; shubhali faollikni qayd etish | 1 | ⏳ |
| AUTH-11 | Urinishlar chegarasi (kirish, ro'yxat, tiklash) | 1 | ✅ kirish, ro'yxat, username tekshiruvi (D-51); ⏳ tiklash (AUTH-07 bilan) |
| AUTH-12 | Nozik amallar auditga yoziladi | 1 | ✅ ariza, qaror, bloklash, rol berish va olish; ⏳ qolgan oqimlar |

## 2. Rollar va ruxsatlar (RBAC)

| ID | Talab | Faza | Holat |
|---|---|---|---|
| RBAC-01 | 4 rol: Admin, Student, Expert, Technical Administrator | 1 | ✅ bazada (M2) va Admin sahifasida rol berish/olish (D-53) |
| RBAC-02 | Ruxsat serverda va RLS'da | 1 | ✅ (RLS, imtiyozli amallar baza funksiyalarida; server takrorlaydi) |
| RBAC-03 | Expert faqat biriktirilganlarni ko'radi | 1 | ⏳ |
| RBAC-04 | Tech Admin shaxsiy ma'lumotni niqoblangan ko'radi; to'liq kirish vaqtinchalik va auditlanadi | 1 | ✅ niqoblangan ko'rinishlar (M4); ⏳ vaqtinchalik to'liq kirish va Tech Admin paneli |

## 3. Panellar (DASH)

| ID | Talab | Faza |
|---|---|---|
| DASH-01 | Bosh sahifa: hero, 5 modul, AI mentor, videolar, imtihon simulyatori, yutuqlar, statistika, chaqiruvlar | 2 |
| DASH-02 | Student paneli: modullar, shaxsiy reja, AI mentor, imtihonga tayyorlov, kompetensiya xaritasi, grafiklar, reyting, sertifikatlar, xabarlar, portfolio, yutuqlar, tavsiyalar | 2 |
| DASH-03 | Expert paneli: biriktirilgan vazifalar, kutayotgan baholar, AI dastlabki tahlili, rubrika, topshiriqlar, kontent, ruxsat etilgan hisobotlar | 2 |
| DASH-04 | Admin paneli: modulli navigatsiya, kuchli qidiruv va filtrlar; §5 dagi barcha bo'limlar | 2 |
| DASH-05 | Technical Admin paneli: salomatlik, xatolar, deploy, baza, zaxira, unumdorlik | 2 |

## 4. Kontent va o'quv jarayoni (LRN)

| ID | Talab | Faza |
|---|---|---|
| LRN-01 | Modul → kurs → bo'lim → dars; versiyalar; qoralama va nashr | 2 |
| LRN-02 | Elektron ma'ruzalar, jadval va diagrammalar, ishlangan misollar | 3 |
| LRN-03 | Interaktiv mashqlar, mavzu diagnostikasi, xatolar daftari | 3 |
| LRN-04 | Individual va guruh vazifalari, muddatlar, eslatmalar, qayta topshirish, versiyalar, Expert izohlari, kechikish nazorati | 3 |
| LRN-05 | Materiallarga qaytish mumkin; resurslar qattiq qulflanmaydi | 2 |
| LRN-06 | Kompetensiya xaritasi: 4 daraja; doimiy diagnostika | 3–4 |
| LRN-07 | Shaxsiy o'quv rejasi: AI taklif qiladi, talaba va Expert o'zgartiradi; rasmiy bahodan alohida | 4 |

## 5. Baholash va sertifikat (ASM, CRT)

| ID | Talab | Faza |
|---|---|---|
| ASM-01 | Modulga xos rubrikalar | 3 |
| ASM-02 | AI dastlabki tahlil → Expert rubrikasi → Admin | 3–4 |
| ASM-03 | Natija: ball, kompetensiya darajasi, kuchli va zaif tomonlar, tavsiyalar | 3 |
| ASM-04 | Savol manbai belgisi: rasmiy, litsenziyali, ekspert, AI; AI savollari hech qachon "rasmiy BMBA" deb belgilanmaydi | 3 |
| ASM-05 | Ekvivalent pre/post shakllar | 3, 5 |
| CRT-01 | Har modul uchun va yakuniy sertifikat; PDF; QR; noyob raqam; berish, bekor qilish, qayta berish | 3 |
| CRT-02 | Platforma sertifikati davlat hujjatidan aniq ajratiladi | 3 |

## 6. Muloqot va yordam (MSG, NTF, SUP)

| ID | Talab | Faza |
|---|---|---|
| MSG-01 | Faqat Talaba ↔ Admin chat: ro'yxat, o'qilmaganlar, o'qildi belgisi, qidiruv, tarix, biriktirma | 3 |
| MSG-02 | Admin chatga talaba profili orqali kiradi; kirishlar loglanadi | 3 |
| NTF-01 | Bildirishnoma toifalari: hisob, xabar, material, muddat, test, baho, Expert fikri, moderatsiya, to'lov, yutuq, sertifikat, portfolio | 3 |
| NTF-02 | Kanallar: platforma ichida, email (sozlansa), brauzer push (rozilik bilan); Telegram yo'q | 3 |
| SUP-01 | Yordam markazi: AI yordam, Admin xabari, tiketlar (noyob ID, holatlar), FAQ, matn va video qo'llanmalar, statistika | 3 |
| SUP-02 | AI murakkab yoki nozik masalani insonga uzatadi | 4 |

## 7. Rag'bat va reyting (GAM)

| ID | Talab | Faza |
|---|---|---|
| GAM-01 | Reytinglar: modul, test, kompetensiya, loyiha, amaliyot, sertifikat, yutuq; haftalik, oylik, guruh, umumiy | 3 |
| GAM-02 | Reyting vaqt yoki bosishlar soniga emas, o'quv natijasiga asoslanadi | 3 |
| GAM-03 | XP, darajalar, nishonlar, kunlik va haftalik maqsadlar, ketma-ketlik, sinovlar | 3 |
| GAM-04 | Gamifikatsiya akademik bahodan alohida; reytingda tadqiqot guruhi ko'rinmaydi | 3 |

## 8. AI (AI)

[AI_MULTI_AGENT_ARCHITECTURE.md](AI_MULTI_AGENT_ARCHITECTURE.md), [RAG_KNOWLEDGE_BASE.md](RAG_KNOWLEDGE_BASE.md).

| ID | Talab | Faza |
|---|---|---|
| AI-01 | Provayderdan mustaqil qatlam: Gemini, OpenAI, Claude; asosiy va zaxira; vazifaga qarab model | 4 |
| AI-02 | Kechikish, token, narx, xatolarni qayd etish; vaqt chegarasi, qayta urinish, tezlik chegarasi | 4 |
| AI-03 | Orkestrator va 8 agent; chuqurlik, asbob chaqiruvi, vaqt, narx chegaralari; bekor qilish; inson eskalatsiyasi | 4 |
| AI-04 | Auditor-agent: faktlar, manbalar, ziddiyatlar; izohli ishonch toifasi | 4 |
| AI-05 | RAG: faqat tasdiqlangan manbalar; iqtibos; to'qilgan iqtibos yo'q | 4 |
| AI-06 | Multimodal mentor: matn, ovoz, rasm, PDF, Word, PowerPoint, video; uz-Latn, uz-Cyrl, ru, en | 4 |
| AI-07 | Shaxsiy xotira: talaba ko'radi, tahrirlaydi, o'chiradi; tadqiqotdan alohida | 4 |
| AI-08 | Virtual pedagogik laboratoriya (matn va ovoz); simulyatsiya haqiqiy bolalarni to'liq aks ettirmasligi aytiladi | 4 |

## 9. Tadqiqot (RSH)

[SCIENTIFIC_RESEARCH_METHODOLOGY.md](SCIENTIFIC_RESEARCH_METHODOLOGY.md). Faza 5.

## 10. To'lov (PAY)

[PAYMENT_ARCHITECTURE.md](PAYMENT_ARCHITECTURE.md). Faza 6.

## 11. Admin bo'limlari

Foydalanuvchilar, arizalar, modullar, kontent, ekspertlar, loyihalar, to'lovlar, xabarlar, bildirishnomalar, AI provayderlari, bilim bazasi, tadqiqot guruhlari, statistika, sertifikatlar, xavfsizlik, audit, zaxira, monitoring, ruxsatlar.
