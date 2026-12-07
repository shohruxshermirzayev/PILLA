# AI: Gemini API Free tarifi (staging)

Bu hujjat PILLA AI xizmatini (`apps/ai`) Google Gemini API ning **bepul (Free) tarifi** bilan ishlatishni tushuntiradi:
kod nimani kafolatlaydi, egasi nima qilishi kerak va qaysi masalalar hali hal qilinmagan.

Rasmiy manbalar 2026-12-07 da tekshirilgan (ai.google.dev manzillari aistudio.google.com/docs/… ga yo'naltiriladi):
[models](https://ai.google.dev/gemini-api/docs/models), [pricing](https://ai.google.dev/gemini-api/docs/pricing),
[rate-limits](https://ai.google.dev/gemini-api/docs/rate-limits), [billing](https://ai.google.dev/gemini-api/docs/billing),
[terms](https://ai.google.dev/gemini-api/terms) (amal qilish sanasi: 2026-03-23). Google bu sahifalarni o'zgartirib
turadi: ishga tushirishdan oldin qayta tekshiring.

## 1. Rasmiy hujjatlardan aniqlanganlar

| Masala | Rasmiy hujjatda | Bizning qaror |
|---|---|---|
| Barqaror (Stable) Flash modellari | `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite` | — |
| Free tarifda kirish **va** chiqish «Free of charge» | `gemini-3.5-flash-lite`, `gemini-3.6-flash` (narxlar sahifasining to'liq o'qilgan qismida). `gemini-3.8-flash` da faqat kirish ko'rindi | Faqat shu ikki model ruxsat etilgan (`GEMINI_FREE_MODELS`). Standart: `gemini-3.5-flash-lite` |
| Limitlar qanday hisoblanadi | RPM, TPM (kirish), RPD; **loyiha bo'yicha, kalit bo'yicha emas**. Birortasidan oshsa — xato | Butun xizmat bo'yicha umumiy daqiqalik va kunlik chegara majburiy |
| Free tarifning aniq sonlari | Hujjat sahifasida Flash modellari uchun son **ko'rsatilmagan**; loyihaning limiti AI Studio'da ko'rinadi (aistudio.google.com/rate-limit) | Sonni egasi AI Studio'dan oladi va `AI_GLOBAL_*` ni undan past qo'yadi |
| Kunlik limit yangilanishi | RPD Tinch okeani vaqti bilan yarim tunda | Bizning kunlik hisob ham shunday (Toshkentda ~12:00 yoki 13:00) |
| Muvaffaqiyatsiz so'rov | 4xx/5xx ham kvotadan hisoblanadi (token to'lanmaydi) | Free'da 429 dan keyin qayta urinilmaydi; har bir urinish kunlik hisobga yoziladi |
| Free → pullik | Avtomatik o'tish yo'q: Cloud Billing ulanib, oldindan to'lov qilinishi kerak. Billing ulangandan keyin tarif bosqichlari avtomatik oshadi | Billing'ni **ulamang**. Kodda pullik provayder aniq ruxsatsiz ishga tushmaydi |
| Ma'lumotdan foydalanish | Free (Unpaid) xizmatlarda yuborilgan matn va javoblar Google mahsulotlarini yaxshilash uchun ishlatiladi; **inson sharhlovchilar o'qishi mumkin**. «Do not submit sensitive, confidential, or personal information to the Unpaid Services.» | Shaxsiy ma'lumotni almashtirish majburiy; foydalanuvchiga ogohlantirish; talabalarning maxfiy ma'lumoti yuborilmaydi (3-bo'lim) |
| Yosh va foydalanish turi | API'dan foydalanuvchi 18 yoshdan katta bo'lishi kerak; xizmat professional/biznes maqsadlar uchun | Hal qilinmagan — 5-bo'lim |
| Hudud | EEA, Shveytsariya, Buyuk Britaniyadagi foydalanuvchilarga xizmat qiladigan ilovalar uchun pullik tarif majburiy; API faqat «mavjud hududlarda» | O'zbekiston ro'yxatdaligi tekshirilmagan — 5-bo'lim |

## 2. Kod nimani kafolatlaydi (`apps/ai`)

Sozlama noto'g'ri bo'lsa AI xizmati **ishga tushmaydi** va faqat o'zgaruvchi nomini aytadi (qiymatini emas).

* **Faqat bepul tarif.** `AI_GEMINI_TIER=free` (standart). Model `GEMINI_FREE_MODELS` dan bo'lishi shart.
* **Pullik tarifga avtomatik o'tish yo'q.** `claude`, `openai` va `AI_GEMINI_TIER=paid` asosiy provayder sifatida ham, zaxira
  sifatida ham faqat `AI_ALLOW_PAID_PROVIDERS=true` bilan yoqiladi (standart: `false`). Gemini Free ishlamay qolsa, zaxira
  faqat bepul lokal provayder (`ollama`) bo'lishi mumkin.
* **Kalit serverda.** `GEMINI_API_KEY` faqat AI xizmati muhitida turadi. U `x-goog-api-key` sarlavhasida yuboriladi,
  URL'da emas. `SecretStr` sifatida saqlanadi: xato xabarlarida, `/ai/health` javobida va jurnalda chiqmaydi
  (`tests/test_gemini_free.py`). Brauzer AI xizmatiga to'g'ridan-to'g'ri murojaat qilmaydi: Next.js serveri HMAC imzo
  bilan chaqiradi.
* **Shaxsiy ma'lumotni almashtirish majburiy** (`AI_PII_SCRUB_ENABLED=true`). Email, telefon, pasport raqami va so'rovda
  berilgan ismlar `⟦TUR_n⟧` belgisiga almashtiriladi va javobda qaytariladi. Bu **to'liq anonimlashtirish emas**: erkin
  matndagi manzil, maktab nomi, ko'rsatilmagan ism topilmaydi (`pii.py`).
* **Chegaralar** (barchasi Free bilan majburiy):
  * `AI_RATE_LIMIT_PER_MINUTE` — bitta foydalanuvchi uchun;
  * `AI_GLOBAL_REQUESTS_PER_MINUTE` — butun xizmat uchun;
  * `AI_GLOBAL_DAILY_REQUESTS` — butun xizmat uchun, **provayder chaqiruvlari** bo'yicha. Bitta mentor savoli 11 tagacha
    chaqiruvni band qiladi; yakunda haqiqatan ketgani, qayta urinishlar bilan birga, yoziladi.
  * Hisob `AI_USAGE_DB_PATH` (SQLite) faylida saqlanadi: qayta ishga tushganda kunlik hisob nolga tushmaydi.
* **Kvota tugaganda tushunarli xabar.** Bizning kunlik chegara yoki Google'ning 429 javobi `429 ai_quota_exhausted`
  qaytaradi. Mentor sahifasi shunday deydi: «Bugungi bepul AI so'rovlari limiti tugadi. Limit Toshkent vaqti bilan
  taxminan 12:00–13:00 da yangilanadi». Bizning chegarada `Retry-After` ham beriladi. Kvota tugaganda pullik
  provayderga o'tilmaydi.
* **Jurnal.** Uvicorn access log o'chiq. Xatolarda faqat xato turi yoziladi; savol matni, kalit va javob yozilmaydi.

## 3. Gemini Free'ga nima yuboriladi va nima yuborilmaydi

Hozir AI xizmatini faqat **AI mentor** (`/mentor`) chaqiradi. Unga talaba yoki o'qituvchi o'zi yozgan savol va tanlangan
daraja yuboriladi. Talabalar ro'yxati, baholar, insho/portfolio fayllari, kuzatuv hisobotlari va profil ma'lumotlari AI
xizmatiga **yuborilmaydi**: kodda bunday chaqiruv yo'q.

Qoida: talabalarning maxfiy ma'lumotlari Gemini Free'ga yuborilmaydi. Yangi AI funksiyasi (masalan, inshoni tekshirish)
qo'shishdan oldin bu hujjat va huquqiy tahlil (`docs/legal/AI-PRIVACY-AND-PERSONAL-DATA.md`) qayta ko'rib chiqilishi
kerak. Bunday funksiya Free tarifda ishlatilmasligi kerak, chunki Google matnni o'qishi va mahsulotlarini yaxshilashda
ishlatishi mumkin.

Mentor maydonidagi ogohlantirish: «Savol tashqi AI xizmatiga yuborilishi mumkin: shaxsiy ma'lumot (ism, telefon, manzil,
baholar, sog'liq haqida) yozmang.»

## 4. Egasi bajaradigan qadamlar (staging)

1. Google AI Studio'da **alohida loyiha** oching va unga Cloud Billing **ulamang**.
2. Shu loyihada API kalit yarating. Kalitni **faqat** serverning maxfiy sozlamalariga `GEMINI_API_KEY` sifatida
   kiriting. Uni chatga, repozitoriyga yoki tiketga yozmang.
3. aistudio.google.com/rate-limit sahifasida tanlangan model (`gemini-3.5-flash-lite`) uchun RPM va RPD ni ko'ring.
4. AI xizmati sozlamalarini kiriting:
   ```
   AI_PRIMARY_PROVIDER=gemini
   AI_GEMINI_TIER=free
   AI_GEMINI_MODEL=gemini-3.5-flash-lite
   AI_PII_SCRUB_ENABLED=true
   AI_RATE_LIMIT_PER_MINUTE=3
   AI_GLOBAL_REQUESTS_PER_MINUTE=<Google RPM dan past, masalan 70%>
   AI_GLOBAL_DAILY_REQUESTS=<Google RPD dan past, masalan 80%>
   AI_USAGE_DB_PATH=/data/ai-usage.sqlite3
   AI_ALLOW_PAID_PROVIDERS=false
   AI_MAX_RETRIES=1
   ```
5. `GET /ai/health` → `"ready": true`, `"gemini_tier": "free"`, `"paid_providers_allowed": false` ekanini tekshiring.

## 5. Hal qilinmagan masalalar (egasi va huquqshunos qarori kerak)

* **Mentor ko'rsatmalari (promptlar) hali Expert tomonidan tasdiqlanmagan.** Qoralama promptlarga faqat lokal provayder
  bilan ruxsat bor (`AI_ALLOW_DRAFT_PROMPTS`). Shuning uchun Gemini bilan mentor promptlar tasdiqlanmaguncha «ekspert
  tasdig'ini kutmoqda» deydi. Bu ataylab qilingan: tasdiqlanmagan ko'rsatma bilan tashqi xizmatga talaba savollari
  yuborilmaydi.
* **18 yosh va «consumer use».** Google shartlariga ko'ra API'dan foydalanuvchi (ya'ni PILLA operatori) 18 yoshdan
  katta bo'lishi kerak va xizmat professional maqsad uchun. PILLA foydalanuvchilari orasida voyaga yetmaganlar
  bo'lishi va ta'lim platformasi shartlardagi «consumer use» ga kirish-kirmasligi **huquqshunos tomonidan
  baholanmagan**.
* **Free tarifda matnni Google ko'radi.** Shaxsiy ma'lumotni almashtirish erkin matndagi barcha shaxsiy ma'lumotni
  topmaydi. Real foydalanuvchilar bilan ishlashdan oldin pullik tarif (ma'lumot mahsulotni yaxshilashga
  ishlatilmaydi) yoki lokal model kerakmi — egasi qaror qiladi.
* **Chegaradan tashqariga uzatish.** Savol AQSh kompaniyasi serverlariga ketadi. O'zbekiston shaxsga doir ma'lumotlar
  qonunchiligi bo'yicha bu qanday rasmiylashtirilishi (rozilik, xabardor qilish) `docs/legal/` dagi tahlilda yoritilgan
  va huquqshunos tasdig'ini kutadi.
* **O'zbekiston «available regions» ro'yxatida bormi** — tekshirilmagan (docs/available-regions sahifasi o'qilmagan).
