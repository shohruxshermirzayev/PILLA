# PILLA — egasining ishtiroki kerak bo'lgan to'siqlar

Bu yerda faqat Claude o'zi hal qila olmaydigan narsalar: kalit, pul, hisobga kirish, qaytarib bo'lmaydigan amal yoki ilmiy-pedagogik qaror (D-44, 6-band). Har bir to'siq bo'yicha aniq nima kerakligi yozilgan. To'siq ishni to'xtatmaydi: unga bog'liq bo'lmagan vazifalar davom etadi.

**Oxirgi yangilanish:** 2026-12-11

## Ochiq to'siqlar

| ID | Nima kerak | Nega Claude o'zi qila olmaydi | Nimani to'sadi | Ungacha nima qilinadi |
|---|---|---|---|---|
| B-01 | Pull requestlarni ochish (xohlasangiz) | Claude'da GitHub'da PR yaratish vositasi yo'q | Hech narsani: ish `develop` da davom etadi | Havola: [`main` ← `develop`](https://github.com/shohruxshermirzayev/PILLA/compare/main...develop?expand=1) |
| B-02 | **Eski kodni olib tashlashga alohida tasdiq** (M8: `apps/api`, eski Docker fayli, eski CI ishlari) | Siz aniq aytgansiz: migratsiya tugagach alohida so'ralsin (D-36, D-40) | Faqat tozalashni; yangi tizim eski kod yonida ishlayveradi | Eski kod saqlanadi va CI'da tekshiriladi. M7 hisobotida nima o'chirilishi ro'yxati bo'ladi |
| B-04 | Server: provayder, quvvat, to'lov (Q-01) | Pul va shartnoma | Sinov serveri, ishchi server, haqiqiy foydalanuvchilar | Lokal va CI muhitida ishlab chiqish va sinash |
| B-05 | Huquqshunos xulosasi: ma'lumot lokalizatsiyasi, AI provayderlariga uzatish, voyaga yetmaganlar (Q-02); **ro'yxatdan o'tish formasidagi shaxsiy ma'lumotlarni qayta ishlashga rozilik va maxfiylik siyosati matni** | Yuridik xulosa va matn | AI'ga haqiqiy foydalanuvchi ma'lumotini yuborish; huquqiy hujjatlarning yakuniy matni; haqiqiy foydalanuvchilarni ro'yxatdan o'tkazish (forma hozir rozilik bandisiz) | Eng qat'iy talqin bo'yicha quriladi; hujjatlar "qoralama" deb belgilanadi; rozilik bandi matn kelgach formaga qo'shiladi |
| B-06 | Email yuborish xizmati: SMTP manzili, login, parol (Q-03) | Hisob ochish va maxfiy ma'lumot | Haqiqiy email (parolni tiklash, bildirishnoma) | Lokal pochta tutqich bilan to'liq ishlab chiqiladi va sinaladi |
| B-07 | AI provayderlari kalitlari va oylik budjet (Q-04): Anthropic, OpenAI, Google | Kalit va pul | Adapterlarni jonli sinash; har qanday haqiqiy AI javobi | Soxta provayder bilan ishlab chiqish; AI funksiyalari "jonli sinalmagan" deb belgilanadi |
| B-08 | Video saqlash va oqim yechimi bo'yicha qaror va resurs (Q-05) | Server resursi va pul | Namunali dars videolari, talaba videolari | Video'siz qismlar |
| B-09 | Click va Payme merchant hisoblari (Q-06) | Shartnoma va maxfiy kalitlar | Haqiqiy to'lov | To'lov faqat test rejimida (D-11–D-14) |
| B-10 | Tadqiqot: gipotezalar, o'lchov vositalari, guruh hajmlari, nazorat guruhi rejimi (Q-07, Q-08) | Ilmiy qaror — dissertatsiya muallifi hal qiladi | Tadqiqot modulining mazmuni | Tadqiqot infratuzilmasi (rozilik, guruhlar, eksport) mazmundan mustaqil quriladi |
| B-11 | O'quv kontenti: darslar, testlar, Milliy sertifikat savollari | Pedagogik mazmun; rasmiy savollarni o'ylab topish taqiqlangan | Haqiqiy kontentli modullar | Tuzilma, muharrir va import; namuna ma'lumot aniq "namuna" deb belgilanadi. Shablonlar: `content-templates/` |
| B-12 | Domen (Q-09) | Xarid | Ishchi manzil, HTTPS sertifikati | — |
| B-14 | O'zbek kirill matnini ona tili mutaxassisi ko'rib chiqishi | Imlo bo'yicha yakuniy xulosa inson mutaxassisniki bo'lishi kerak (D-33); platforma ona tili o'qitishga bag'ishlangan | Kirill tarjimasini "tekshirilgan" deb e'lon qilishni | Transliteratsiya qoidalar va testlar bilan; topilgan xatolar `uz-Cyrl.overrides.json` va istisnolar ro'yxatiga qo'shiladi |
| B-13 | GitHub'da `main` uchun himoya qoidasini yoqish (tavsiya) | Repozitoriy sozlamasi faqat egasida | Hech narsani | — |
| B-15 | **9 ta AI mentor promptini Expert tasdiqlashi** | Pedagogik mazmun; egasining 2026-12-11 ko'rsatmasi: Expert tasdig'isiz Gemini'ga o'tkazilmaydi | Serverda AI mentor (production compose'da qoralama prompt taqiqlangan, Ollama yo'q) | Lokalda Ollama bilan ishlaydi; [RELEASE-AND-SERVER-PLAN](docs/deploy/RELEASE-AND-SERVER-PLAN-2026-12-11.md) §4 |

## Hal qilingan

| ID | Nima edi | Qachon va qanday hal bo'ldi |
|---|---|---|
| B-03 | `main` ga birlashtirishga tasdiq | 2026-12-11: egasi yangi tartib berdi — vazifa branchi testdan o'tgach `main` ga birlashtiriladi ([RELEASE-AND-SERVER-PLAN](docs/deploy/RELEASE-AND-SERVER-PLAN-2026-12-11.md) §1) |
| — | M0 ni boshlashga ruxsat (Q-10) | 2026-11-30: egasi M0–M7 ga ruxsat berdi (D-40) |
| — | K-07 ni eski kodda tuzatish (Q-11) | 2026-11-30: egasi tasdiqladi (D-41), tuzatildi |
| — | Texnik takliflar tasdiqni kutardi | 2026-11-30: egasi texnik qarorlarni Claude'ga topshirdi (D-44) |
