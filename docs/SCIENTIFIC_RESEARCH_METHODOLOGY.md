# Ilmiy tadqiqotni boshqarish

Holat: loyiha (Phase 5). Bu hujjat platforma tadqiqot uchun **nimani ta'minlashini** belgilaydi. Gipotezalar, o'lchov vositalari, tanlanma hajmi va statistik usullar tadqiqotchi va ilmiy maslahatchi tomonidan belgilanadi (Q-07).

## 1. Tadqiqot

| | |
|---|---|
| Mavzu | "Boshlang'ich ta'limda ona tili fanini o'qitish metodikasini takomillashtirish" |
| Ixtisoslik | 13.00.02 — Ta'lim va tarbiya nazariyasi va metodikasi |
| Dizayn | Tajriba va nazorat guruhlari; ikkala guruhda taqqoslanadigan boshlang'ich va yakuniy diagnostika (CONFIRMED) |
| Ta'sir (intervensiya) | Tajriba guruhi PILLA ta'lim muhitidan foydalanadi; nazorat guruhi amaldagi an'anaviy usulda davom etadi |

## 2. Ishtirokchilar oqimi (CONFIRMED)

1. Har kim ro'yxatdan o'tib platformadan foydalanishi mumkin.
2. Admin tadqiqot ishtirokchilarini alohida belgilaydi.
3. Ishtirokchi ixtiyoriy, xabardor qilingan rozilik beradi (matn va versiya saqlanadi). Rozilik bermasa, platformadan foydalanishda davom etadi, lekin statistikaga kirmaydi.
4. Admin rozilik bergan ishtirokchini tajriba yoki nazorat guruhiga biriktiradi.
5. Faqat ruxsat etilgan ishtirokchilar dissertatsiya statistikasiga kiradi. Oddiy foydalanuvchilar avtomatik ravishda tadqiqot subyekti bo'lmaydi.
6. Ishtirokchi rozilikni qaytarib olishi mumkin; shundan keyingi eksportlarga kirmaydi.

Nazorat guruhi platformada faqat diagnostika topshiradimi yoki diagnostika boshqa yo'l bilan kiritiladimi — Q-08. Ishchi taxmin: nazorat guruhi uchun "faqat diagnostika" rejimi.

## 2a. Rozilik mexanizmi

Ikki xil rozilik bor va ular aralashtirilmaydi.

| Rozilik | Qachon | Majburiymi | Nimaga |
|---|---|---|---|
| Foydalanish shartlari va shaxsiy ma'lumotlarni qayta ishlash | Ro'yxatdan o'tishda | Ha, platformadan foydalanish uchun | Platforma xizmatlari |
| Tadqiqotda ixtiyoriy ishtirok | Admin taklif qilgandan keyin, alohida sahifada | Yo'q | Faqat dissertatsiya statistikasi |

| Qism | Tavsif |
|---|---|
| Rozilik matni | `research.consent_documents`: versiya, 4 tildagi matn, nashr sanasi. Matn o'zgarsa yangi versiya; eski roziliklar eski versiyaga bog'liq qoladi |
| Rozilik yozuvi | `research.consents`: ishtirokchi, hujjat versiyasi, berilgan vaqt, qaytarib olingan vaqt; faqat qo'shiladi (o'zgarish yangi yozuv) |
| Taklif | Admin ishtirokchini belgilaydi → talabaga bildirishnoma → talaba matnni o'qib, rozilik beradi yoki rad etadi |
| Rad etish | Hech qanday oqibatsiz: platformadan to'liq foydalanish davom etadi |
| Qaytarib olish | Talaba sozlamalarda istalgan vaqtda; shundan keyingi eksportlarga kirmaydi; avval berilgan eksportlarga ta'siri rozilik matnida aytiladi |
| Guruhga biriktirish | Faqat amaldagi rozilik bo'lsa; Admin tajriba yoki nazorat guruhini tanlaydi |
| Audit | Taklif, rozilik, rad etish, qaytarib olish, biriktirish, eksport — barchasi auditda |
| Voyaga yetmaganlar | 18 yoshga to'lmagan talaba uchun tartib huquqshunos bilan aniqlanadi (Q-02) |

## 3. Boshqaruv vositalari

| Vosita | Mazmuni |
|---|---|
| Ishtirokchi kartasi | Muassasa, fakultet, yo'nalish, kurs, guruh (o'sha paytdagi holati), psevdonim, rozilik holati, guruh |
| O'lchov nuqtalari | Boshlang'ich, oraliq (ixtiyoriy), yakuniy |
| Vosita shakllari | Ekvivalent shakllar (A/B); qaysi ishtirokchi qaysi shaklni qachon topshirgani |
| Ta'sir yozuvlari | Modul faolligi, vaqt, topshiriqlar, AI foydalanish: har bir ishtirokchi qancha ta'sir olgani |
| Kompetensiya o'zgarishi | 4 daraja bo'yicha boshlang'ich va yakuniy holat |
| Rubrikalar | Tahlildan **oldin** belgilanadi va versiyalanadi |
| Eksport | Psevdonimlashtirilgan CSV va Excel; kodlar kitobi; filtrlar va hisoblash versiyasi qayd etiladi |
| Audit | Ishtirokchi, rozilik, guruh va eksport bilan bog'liq har bir amal |

## 4. Ilmiy halollik qoidalari

| Qoida | Platformada qanday ta'minlanadi |
|---|---|
| Ekvivalent baholash shakllari | `assessment_forms`; shakl versiyasi muzlatiladi |
| Rubrikalar tahlildan oldin | Rubrika nashr qilingach o'zgarmaydi; o'zgarish yangi versiya |
| Yo'qolgan ma'lumot qayd etiladi | Topshirmagan, tashlab ketgan, juftsiz natijalar eksportda belgilanadi |
| Ta'sir kuzatiladi | `intervention_exposure` |
| Identifikatorlar ajratilgan | `research` sxemasi; psevdonim jadvali faqat Admin uchun; eksportda ism, telefon, username yo'q |
| Statistik usul ma'lumotga mos | Platforma tavsifiy statistika ko'rsatadi; xulosa chiqaruvchi tahlil tasdiqlangan usullar bilan (SPSS, R, JASP yoki keyin platformada) |
| To'qib chiqarmaslik | Tanlanma hajmi, natija, ahamiyatlilik va xulosa platforma tomonidan yaratilmaydi |
| Guruh a'zoligi oshkor bo'lmaydi | Reyting va boshqa ochiq joylarda ko'rinmaydi |

## 5. Ma'lumot sohalari

Tadqiqot ma'lumoti umumiy analitikadan, shaxsiy o'quv yozuvlaridan, AI xotirasidan va to'lov yozuvlaridan alohida saqlanadi. AI shaxsiy xotirasi tadqiqotga kirmaydi.

## 6. Metodologik cheklovlar (tadqiqotchi hisobga oladi)

- Ixtiyoriy ishtirok: tanlanma tasodifiy bo'lmasligi mumkin.
- Tajriba guruhida gamifikatsiya va AI ham ta'sir qiladi: qaysi komponent ta'sir qilgani alohida ajratilmaydi.
- Onlayn testda yordam olish ehtimoli; nazoratli topshirish tashkiliy masala.
- Bir xil shaklni qayta topshirish ta'siri; ekvivalent shakllar shu uchun.
- Universitetlar va guruhlar boshlang'ich darajasi farqi.
