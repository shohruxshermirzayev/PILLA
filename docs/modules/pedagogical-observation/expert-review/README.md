# P moduli — ekspert koʻrigi paketi

> **QORALAMA — tasdiqlangan ilmiy-metodik material emas.** Quyidagi mazmun sunʼiy intellekt yordamida tayyorlangan. U mustaqil tekshiruvdan oʻtib tuzatilgan, lekin hali birorta ekspert-metodist tomonidan koʻrib chiqilmagan. Ekspert koʻrigi va Admin tasdigʻigacha ilovada hech bir dars eʼlon qilinmaydi; bu talab bazada majburiy.

## Kimga va nima uchun

Paket boshlangʻich taʼlim va ona tili oʻqitish metodikasi boʻyicha ekspert-metodist uchun. Talaba (boʻlajak oʻqituvchi) namuna dars videosini koʻradi va diagnostik xarita boʻyicha tahlil qiladi. Ishni Admin yoki biriktirilgan ekspert rubrika boʻyicha baholaydi. Ekspertdan soʻraladi:
- xarita va rubrikaning pedagogik toʻgʻriligini tasdiqlash yoki tuzatish;
- kerak boʻlsa manbalarni qoʻshish.

## Materiallar

| Fayl | Mazmuni |
|---|---|
| [diagnostic-map.v1.uz.md](diagnostic-map.v1.uz.md) · [ru](diagnostic-map.v1.ru.md) | Kuzatuv xaritasi: 13 boʻlim (10 kuzatuv + 3 yakuniy tahlil), 37 koʻrsatkich, tahlil topshiriqlari va talablar |
| [rubric.v1.uz.md](rubric.v1.uz.md) · [ru](rubric.v1.ru.md) | Rubrika: 7 mezon, vaznlar, 1–4 daraja tavsiflari, natija darajalari |
| [../docs/pedagogical-methodology.md](../docs/pedagogical-methodology.md) | Metodik asoslash: nima uchun shunday tuzilgan, hisoblash formulasi, ochiq savollar (7-boʻlim) |
| [feedback-template.md](feedback-template.md) | Izoh shabloni |

Xarita va rubrika fayllari JSON manbadan avtomatik yaratilgan (`supabase/content/pedagogical-observation/build-review-doc.mjs`). Ilovada koʻrinadigan matn aynan shu. Har bir fayl boshida manbaning xesh boshlanishi bor: izoh qaysi matnga tegishli ekanini shu orqali aniqlash mumkin.

## Nimani tekshirish kerak

Metodika hujjatining 7.1-boʻlimidagi savollar (E-1 … E-10). Eng muhimlari:

1. **Mazmun (E-1):**
   - boʻlim va koʻrsatkichlar boshlangʻich sinf ona tili darslarining haqiqiy amaliyotiga mosmi (savod oʻrgatish, oʻqish, grammatika, imlo, nutq oʻstirish);
   - metodik atamalar toʻgʻrimi;
   - har bir koʻrsatkichni videoda kuzatish mumkinmi.
2. **Rubrika (E-2 … E-4):**
   - vaznlar toʻgʻrimi;
   - daraja tavsiflari bir-biridan aniq farqlanadimi;
   - 88 / 75 / 50 chegaralari maqsadga muvofiqmi.
3. **Talaba uchun qoidalar (E-5 … E-7):**
   - «qisman» taʼrifi;
   - «Bu bosqich darsda boʻlmadi» belgisi;
   - «tegishli emas» uchun izoh kerakmi.
4. **Yosh va tarjima (E-8, E-9):**
   - 6–11 yosh xususiyatlari haqidagi jumlalar;
   - rus va ingliz tilidagi atamalar.

Tavsiya etiladigan sinov (metodika, 6-boʻlim): bitta namuna videoga 3–5 talaba tahlilini ikki ekspert mustaqil baholasin. Daraja farqi koʻpincha 1 dan oshadigan mezonlar tavsifini aniqlashtirish kerak.

## Izoh qanday beriladi

Har bir izohni band kodiga bogʻlang. Masalan:
- koʻrsatkich uchun: `lesson_goal.goal_communicated`;
- rubrika daraja tavsifi uchun: `evidence_quality.3`.

Xulosani [shablon](feedback-template.md) boʻyicha yozing: umumiy xulosa, oʻzgartirish kerak boʻlgan bandlar (hozirgi matn → taklif → asos), qoʻshiladigan yoki olib tashlanadigan bandlar, manbalar.

## Tasdiqlash ilovada qanday bajariladi

1. Tuzatishlar boʻlsa, Admin (yoki modulga biriktirilgan ekspert) **Xarita va rubrika → versiya → Nusxadan yangi versiya** ni bosib, JSON qoralamasini tahrirlaydi.
   - Tasdiqlangan versiya oʻzgarmaydi.
   - Allaqachon topshirilgan ishlar oʻz versiyasi bilan qoladi.
2. Admin **Tasdiqlash** formasiga ekspert koʻrigi yozuvini kiritadi: ekspert ismi va lavozimi, sana, xulosa (10–2000 belgi).
   - Yozuvsiz tasdiqlash bazada rad etiladi.
   - Yozuv versiya sahifasida koʻrinib turadi va audit jurnaliga tushadi.
3. Dars eʼlon qilinishi uchun quyidagilarning hammasi shart:
   - xarita ham, rubrika ham tasdiqlangan;
   - video yuklangan;
   - rozilik tasdiqlangan;
   - videoda voyaga yetmaganlar koʻrinmasligi Admin tomonidan belgilangan (B-05 hal boʻlmaguncha).
