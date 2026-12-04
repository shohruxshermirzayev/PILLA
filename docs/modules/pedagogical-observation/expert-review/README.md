# P moduli — ekspert koʻrigi paketi

> **QORALAMA — tasdiqlangan ilmiy-metodik material emas.** Quyidagi mazmun sunʼiy intellekt yordamida tayyorlangan. U mustaqil tekshiruvdan oʻtib tuzatilgan, lekin hali birorta ekspert-metodist tomonidan koʻrib chiqilmagan. Ekspert koʻrigi va Admin tasdigʻigacha ilovada hech bir dars eʼlon qilinmaydi; bu talab bazada majburiy.

## Kimga va nima uchun

Paket boshlangʻich taʼlim va ona tili oʻqitish metodikasi boʻyicha ekspert-metodist uchun. Talaba (boʻlajak oʻqituvchi) namuna dars videosini koʻradi va diagnostik xarita boʻyicha tahlil qiladi. Ishni Admin yoki biriktirilgan ekspert rubrika boʻyicha baholaydi. Ekspertdan soʻraladi:
- xarita va rubrikaning pedagogik toʻgʻriligini tasdiqlash yoki tuzatish;
- kerak boʻlsa manbalarni qoʻshish.

## Materiallar (yuborish roʻyxati)

Ekspertga quyidagi tartibda yuboriladi. Hammasi shu repozitoriyda; PDF yoki Word kerak boʻlsa, Markdown fayllardan oʻzgartiriladi.

| № | Fayl | Mazmuni | Majburiy |
|---|---|---|---|
| 1 | Shu fayl (README) | Paket tavsifi, nima soʻralyapti, tasdiqlash tartibi | Ha |
| 2 | [diagnostic-map.v1.uz.md](diagnostic-map.v1.uz.md) · [ru](diagnostic-map.v1.ru.md) | Kuzatuv xaritasi: 13 boʻlim (10 kuzatuv + 3 yakuniy tahlil), 37 koʻrsatkich, tahlil topshiriqlari va talablar | Ha |
| 3 | [rubric.v1.uz.md](rubric.v1.uz.md) · [ru](rubric.v1.ru.md) | Rubrika: 7 mezon, vaznlar, 1–4 daraja tavsiflari, natija darajalari | Ha |
| 4 | [open-questions.md](open-questions.md) | **Barcha ochiq savollar** (metodika 7-boʻlimi): muammo, hozirgi taklif, ilmiy asos, kutiladigan qaror, xavf, tavsiya | Ha |
| 5 | [../docs/pedagogical-methodology.md](../docs/pedagogical-methodology.md) | Metodik asoslash: nima uchun shunday tuzilgan, hisoblash formulasi | Ha |
| 6 | [../docs/sources-review.md](../docs/sources-review.md) | Normativ va ilmiy manbalar: amaldagi holati va tekshirish darajasi (AI toʻplagan, ekspert tekshiradi) | Tavsiya |
| 7 | [proposed-v2-changes.md](proposed-v2-changes.md) | Manbalarga tayangan aniq takliflar (v1 ga kiritilmagan): matnni tushunish, kognitiv talab, tahlilning uch qadami | Tavsiya |
| 8 | [feedback-template.md](feedback-template.md) | Xulosa shabloni | Ha |

Xarita va rubrika fayllari JSON manbadan avtomatik yaratilgan (`supabase/content/pedagogical-observation/build-review-doc.mjs`). Ilovada koʻrinadigan matn aynan shu. Har bir fayl boshida manbaning xesh boshlanishi bor: izoh qaysi matnga tegishli ekanini shu orqali aniqlash mumkin.

| Manba | SHA-256 (2026-12-02) |
|---|---|
| `diagnostic-map.v1.json` | `36e4dcdc02d0837c70f18c8f85bf9695ec6046e9de4a4d91dda03f7edd3e70d1` |
| `rubric.v1.json` | `08a291b4d1108f958299d8e24c0bcbd1fe2ead9267a9ac049409d9b9dcf10328` |

**Yuborish va rasmiy tasdiq Claude tomonidan bajarilmaydi.** Ekspertni tanlash, paketni yuborish va ekspert roziligini olish — loyiha egasining ishi. Ekspert nomi hech qayerda toʻqilmaydi.

### Mazmundagi oʻzgarishlar (ekspertga maʼlum boʻlishi uchun)

| Sana | Oʻzgarish | Sabab |
|---|---|---|
| 2026-12-02 | Pedagogik tekshiruv (AI) natijasida: `problem_identification` mezoni «Kuchli tomonlar va muammolarni aniqlash» deb kengaytirildi; `understanding_checked`, `consolidation_practice`, `writing_hygiene` koʻrsatkichlari qoʻshildi; yosh 6–11; «Qisman» va «Bosqich darsda boʻlmadi» taʼriflari kirish matnida | Mustaqil pedagogik tekshiruv (testlar hisoboti) |
| 2026-12-02 | Rubrika natija tavsiflari: bosh harf; «Boshlangʻich» va «Rivojlanayotgan» tavsiflari yakuniy baho bilan ziddiyatsiz («qayta topshiring» faqat ish qaytarilganda) | UX tekshiruvi |

### Ekspertga xat (qoralama — egasi toʻldiradi va oʻzi yuboradi)

> Hurmatli [ism-sharif],
>
> «PILLA» platformasining «Pedagogik kuzatuv» moduli uchun boshlangʻich sinf ona tili darsini kuzatish xaritasi va tahlilni baholash rubrikasini ekspert sifatida koʻrib chiqishingizni soʻraymiz. Materiallar sunʼiy intellekt yordamida tayyorlangan qoralama boʻlib, hali birorta mutaxassis tomonidan tasdiqlanmagan; sizning xulosangizsiz ular foydalanishga chiqarilmaydi.
>
> Ilova qilingan paketda: kuzatuv xaritasi, rubrika, ochiq savollar roʻyxati, metodik asoslash, manbalar tahlili va xulosa shabloni. Xulosani shablon boʻyicha, har bir izohni band kodiga bogʻlab yozishingizni soʻraymiz. Taxminiy hajm: [..] soat. Muddat: [..].
>
> Hurmat bilan, [ism-sharif, lavozim, aloqa]

## Nimani tekshirish kerak

Metodika hujjatining 7.1-boʻlimidagi savollar (E-1 … E-13, toʻliq tahlil — [open-questions.md](open-questions.md)). Eng muhimlari:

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
