> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# PILLA — spetsifikatsiya hujjatlari

**Holat:** tasdiqlangan (D-19) · **Versiya:** 1.0 · **Sana:** 2026-11-29

Bu papkada PILLA platformasining to'liq spetsifikatsiyasi joylashgan. Spetsifikatsiya 2026-11-29 da tasdiqlangan; dasturlash [yo'l xaritasi](18-yol-xaritasi.md)dagi fazalar bo'yicha boradi. Xulq o'zgarsa, avval shu hujjatlar yangilanadi.

## Belgilar

Har bir muhim band yonida uning holati ko'rsatilgan.

| Belgi | Ma'nosi |
|---|---|
| **[T]** | Tasdiqlangan: buyurtmachi aytgan yoki tasdiqlagan talab |
| **[C]** | Claude taklifi yoki tanlovi. D-19 bilan tasdiqlangan; belgi kim taklif qilganini ko'rsatish uchun qoldirilgan |
| **[?]** | Ochiq savol: javob bo'lmaguncha bu band yakunlanmaydi |

Fazalar `F0`–`F8` deb belgilanadi (18-hujjat), `K` esa "keyingi bosqichlar" degani.

## Hujjatlar

| № | Hujjat | Qisqacha |
|---|---|---|
| 00 | [Qarorlar jurnali](00-qarorlar-jurnali.md) | Barcha qarorlar va ochiq savollar |
| 01 | [Mahsulot g'oyasi va qamrov](01-mahsulot-goyasi-va-qamrov.md) | Nima quriladi, nima qurilmaydi |
| 02 | [Funksional talablar](02-funksional-talablar.md) | Raqamlangan talablar ro'yxati |
| 03 | [Foydalanuvchi yo'llari](03-foydalanuvchi-yollari.md) | Asosiy ssenariylar qadam-baqadam |
| 04 | [Rollar va ruxsatlar](04-rollar-va-ruxsatlar.md) | Kim nima qila oladi |
| 05 | [Sayt xaritasi va navigatsiya](05-sayt-xaritasi-va-navigatsiya.md) | Sahifalar va menyu tuzilishi |
| 06 | [Modullar spetsifikatsiyasi](06-modullar-spetsifikatsiyasi.md) | P, I, L, L, A va umumiy qatlamlar |
| 07 | [Admin paneli](07-admin-paneli.md) | Admin ish joyi |
| 08 | [Ma'lumotlar bazasi](08-malumotlar-bazasi.md) | Jadvallar va bog'lanishlar |
| 09 | [Texnik arxitektura](09-texnik-arxitektura.md) | Tizim qismlari va texnologiyalar |
| 10 | [API va real vaqt aloqasi](10-api-va-realtime.md) | So'rovlar, WebSocket hodisalari |
| 11 | [Dizayn tizimi](11-dizayn-tizimi.md) | Brend, ranglar, shriftlar, komponentlar |
| 12 | [Lokalizatsiya](12-lokalizatsiya.md) | O'zbek, rus, ingliz tillari |
| 13 | [Autentifikatsiya va xavfsizlik](13-autentifikatsiya-va-xavfsizlik.md) | Kirish, tiklash, himoya |
| 14 | [To'lov va yuklab olish huquqi](14-tolov-va-yuklab-olish-huquqi.md) | Buyurtma, to'lov, huquq |
| 15 | [Tadqiqot ma'lumotlari va analitika](15-tadqiqot-malumotlari-va-analitika.md) | Ilmiy ma'lumot qatlamlari |
| 16 | [Test va sifat nazorati](16-test-va-sifat-nazorati.md) | Qanday tekshiriladi |
| 17 | [Deploy, zaxira va xizmat ko'rsatish](17-deploy-zaxira-va-xizmat.md) | Serverga o'rnatish va saqlash |
| 18 | [Yo'l xaritasi](18-yol-xaritasi.md) | Fazalar va ketma-ketlik |
| 19 | [Ko'rib chiqish va tekshiruv](19-korib-chiqish-va-tekshiruv.md) | Ziddiyatlar, xavflar, tasdiqlash savollari |

## Kim nimani o'qiydi

- **Mijoz (tadqiqotchi):** 00, 01, 03, 06, 07, 15, 18, 19.
- **Dasturchi:** hammasi. Dasturlash paytida 02, 04, 08, 10 va 13 asosiy manba bo'ladi.

## Tasdiqlash tartibi

1. [19-hujjat](19-korib-chiqish-va-tekshiruv.md) oxiridagi "Tasdiqlash uchun savollar"ga javob bering.
2. **[C]** bandlarni ko'rib chiqing. E'tiroz bildirilmagan **[C]** bandlar tasdiqlangan hisoblanadi.
3. Tasdiqdan keyin [18-hujjat](18-yol-xaritasi.md)dagi F0 fazasi boshlanadi.
