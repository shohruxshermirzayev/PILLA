# AI multi-agent arxitekturasi

Holat: loyiha (Phase 4). Provayder qatlamining skeleti yozilgan (`apps/ai`, [M6_REPORT.md](M6_REPORT.md)): shartnoma, adapterlar qobig'i, shlyuz, `/ai/health`; jonli API bilan tekshirilmagan (Q-04). Orkestrator, agentlar va RAG hali yozilmagan. Talablar CONFIRMED, texnik yechimlar PROPOSED.

## 1. Qatlamlar

```mermaid
flowchart TB
  N[Next.js server] -->|ichki token + foydalanuvchi| O[Orkestrator]
  O --> A1[Tilshunoslik]
  O --> A2[Metodika]
  O --> A3[Dars rejasi]
  O --> A4[Test va imtihon]
  O --> A5[Video tahlil]
  O --> A6[Ilmiy tadqiqot]
  O --> A7[Portfolio va loyiha]
  A1 & A2 & A3 & A4 & A5 & A6 & A7 --> AU[Auditor]
  AU -->|tuzatish so'rovi| O
  AU -->|hal bo'lmasa| H[Inson: Expert / Admin]
  O & A1 & A2 & A3 & A4 & A5 & A6 & A7 & AU --> P[Provayder qatlami]
  P --> G[Gemini] & OA[OpenAI] & C[Claude]
  A1 & A2 & A4 & A6 --> R[RAG: tasdiqlangan manbalar]
```

## 2. Provayder qatlami

| Talab | Yechim |
|---|---|
| Bitta interfeys | `generate`, `stream`, `embed`, `transcribe` amallari; har bir provayder uchun adapter |
| Tanlov | Admin asosiy va zaxira provayderni belgilaydi; vazifa turi → model jadvali (`ai_model_routes`) |
| Ishonchlilik | Vaqt chegarasi, cheklangan qayta urinish, tezlik chegarasi; zaxiraga faqat xato yoki vaqt tugaganda o'tiladi |
| Halollik | Provayder ishlamasa, foydalanuvchiga aniq xato ko'rsatiladi; boshqa model javobi "asl javob" sifatida yashirincha berilmaydi |
| Qayd | Har bir chaqiruv: provayder, model, kirish va chiqish tokenlari, taxminiy narx, kechikish, xato |
| Kalitlar | Faqat serverda (FastAPI muhit o'zgaruvchilari yoki shifrlangan sozlama); brauzerga hech qachon chiqmaydi |
| Budjet | Foydalanuvchi, vazifa, kun va oy bo'yicha chegaralar; chegaraga yetganda so'rov rad etiladi va Admin xabardor qilinadi |

## 3. Orkestrator

Vazifalari: so'rovni tushunish, rejaga bo'lish, agent tanlash, topshiriqlarni berish, natijalarni yig'ish, ziddiyatlarni hal qilish, qo'shimcha ish so'rash, yakuniy javob, ijro va xarajatni kuzatish.

| Cheklov | Boshlang'ich qiymat (sozlanadi) |
|---|---|
| Delegatsiya chuqurligi | 3 |
| Bitta vazifada asbob chaqiruvlari | 20 |
| Bitta vazifa vaqti | 120 s (video tahlil — fon vazifasi) |
| Bitta vazifa narxi | Admin belgilaydi |
| Qayta urinishlar | 2 |
| Bekor qilish | Foydalanuvchi yoki Admin istalgan vaqtda |

Har bir vazifaning holati (`agent_tasks`: queued, running, waiting_review, done, failed, cancelled, escalated) va agentlar o'rtasidagi har bir tuzilgan xabar (`agent_messages`) saqlanadi.

## 4. Agentlar

| Agent | Vazifasi | Asboblar |
|---|---|---|
| Tilshunoslik | Ona tili qoidalari, tahlil, misollar | RAG, imlo qoidalari |
| Metodika | Pedagogik usullar, tavsiyalar | RAG |
| Dars rejasi | I moduli materiallari | RAG, shablonlar |
| Test va imtihon | Savol va izoh yaratish (AI belgisi bilan), javob tahlili | Savollar banki (o'qish) |
| Video tahlil | Dars bosqichlari, faollik, kuzatuv xaritasi bo'yicha dastlabki tahlil | Transkripsiya, kadrlar (rozilik bo'lsa) |
| Ilmiy tadqiqot | Manba topish va xulosa (faqat tasdiqlangan manbalar) | RAG |
| Portfolio va loyiha | Portfolio va loyihaga fikr | Talabaning o'z fayllari |
| Auditor | Mustaqil tekshiruv (5-bo'lim) | RAG, boshqa agentlar natijalari |

Agentlar erkin suhbatlashmaydi: xabar formati JSON sxemasi bilan belgilangan (vazifa, kirish, natija, dalillar, ishonch toifasi, ochiq savollar).

## 4a. O'zaro baholash va qayta ishlash

| Qadam | Tavsif |
|---|---|
| Tekshiruvchi tayinlash | Muhim natija uchun orkestrator ikkinchi agentni tekshiruvchi qiladi: Dars rejasi → Metodika va Tilshunoslik; Test → Tilshunoslik; Video tahlil → Metodika; Tadqiqot → Auditor |
| Xulosa | Tekshiruvchi tuzilgan javob qaytaradi: `qabul`, `tuzatish kerak` (sabab va dalil bilan) yoki `rad` |
| Qayta ishlash | `tuzatish kerak` bo'lsa natija muallif agentga qaytadi; bitta natija uchun ko'pi bilan 2 marta |
| Ziddiyat | Agentlar zid xulosa bersa, ikkala versiya va dalillar saqlanadi va Auditorga uzatiladi |
| Eskalatsiya | Auditor ham hal qila olmasa — inson (Expert yoki Admin) navbati |

## 5. Auditor-agent

- Faktlar izchilligini, manba mavjudligini, asossiz da'volarni, agentlar o'rtasidagi ziddiyatlarni tekshiradi.
- Dalil sifatini baholaydi va tuzatish so'raydi.
- Ishonch **toifa** bilan beriladi, foiz bilan emas: "manba bilan tasdiqlangan", "qisman tasdiqlangan", "manbasiz", "ziddiyatli". Har birining izohi bor.
- Hal bo'lmagan masala ruxsatli inson (Expert yoki Admin) navbatiga uzatiladi.

## 6. Inson nazorati

AI hech qachon mustaqil ravishda rasmiy baho, sertifikat, tadqiqot xulosasi yoki institutsional tasdiq chiqarmaydi. Oqim: AI dastlabki tahlil → Expert → kerak bo'lsa Admin. Har bir inson qarori va keyingi o'zgarish auditlanadi.

## 7. Mentor xulqi

- Tushunarli o'zbek tilida (uz-Latn, uz-Cyrl, ru, en) tushuntiradi.
- Mustaqil fikrlashga yo'naltiradi: akademik topshiriqni talaba o'rniga to'liq bajarmaydi.
- Talabaning o'z ishi va AI yaratgan matnni ajratadi.
- Shaxsiy xotira: talaba ko'radi, tahrirlaydi, o'chiradi; tadqiqot ma'lumotidan alohida; boshqa talabaga ko'rinmaydi.

## 8. Ma'lumot va maxfiylik (R-03)

- Provayderga yuborishdan oldin ism, telefon va boshqa identifikatorlar olib tashlanadi yoki almashtiriladi.
- Voyaga yetmaganlar ko'ringan video yoki rasm ota-ona roziligisiz AI'ga yuborilmaydi.
- Provayderlarning "ma'lumotdan o'qitishga ishlatmaslik" sozlamalari yoqiladi.
- Chet elga uzatish qoidasi huquqshunos xulosasidan keyin yakunlanadi (Q-02).

## 9. Bosqichlar

1. Provayder qatlami, xarajat qaydi, budjet.
2. Bitta agentli mentor RAG bilan, iqtiboslar.
3. Auditor.
4. Orkestrator va qolgan agentlar.
5. Xotira va adaptiv reja.
6. Hujjat va rasm tahlili.
7. Ovoz.
8. Video tahlil.
9. Virtual pedagogik laboratoriya (matn va ovoz; 3D avatar faqat asoslansa). Simulyatsiya parametrlari: o'quvchi yoshi (1–4-sinf), bilim darajasi, xulq turi, alohida ehtiyojlar. Baholanadi: tushuntirish aniqligi, sinfni boshqarish, savol berish, faollik, tabaqalashtirish, dars maqsadiga erishish, vaqt va baholash usullari — rubrika bilan. Simulyatsiya haqiqiy bolalarni to'liq aks ettirmasligi ochiq aytiladi.
