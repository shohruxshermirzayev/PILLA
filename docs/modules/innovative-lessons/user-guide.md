# Fanlararo integratsiya — foydalanuvchi qo'llanmasi

**Kim uchun:** talabalar, Admin va I moduliga biriktirilgan ekspertlar. Birinchi versiya: dars rejasini tuzish va mutaxassis ko'rib chiqishi (AI yordamchisi keyingi bosqichda).

## Talaba

**Bo'limga kirish.** Hisob sahifasidagi modullar ro'yxatida «Fanlararo integratsiya» kartochkasi → «Bo'limni ochish». Manzil: `/uz/integration`.

**Yangi reja.** «Yangi reja» tugmasi:
1. **Dars nomi** (3–200 belgi) va **sinf**.
2. **Fanlar** — integratsiya qilinadigan kamida ikkita, ko'pi bilan beshta fan.
3. **Mavzu** (ixtiyoriy) va **dars maqsadi** — o'quvchilar nimani o'rganadi, fanlar qanday bog'lanadi (topshirish uchun kamida 10 belgi).
4. **Kompetensiyalar** (ixtiyoriy) — har birini yangi qatorda.
5. **Dars bosqichlari** — «Bosqich qo'shish»: nomi, davomiyligi (1–90 daqiqa), o'qituvchi va o'quvchilar faoliyati, metodlar (har bosqichda 6 tagacha). Bosqichni yuqoriga ko'chirish yoki olib tashlash mumkin; jami davomiylik pastda ko'rinadi. Topshirish uchun kamida bitta bosqich.
6. **Materiallar** (ixtiyoriy) — nomi, havola (`https://…`) va izoh.

**Saqlash va topshirish.**
- «Qoralamani saqlash» — reja qoralama bo'lib qoladi, keyin davom ettirasiz.
- «Saqlash va topshirish» — reja ko'rib chiqishga ketadi; endi tahrirlab bo'lmaydi.
- Xato bo'lsa, forma tepasida sababi ko'rsatiladi; kiritilganlar saqlanib qoladi.
- Bir rejani ikki oynada tahrirlasangiz, eski oynadagi saqlash rad etiladi — sahifani yangilang.

**Holatlar.** Qoralama → Ko'rib chiqilmoqda → Qaytarilgan (izoh bilan; tuzatib qayta topshirasiz) yoki Tasdiqlangan (faqat ko'rish). Qoralamani o'chirish mumkin; topshirilganini — yo'q.

**Versiyalar tarixi.** Har topshirishda rejangizning nusxasi saqlanadi va o'zgarmaydi; ko'rib chiquvchining qarori va izohi shu versiyaga yoziladi. Reja sahifasining pastida «Versiyalar tarixi» — versiyani bosib, o'sha paytdagi mazmunni va izohni ko'rasiz. Qoralamadagi oraliq saqlashlar versiya hisoblanmaydi.

## Admin va biriktirilgan ekspert

**Ko'rib chiqish.** Bo'lim menyusidagi «Ko'rib chiqish» (Admin yoki I moduliga biriktirilgan ekspertga ko'rinadi):
- «Kutayotganlar» — topshirilgan rejalar (eng eskisi birinchi).
- «Qarorlar» — barcha tasdiqlangan va qaytarilgan rejalar (eng yangisi birinchi). Filtr: «Hammasi», «Tasdiqlangan», «Qaytarilgan» (qavsda soni); 20 tadan sahifalab — «Keyingi sahifa» / «Oldingi sahifa».
- Rejani oching → to'liq mazmun va «Versiyalar tarixi» (oldingi versiyalar va berilgan izohlar) → **Qaror**: «Tasdiqlash» yoki «Izoh bilan qaytarish» (izoh majburiy, kamida 10 belgi) → «Qarorni saqlash».
- O'z rejangizni ko'rib chiqa olmaysiz.

**Ekspertni biriktirish.** Ekspert faqat I moduliga (kod `innovative_lessons`) muassasa (va ixtiyoriy guruh) bo'yicha biriktirilgan bo'lsa, o'sha muassasa talabalarining rejalarini ko'radi. Biriktirish — Admin → Foydalanuvchilar → ekspert qatorida «Modullarga biriktirish» (modul «Fanlararo integratsiya», muassasa, ixtiyoriy guruh). Bu interfeys `feat/admin-expert-assignments` branchida; u birlashtirilguncha bu branchda bazadagi `public.assign_expert(ekspert, muassasa, 'innovative_lessons', guruh)` funksiyasi (Admin seansi bilan) ishlatiladi.

**Baholash rubrikasi** hali yo'q: mezonlar mijoz yoki vakolatli mutaxassis tasdiqlagach qo'shiladi (D-63).

## Cheklovlar (birinchi versiya)

- Fayl biriktirib bo'lmaydi — materiallar havola sifatida.
- Fanlar va metodlar ro'yxati — ma'lumotnoma, rasmiy standart emas.
- AI yordamchisi yo'q.
