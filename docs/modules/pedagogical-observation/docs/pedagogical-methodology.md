# P moduli — Pedagogik kuzatuv: metodik asos (QORALAMA)

Fayllar:

- Diagnostik xarita: `supabase/content/pedagogical-observation/diagnostic-map.v1.json`
- Baholash rubrikasi: `supabase/content/pedagogical-observation/rubric.v1.json`

## 1. Holat

> **QORALAMA — tasdiqlangan ilmiy-metodik material emas.** Bu hujjat, kuzatuv xaritasi (13 boʻlim, 37 koʻrsatkich) va rubrika (7 mezon) sunʼiy intellekt yordamida tayyorlangan. Ular mustaqil (yana sunʼiy intellekt) tekshiruvdan oʻtib tuzatilgan, lekin **hali birorta ekspert-metodist tomonidan koʻrib chiqilmagan**.

**Tasdiqlash tartibi.** Ilova bu tartibni majburiy qiladi:
1. Ekspert-metodist mazmunni koʻrib chiqadi. Koʻrib chiqish uchun materiallar: [ekspert koʻrigi paketi](../expert-review/README.md).
2. Kerak boʻlsa, tuzatishlar yangi versiyaga kiritiladi.
3. Admin versiyani tasdiqlaydi va ekspert xulosasini (kim, qachon, xulosa) yozadi. Busiz tasdiqlash bazada rad etiladi.

Tasdiqlangan xarita va rubrika boʻlmaguncha birorta dars eʼlon qilinmaydi.

Bu hujjat matnida rasmiy hujjat, standart, muallif yoki statistikaga havola yoʻq. Tasdiqlash jarayonida manbalarni ekspert qoʻshadi. Repozitoriyda manbasi topilmagan daʼvolar matnda «egasi tasdiqlashi kerak» deb belgilangan.

**Manbalar tahlili (2026-12-02):** AI yordamida toʻplangan va tekshirilgan normativ va ilmiy manbalar roʻyxati — [sources-review.md](sources-review.md). Har bir manbada amaldagi holati va tekshirish darajasi bor; ular ekspert koʻrigi uchun **taklif**, tasdiqlangan asos emas. Muhim xulosa: VMQ №187 (2017) amaldagi standart manbai emas; amaldagi boshlangʻich «Ona tili va oʻqish savodxonligi» DTS va dastur matni ochiq manbada topilmadi (ochiq savol E-13).

Ekspert aynan quyidagilarni tekshirishi soʻraladi:

1. Kuzatuv boʻlimlari va koʻrsatkichlar boshlangʻich sinf ona tili darsining haqiqiy amaliyotiga mosmi (savod oʻrgatish, oʻqish, grammatika, imlo, nutq oʻstirish darslari uchun).
2. Koʻrsatkich matnlarida metodik atamalar toʻgʻri ishlatilganmi (masalan, «tovush» va «harf», «bogʻlanishli nutq», «izohli diktant», «tabaqalashtirilgan topshiriq»).
3. Rubrika mezonlarining vaznlari pedagogik ahamiyatga mosmi.
4. Har bir mezon uchun 1–4 daraja tavsiflari bir-biridan aniq farqlanadimi va ularni ekspert bir xil talqin qila oladimi.
5. Natija chegaralari (88 / 75 / 50) maqsadga muvofiqmi.
6. Rus va ingliz tarjimalari metodik jihatdan aniqmi (atamalar mos keladimi).
7. Talaba uchun ish hajmi (taxminan 45–60 daqiqa) realmi.

## 2. Modul maqsadi va kompetensiyalar

**Maqsad:** boʻlajak boshlangʻich sinf oʻqituvchisi namunali ona tili darsini tizimli kuzatish, kuzatganini dalil bilan qayd etish, ona tili oʻqitish metodikasi va 6–11 yoshli (1–4-sinf) bolalarning yosh xususiyatlari nuqtai nazaridan tahlil qilish va asoslangan takliflar berish koʻnikmasini egallaydi.

Quyidagi 10 kompetensiya egasining topshirigʻidagi yoʻnalishlar asosida ifodalangan (**egasi tasdiqlashi kerak:** «10 kompetensiya» va «15 yoʻnalish» soni repozitoriydagi hujjatlarda topilmadi, `docs/MODULE_SPECIFICATIONS.md` faqat maqsad, bosqich, vaqt, metod va oʻquvchi faolligini sanaydi). **Diqqat:** kompetensiyalarning rasmiy roʻyxati repozitoriyda hali yoʻq (qarorlar jurnalidagi O-06 ochiq). Agar egasining roʻyxati boshqacha soʻzlangan boʻlsa, jadval shu roʻyxatga moslab qayta yoziladi; xarita va rubrika tuzilmasi oʻzgarmaydi.

| № | Kompetensiya | Xarita boʻlimlari | Rubrika mezonlari |
|---|---|---|---|
| 1 | Dars maqsadi va kutilgan natijalarni aniqlay olish | `lesson_goal` | `goal_understanding` |
| 2 | Dars tuzilmasi va bosqichlarini (tashkiliy qism, faollashtirish, yangi mavzu, mustahkamlash, yakun) ajrata olish | `lesson_opening`, `new_topic_explanation`, `time_management` | `observation_accuracy` |
| 3 | Pedagogik jarayonni xolis kuzatish va vaqt belgili dalil bilan qayd etish | barcha kuzatuv boʻlimlari (dalil talabi) | `evidence_quality`, `observation_accuracy` |
| 4 | Ona tiliga xos metod va topshiriqlarni tahlil qilish | `native_language_methods`, `new_topic_explanation` | `methodological_analysis` |
| 5 | Oʻquvchilar nutqiy faoliyatini baholash | `pupil_speech` | `methodological_analysis` |
| 6 | Oʻquvchilar faolligi, mustaqil va hamkorlikdagi ishini tahlil qilish | `independent_collaborative_work`, `pupil_engagement` | `methodological_analysis`, `observation_accuracy` |
| 7 | Yosh xususiyatlari va tabaqalashtirishni hisobga olishni baholash | `teacher_approach` | `methodological_analysis` |
| 8 | Baholash va qayta aloqa sifatini tahlil qilish | `assessment_feedback` | `methodological_analysis` |
| 9 | Metodik muammolarni aniqlash va asoslangan takliflar berish | `lesson_strengths`, `problems_and_improvements` | `problem_identification`, `improvement_justification` |
| 10 | Umumiy pedagogik xulosa chiqarish va kasbiy refleksiya | `overall_conclusion` | `conclusion_reflection` |

## 3. Kuzatuv jarayoni

1. **Koʻrish.** Talaba namuna dars videosini (odatda bitta toʻliq dars — taxminan 45 daqiqa) koʻradi. Zarur boʻlsa toʻxtatib, qaytarib koʻradi.
2. **Vaqt belgili qaydlar.** Koʻrish davomida muhim lahzalarni videoning aniq vaqtiga bogʻlab yozadi: kim, nima dedi yoki qildi. Izoh voqeani tavsiflaydi, baho bermaydi (masalan, «12:40 — oʻqituvchi «olma» soʻzini boʻgʻinlarga ajratishni soʻradi, uch oʻquvchi xato qildi», «yaxshi tushuntirdi» emas).
3. **Xarita.** Talaba 13 boʻlimni toʻldiradi: koʻrsatkichlarni belgilaydi, qaydlarini boʻlimlarga biriktiradi va tahlil matnini yozadi. Bitta qayd bitta boʻlimga biriktiriladi; sintez boʻlimlari yangi qayd talab qilmaydi — ular kuzatuv boʻlimlaridagi qaydlarning vaqt belgilariga tayanadi. Bosqich darsda umuman boʻlmagan boʻlsa (masalan, nazorat darsida yangi mavzu tushuntirilmaydi), talaba boʻlimda «Bu bosqich darsda boʻlmadi» belgisini qoʻyadi va kamida 40 belgida sababini va bosqich kerak edimi-yoʻqligini asoslaydi; koʻrsatkich va dalil talab qilinmaydi.
4. **Topshirish.** Ilova majburiy maydonlarni (tahlil matni uzunligi, biriktirilgan qaydlar soni) tekshiradi. Bu tekshiruv faqat toʻliqlikni nazorat qiladi, mazmunni baholamaydi.
5. **Baholash.** Admin yoki shu talabaga biriktirilgan ekspert (metodist) tahlilni rubrika boʻyicha baholaydi: har bir mezonga 1–4 daraja qoʻyadi va uchta umumiy izoh yozadi — kuchli tomonlar, yaxshilash kerak boʻlgan jihatlar, tavsiyalar. Ishni tuzatish uchun qaytarish ham mumkin («Yaxshilash kerak» majburiy).
6. **Qayta aloqa va qayta topshirish.** Talaba daraja, umumiy natija va baholovchi izohlarini koʻradi. Ish qaytarilsa, talaba tahlilni qayta ishlab, yana topshiradi.

**Vaqt hisobi (taxminiy, video koʻrishdan tashqari):** 37 koʻrsatkichni belgilash — 5–7 daqiqa; 10 kuzatuv boʻlimi tahlili (eng kamida 80–120 belgi) — 25–30 daqiqa; 3 sintez boʻlimi (150–300 belgi) — 15–20 daqiqa. Jami taxminan 45–60 daqiqa. Izohlar koʻrish vaqtida yoziladi, shuning uchun alohida vaqt hisoblanmagan.

## 4. Xarita tuzilmasining asoslanishi

### 4.1. Boʻlimlar

Egasining topshirigʻidagi 15 yoʻnalish (soni egasi tomonidan tasdiqlanishi kerak) 13 boʻlimga joylashtirildi: 10 ta kuzatuv va 3 ta sintez boʻlimi.

| № | Boʻlim (`code`) | Guruh | Koʻrsatkich | Kamida qayd | Kamida belgi | Yoʻnalish |
|---|---|---|---|---|---|---|
| 1 | `lesson_goal` | kuzatuv | 4 | 1 | 100 | 1 |
| 2 | `lesson_opening` | kuzatuv | 3 | 1 | 80 | 2, 3 |
| 3 | `new_topic_explanation` | kuzatuv | 3 | 2 | 120 | 4 |
| 4 | `native_language_methods` | kuzatuv | 6 | 2 | 120 | 5 |
| 5 | `pupil_speech` | kuzatuv | 3 | 2 | 100 | 6 |
| 6 | `independent_collaborative_work` | kuzatuv | 3 | 1 | 80 | 7 |
| 7 | `pupil_engagement` | kuzatuv | 3 | 1 | 80 | 8 |
| 8 | `teacher_approach` | kuzatuv | 4 | 2 | 120 | 9 |
| 9 | `time_management` | kuzatuv | 3 | 2 | 100 | 10 |
| 10 | `assessment_feedback` | kuzatuv | 5 | 2 | 100 | 11 |
| 11 | `lesson_strengths` | sintez | — | 0 | 150 | 12 |
| 12 | `problems_and_improvements` | sintez | — | 0 | 300 | 13, 14 |
| 13 | `overall_conclusion` | sintez | — | 0 | 200 | 15 |

Har bir boʻlimning vazifasi:

- **Dars maqsadi** — qolgan barcha tahlil uchun tayanch: maqsadni bilmasdan usul yoki vaqt taqsimotini baholab boʻlmaydi. Talaba maqsadni ona tili darsining yoʻnalishiga (savod oʻrgatish, oʻqish, grammatika, imlo, nutq oʻstirish) bogʻlaydi.
- **Tashkiliy qism va faollashtirish** — boshlangʻich sinfda tashkiliy qism odatda bir necha daqiqa davom etadi va oldingi bilimni faollashtirish bilan uzviy bogʻlanadi, shuning uchun ikki yoʻnalish bitta boʻlimga birlashtirildi (pastga qarang).
- **Yangi mavzuni tushuntirish** — qoida tayyor holda berilganmi yoki til misollaridan keltirib chiqarilganmi, lingvistik maʼlumot toʻgʻrimi («tovush» va «harf» farqi kabi kichik yoshda koʻp uchraydigan chalkashliklar), koʻrgazmalilik bormi.
- **Ona tiliga xos metodlar** — ona tili oʻqitish metodikasining asosiy boʻlimi (tadqiqot mavzusi bilan bogʻliqligini egasi tasdiqlaydi): tovush tahlili, boʻgʻinlab oʻqish, lugʻat ishi, imloviy mashqlar, didaktik oʻyinning taʼlimiy maqsadi.
- **Nutqiy faoliyat** — ona tili darsining asosiy natijalaridan biri oʻquvchi nutqi; toʻliq javob, bogʻlanishli nutq topshirigʻi va oʻquvchi nutqi ulushi alohida kuzatiladi.
- **Mustaqil va hamkorlikdagi ish** — yoʻriqnoma aniqligi, vazifalar taqsimoti, natijalar muhokamasi.
- **Faollik va ishtirok** — kim gapirdi, kim jim qoldi, savollar fikrlashni talab qildimi.
- **Pedagogik yondashuv** — 6–11 yoshli bolalarning yosh xususiyatlari (diqqatning qisqa barqarorligi, harakatga ehtiyoj, koʻrgazmali-obrazli tafakkur), tabaqalashtirish, sinf muhiti va oʻqituvchi nutqining namuna boʻlishi.
- **Vaqtni boshqarish** — talaba qaydlari asosida bosqichlarning vaqt chizigʻini tuzadi; shu sababli bu boʻlim kamida 2 ta qayd talab qiladi.
- **Baholash va qayta aloqa** — mezonlarning oldindan maʼlumligi, qayta aloqaning aniqligi, xatolar bilan ishlash, oʻz-oʻzini va oʻzaro baholash.
- **Kuchli tomonlar**, **Muammolar va takliflar**, **Umumiy xulosa** — kuzatuv boʻlimlaridagi maʼlumotni umumlashtiradi; yangi kuzatuv emas, sintez talab qilinadi.

### 4.2. Nima birlashtirildi va nima uchun

- **2 + 3 → `lesson_opening`.** Boshlangʻich sinf darsida tashkiliy qism va oldingi bilimni faollashtirish vaqt jihatidan qisqa va bir-biriga uzviy bogʻlangan. Alohida boʻlim talabani bir xil 3–5 daqiqalik lavha haqida ikki marta yozishga majbur qilardi.
- **13 + 14 → `problems_and_improvements`.** Taklif faqat aniq muammoga javob boʻlgandagina maʼnoli. Alohida boʻlimlarda talaba muammoni ikki marta qayta yozishi yoki taklifni muammodan uzib qoʻyishi mumkin edi. Birlashgan boʻlimda qatʼiy tartib bor: kuzatilgan voqea (vaqt) → koʻrsatkich → sabab → oʻquvchilarga taʼsiri → muqobil harakat → kutilgan natija. Rubrikada esa muammo va taklif alohida mezon bilan baholanadi, shuning uchun birlashtirish baholash aniqligini kamaytirmaydi.
- **Kuchli tomonlar (12) alohida qoldirildi**, chunki aks holda talabalar faqat kamchilik izlashga moyil boʻladi; muvozanatli tahlil ijobiy amaliyotni ham dalil bilan koʻrsatishni talab qiladi.
- **Takrorlanishga yoʻl qoʻyilmadi:** masalan, «tushunilganlikni tekshirish» (`understanding_checked`) va «xatolar bilan ishlash» faqat `assessment_feedback` boʻlimida; «mustahkamlash» (`consolidation_practice`) va «yozuv gigiyenasi» (`writing_hygiene`) — `native_language_methods` boʻlimida; «oʻqituvchi nutqi namunasi» faqat `teacher_approach` boʻlimida; «koʻrgazmali vositalar» faqat `new_topic_explanation` boʻlimida; «didaktik oʻyin» faqat `native_language_methods` boʻlimida. Koʻrsatkich kodlari butun xarita boʻyicha yagona.

### 4.3. Nega toʻrt xil belgi: kuzatildi / qisman / kuzatilmadi / tegishli emas

- **Ikki xil belgi (ha/yoʻq) yetarli emas:** sinfda koʻp hodisalar qisman roʻy beradi (masalan, maqsad aytildi, lekin oʻquvchi harakati orqali emas). «Qisman» belgisi talabani nozik farqni koʻrishga oʻrgatadi va ekspert uchun kuzatuv aniqligining koʻrsatkichi boʻladi.
- **«Tegishli emas»** alohida kerak, chunki har bir darsda har bir koʻrsatkich boʻlishi shart emas (masalan, oʻqish darsida guruh ishi rejalashtirilmagan boʻlishi mumkin). Usiz talaba «kuzatilmadi» belgisini qoʻyib, oʻqituvchini notoʻgʻri ayblashi mumkin edi.
- **Koʻrsatkichlar ball bermaydi.** Ular talabaning kuzatuvini tuzilmalashtiradi va ekspert uchun tahlilning izchilligini tekshirish vositasi boʻladi. Ball faqat rubrika orqali, ekspert tomonidan qoʻyiladi.

### 4.4. Nega dalil majburiy

Metodik tahlilning asosiy xavfi — subyektiv baho («dars yaxshi oʻtdi»). Har bir kuzatuv boʻlimi (bosqich darsda boʻlgan boʻlsa) kamida bitta vaqt belgili qaydni talab qiladi; tushuntirish, metodlar, nutq, pedagogik yondashuv, vaqt va baholash boʻlimlarida kamida ikkita, chunki ularda bitta lahzadan umumiy xulosa chiqarish xavfi yuqori. Shunday qilib har bir xulosa quyidagi zanjirga bogʻlanadi:

**kuzatilgan voqea → video vaqti → pedagogik dalil → talabaning tahlili.**

Dalil talabi baholovchiga ham qulay: baholash sahifasida har bir vaqt belgisi videoni shu soniyaga olib boradi. Sintez boʻlimlari yangi qayd talab qilmaydi — ular kuzatuv boʻlimlaridagi qaydlarning vaqt belgilariga tayanadi; «Muammolar va takliflar» boʻlimida har bir muammo shunday vaqt belgisi bilan yoziladi (koʻrsatma matnida), chunki dalilsiz muammo daʼvosi adolatsiz tanqidga aylanishi mumkin.

`minChars` qiymatlari faqat juda qisqa, mazmunsiz javoblarning oldini oladi; ular sifat mezoni emas. Sifatni rubrika belgilaydi.

## 5. Rubrika va hisoblash modeli

### 5.1. Mezonlar va vaznlar

| Mezon (`code`) | Vazn | Nima uchun shu vazn |
|---|---|---|
| `goal_understanding` — Dars maqsadini tushunish | 10 | Tahlilning boshlangʻich nuqtasi, lekin aniqlash nisbatan sodda vazifa. |
| `observation_accuracy` — Kuzatish aniqligi | 15 | Xolis va toʻgʻri kuzatuvsiz tahlil ishonchsiz; biroq bu hali tahlil emas. |
| `evidence_quality` — Dalillar sifati | 20 | Modulning asosiy talabi — har bir xulosa dalilga tayanishi. |
| `methodological_analysis` — Metodik tahlil sifati | 25 | Eng muhim kasbiy natija: kuzatilganni ona tili metodikasi va yosh xususiyatlari orqali tushuntirish. |
| `problem_identification` — Kuchli tomonlar va muammolarni aniqlash | 10 | Muvozanatli tanqidiy fikrlash: kuchli tomon ham, muammo ham dalil va metodik tahlilga tayanadi. |
| `improvement_justification` — Takliflarning asoslanganligi | 10 | Kuzatuvdan oʻz amaliyotiga koʻprik. |
| `conclusion_reflection` — Yakuniy xulosa va refleksiya | 10 | Yaxlit umumlashtirish va kasbiy refleksiya. |
| **Jami** | **100** | |

Dalillar sifati va metodik tahlil birgalikda 45% ni tashkil etadi: bu modulning «subyektiv baho emas, dalilga asoslangan metodik tahlil» degan asosiy gʻoyasini aks ettiradi. Alohida «rasmiy toʻliqlik» mezoni yoʻq, chunki toʻliqlikni ilova topshirishda tekshiradi; bunga ball berish kuchsiz tahlilni sunʼiy koʻtargan boʻlardi.

### 5.2. Daraja tavsiflarining mantigʻi

Toʻrt daraja: **1 — Boshlangʻich, 2 — Rivojlanayotgan, 3 — Malakali, 4 — Namunali.** Bu analitik rubrika: har bir mezon alohida baholanadi. Tavsiflar quyidagi umumiy tamoyil asosida yozilgan:

- **1** — talab bajarilmagan yoki taassurot va qayta hikoya darajasida;
- **2** — talab qisman bajarilgan: element bor, lekin dalil, aniqlik yoki asoslash yetishmaydi;
- **3** — talab toʻliq va toʻgʻri bajarilgan; bu daraja «qabul qilinadigan kasbiy daraja» hisoblanadi;
- **4** — talabdan yuqori: boʻlimlararo bogʻlanish, muqobillarni solishtirish, ustuvorlik belgilash, oʻz cheklovlarini anglash.

Har bir tavsif kuzatiladigan belgilarga tayanadi (masalan, «har bir asosiy xulosa kamida bitta mos dalilga tayanadi»), «yaxshi», «yetarli» kabi noaniq soʻzlarga emas. Shuning uchun ekspert darajani talaba matnidagi aniq belgilarga qarab tanlaydi.

### 5.3. Formula

Ilova quyidagi formulani ishlatadi (oʻzgartirilmaydi):

**foiz = Σ vazn × (daraja / 4)**

Umumiy natija — foizi `min` qiymatidan katta yoki teng boʻlgan birinchi chegara (chegaralar `min` boʻyicha kamayish tartibida).

**Misol.**

| Mezon | Vazn | Daraja | Hissa |
|---|---|---|---|
| `goal_understanding` | 10 | 3 | 10 × 3/4 = 7,5 |
| `observation_accuracy` | 15 | 3 | 15 × 3/4 = 11,25 |
| `evidence_quality` | 20 | 2 | 20 × 2/4 = 10 |
| `methodological_analysis` | 25 | 3 | 25 × 3/4 = 18,75 |
| `problem_identification` | 10 | 2 | 10 × 2/4 = 5 |
| `improvement_justification` | 10 | 3 | 10 × 3/4 = 7,5 |
| `conclusion_reflection` | 10 | 4 | 10 × 4/4 = 10 |
| **Jami** | 100 | | **70** |

70 ≥ 50, lekin 70 < 75 → **Rivojlanayotgan tahlil**. Bu natija pedagogik jihatdan mantiqiy: aksariyat mezonlar «Malakali» boʻlsa-da, eng katta vaznli mezonlardan biri (dalillar) past, shuning uchun talaba dalillarini kuchaytirib qayta ishlashi kerak.

### 5.4. Natija chegaralari

Barcha mezonlar bir xil darajada boʻlsa, foiz quyidagicha boʻladi: hammasi 1 → 25%, 2 → 50%, 3 → 75%, 4 → 100%. Eng past mumkin boʻlgan foiz 25%. Chegaralar oʻrtacha vaznli darajaga bogʻlab tanlandi:

| `min` | Natija | Oʻrtacha vaznli daraja | Maʼnosi |
|---|---|---|---|
| 88 | Namunali tahlil | ≈ 3,5 va undan yuqori | Mezonlarning katta qismi (vazn boʻyicha) 4-darajada |
| 75 | Malakali tahlil | 3,0 va undan yuqori | Oʻrtacha «Malakali» — qabul qilinadigan kasbiy daraja |
| 50 | Rivojlanayotgan tahlil | 2,0 va undan yuqori | Asos bor, lekin qayta ishlash kerak |
| 0 | Boshlangʻich daraja | 2,0 dan past (25–49%) | Tahlil asosan taassurotga tayangan |

Izoh: foiz kasr boʻlishi mumkin (masalan, 87,5). 87,5 < 88 boʻlgani uchun bu natija «Malakali» hisoblanadi. 88 chegarasi ataylab 87,5 dan yuqori qoʻyildi: «Namunali» natija uchun yarmidan koʻpi emas, vazn boʻyicha aniq koʻpchilik mezonlar 4-darajada boʻlishi kerak.

### 5.5. Kim baholaydi

**Baholashni Admin yoki shu talabaga biriktirilgan ekspert (metodist) bajaradi; oʻz ishini hech kim baholay olmaydi.** Platformada AI yoki avtomatik baholash yoʻq. Ilova faqat ekspert qoʻygan darajalardan yuqoridagi formula boʻyicha vaznli jamini ochiq hisoblaydi va har bir mezonning hissasini koʻrsatadi. Topshirishdagi avtomatik tekshiruv faqat majburiy maydonlar toʻldirilganini nazorat qiladi va ballga taʼsir qilmaydi.

## 6. Qoralamani koʻrib chiquvchi ekspert uchun tavsiyalar

1. **Sinov baholash.** Bitta namuna videoga 3–5 ta talaba tahlilini ikki ekspert mustaqil baholasin. Daraja farqi koʻpincha 1 dan oshadigan mezonlar tavsifini aniqlashtirish kerak.
2. **Koʻrsatkichlarni dars turiga qarab tekshirish.** Savod oʻrgatish (1-sinf), oʻqish, grammatika va imlo, nutq oʻstirish darslari uchun koʻrsatkichlarning qaysilari doim «tegishli emas» boʻlib qolayotganini koʻring. Kerak boʻlsa dars turiga xos qoʻshimcha koʻrsatkich qoʻshish yoki koʻrsatkich matnidagi misollarni almashtirish mumkin.
3. **Atamalar.** Koʻrsatkichlardagi metodik atamalarni amaldagi oʻquv dasturi va darsliklarda ishlatiladigan atamalarga moslang; zarur boʻlsa rasmiy manbalarni metodik hujjatga ekspert qoʻshsin.
4. **Vaznlar.** Agar modulning birinchi bosqichda asosiy maqsadi kuzatish koʻnikmasi boʻlsa, `observation_accuracy` vaznini oshirib, `conclusion_reflection` vaznini kamaytirish mumkin (yigʻindi 100 boʻlib qolishi shart).
5. **Namuna tahlillar.** Har bir daraja uchun qisqa namuna parcha (anchor) tayyorlash ekspertlar orasidagi kelishuvni oshiradi va talabalar uchun ham tushunarli boʻladi.
6. **Tarjimalar.** Rus va ingliz matnlaridagi metodik atamalarni ikki tilni biladigan metodist tekshirsin.

## 7. Ochiq savollar

Savollar kim hal qilishi boʻyicha guruhlangan. «Hozirgi holat» ustunida ilovada hozir qanday ishlashi koʻrsatilgan. Bu yakuniy qaror emas, ishchi variant.

**Har bir savolning toʻliq tahlili:** [expert-review/open-questions.md](../expert-review/open-questions.md). Unda har savol uchun muammo, hozirgi taklif, ilmiy asos, kutiladigan qaror, qaror qabul qilinmasa xavf va tavsiya etilgan yechim bor. Manbalar tahlilidan keyin qoʻshilgan savollar:
- E-11 — kognitiv talab va sinf muhiti koʻrsatkichlari;
- E-12 — «nima koʻrdim / nimani anglatadi»;
- E-13 — amaldagi DTS va oʻquv dasturi.

### 7.1. Ekspert-metodist hal qiladi (mazmun)

| № | Savol | Hozirgi holat | Taʼsiri |
|---|---|---|---|
| E-1 | Boʻlimlar va koʻrsatkichlar boshlangʻich sinf ona tili darslarining haqiqiy amaliyotiga mosmi? Metodik atamalar toʻgʻrimi? | 13 boʻlim, 37 koʻrsatkich (qoralama) | Xarita mazmuni |
| E-2 | Rubrika mezonlarining vaznlari pedagogik ahamiyatga mosmi? | 10/15/20/25/10/10/10 | Bahoning tuzilishi |
| E-3 | 1–4 daraja tavsiflari bir-biridan aniq farqlanadimi va ikki ekspert ularni bir xil talqin qila oladimi? | Tavsiflar yozilgan; sinov baholash (6-boʻlim, 1-band) oʻtkazilmagan | Baholash ishonchliligi |
| E-4 | Natija chegaralari (88 / 75 / 50) maqsadga muvofiqmi? | 88 / 75 / 50 / 0 | Natija darajasi |
| E-5 | «Qisman» belgisining taʼrifi va koʻp daʼvoli koʻrsatkichlarni boʻlish kerakmi? | «Qisman» — koʻrsatkichning bir qismi yoki ayrim lahzalarda | Kuzatish aniqligi mezoni |
| E-6 | «Bu bosqich darsda boʻlmadi» qaysi boʻlimlarda ruxsat etilsin? | Barcha 10 ta kuzatuv boʻlimida, ≥ 40 belgili asoslash bilan | Talaba ish hajmi, dalil talabi |
| E-7 | «Tegishli emas» belgisi uchun izoh majburiy boʻlsinmi? | Majburiy emas | Suiisteʼmolning oldi, ish hajmi |
| E-8 | 6–11 yosh oraligʻi va yosh xususiyatlari haqidagi jumlalar toʻgʻrimi? | 6–11 yosh (1–4-sinf) | Matnlar |
| E-9 | Rus va ingliz tarjimalaridagi metodik atamalar aniqmi? | Tarjima qilingan, metodist tekshirmagan | Ru/en foydalanuvchilar |
| E-10 | Har bir daraja uchun namuna parcha (anchor) kerakmi? | Yoʻq | Ekspertlar kelishuvi |

### 7.2. Loyiha egasi hal qiladi (jarayon va siyosat)

| № | Savol | Hozirgi holat | Taʼsiri |
|---|---|---|---|
| O-1 | Kompetensiyalarning rasmiy roʻyxati (O-06). «10 kompetensiya» va «15 yoʻnalish» qayerdan olingan? | 2-boʻlimdagi jadval — ishchi variant; manbasi repozitoriyda topilmadi | 2-boʻlim jadvali, natija profili |
| O-2 | Qaysi natijada qayta topshirish majburiy? | Baholovchi «Tuzatishga qaytarish» ni tanlaydi; foizga bogʻliq avtomatik qoida yoʻq | Baholash jarayoni |
| O-3 | Qayta topshirishlar soni cheklanadimi? | Koʻpi bilan 50 urinish; har bir urinish va baho tarixda saqlanadi | Oʻsish dinamikasi |
| O-4 | Natija kompetensiya profiliga qanday oʻtadi? | Oʻtmaydi (profil hali yoʻq) | Keyingi modullar |
| O-5 | Kutubxonada qaysi dars turlari boʻladi? Dars turiga xos xarita kerakmi? | Bitta umumiy xarita; dars turi darsga yoziladi | Xarita versiyalari |
| O-6 | Talaba ish hajmi rejalashtirilgan hajmga mosmi? | Xarita 45–60 daqiqa + video koʻrish (~45 daqiqa) | Topshiriq hajmi |
| O-7 | Baholovchi izohi mezon boʻyicha alohida kerakmi? | Uchta umumiy maydon (kuchli tomonlar, yaxshilash, tavsiyalar) | Baholovchi ish hajmi |
| O-8 | Bitta qaydni bir nechta boʻlimga bogʻlash kerakmi? | Bitta qayd — bitta boʻlim; sintez boʻlimlari yangi qayd talab qilmaydi | Interfeys va jadval |
| O-9 | Ekspert koʻrigi qanday rasmiylashtiriladi: tizimdagi Expert hisobi orqalimi yoki tashqi ekspert xulosasini Admin yozadimi? | Admin tasdiqlashda ekspert xulosasini yozadi (majburiy) | Tasdiqlash jarayoni |

### 7.3. Huquqiy (B-05) — hal boʻlmaguncha eʼlon bloklangan

| № | Savol | Hozirgi holat |
|---|---|---|
| H-1 | Voyaga yetmagan oʻquvchilar koʻringan dars videolaridan taʼlim maqsadida foydalanish shartlari (rozilik shakli, saqlash, kirish huquqi) | Admin videoda voyaga yetmaganlar koʻrinmasligini aniq belgilamaguncha dars eʼlon qilinmaydi; «koʻrinadi» deb belgilansa dars yopiladi, video talabaga berilmaydi, fayl oʻchirilmaydi |
| H-2 | Rozilik qanday hujjatlashtiriladi va qayerda saqlanadi? | Ilova faqat Admin tasdigʻini (kim, qachon) yozadi; rozilik hujjatining oʻzi tizimda saqlanmaydi va mavjudligi taxmin qilinmaydi |

### 7.4. Texnik (keyingi bosqich)

| № | Savol | Hozirgi holat |
|---|---|---|
| T-1 | Video kesilmaganligini qanday kafolatlash? | Admin uchun eslatma (yuklash maydonida); avtomatik tekshiruv yoʻq |
| T-2 | Katta videoni yuklash usuli (production) | Server orqali oqim; 300 soniyalik chegara ([D-68 auditi](d68-security-audit.md)) |
