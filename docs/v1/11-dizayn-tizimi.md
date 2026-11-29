> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [UX_UI_DESIGN_SYSTEM.md](../UX_UI_DESIGN_SYSTEM.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 11. Dizayn tizimi

Bu hujjat vizual yo'nalish va qoidalarni belgilaydi. Rang va shrift qiymatlari F0 da bosh sahifa bilan birga aniqlashtirildi (D-20) va `apps/web/src/app/globals.css` dagi tokenlar bilan bir xil. Ular mijoz bosh sahifani ko'rib tasdiqlagach yakuniy hisoblanadi.

## 1. Brend g'oyasi

PILLA — o'zgarish haqida: qurt pilla o'raydi, ichida o'zgaradi va kapalak bo'lib chiqadi. Dizayn shu sokin, sabrli o'sishni ifodalaydi.

| Tamoyil | Amalda |
|---|---|
| Akademik ishonch | Tartibli to'r, keng bo'shliq, sarlavhalarda serifli shrift |
| Sokin o'sish | Yumshoq o'tishlar; shoshirmaydigan, bezovta qilmaydigan interfeys |
| Ipak nafisligi | Iliq och fon, ingichka chiziqlar, mayin soyalar |
| Aniqlik | Bir ekranda bitta asosiy amal; raqamlar va diagrammalar o'qilishi oson |
| Bolalarcha emas | Multfilm qahramonlari, yorqin kamalak ranglar, sakrovchi animatsiya yo'q **[T]** |

## 2. Vizual belgilar

- **Ipak tolasi (asosiy element):** bitta uzluksiz chiziq besh bosqichni chizadi: urug', qurt, pilla, g'umbak, kapalak. Bosh sahifada sahifa ochilganda bir marta chiziladi; bu saytdagi yagona rejali animatsiya. Kod: `apps/web/src/lib/thread-path.ts`.
- **Logotip:** hozircha vaqtinchalik belgi (tola o'ralgan pilla) va serifli "PILLA" yozuvi. Yakuniy logotip mijoz bilan kelishiladi.
- **Bosqich belgilari:** besh bosqich uchun yagona uslubdagi beshta chiziqli belgi: Urug', Qurt, Pilla, G'umbak, Kapalak.
- **Yo'l chizig'i:** bosqichlar orasidagi ipak tolasi kabi egri chiziq; "Mening yo'lim" sahifasi va boshqaruv panelida.
- **Naqsh:** qanot tomirlari va ipak to'qimasidan olingan ingichka chiziqli naqsh; faqat katta bo'sh yuzalarda, juda past kontrastda.

## 3. Ranglar

### 3.1. Yorug' mavzu

| Token | Qiymat | Qo'llanishi |
|---|---|---|
| `--bg` | `#FBFAF6` | Sahifa foni (pilla oqi) |
| `--surface` | `#FFFFFF` | Kartochka, panel |
| `--surface-2` | `#F3F0F2` | Ikkinchi darajali yuza |
| `--border` | `#E6E1E4` | Chegaralar |
| `--text` | `#2A1B2E` | Asosiy matn (tut mevasi rangi; qora o'rniga) |
| `--text-muted` | `#63566A` | Ikkinchi darajali matn |
| `--primary` | `#1F6F54` | Asosiy amal, havolalar (tut bargi yashili) |
| `--primary-fg` | `#FFFFFF` | Asosiy rang ustidagi matn |
| `--accent` | `#B8892B` | Urg'u, yutuqlar (ipak oltini); ustida to'q matn |
| `--wing` | `#6B4FBB` | 5-bosqich va maxsus urg'ular (qanot binafshasi) |
| `--success` | `#2E7D4F` | Muvaffaqiyat |
| `--warning` | `#B26A00` | Ogohlantirish |
| `--danger` | `#B3261E` | Xato, xavfli amal |
| `--info` | `#2B6CB0` | Ma'lumot |

### 3.2. Qorong'i mavzu

| Token | Qiymat |
|---|---|
| `--bg` | `#1A121D` |
| `--surface` | `#231927` |
| `--surface-2` | `#2D2132` |
| `--border` | `#3B2E40` |
| `--text` | `#F1ECF2` |
| `--text-muted` | `#B5A8B9` |
| `--primary` | `#63C7A0` |
| `--primary-fg` | `#0E241B` |
| `--accent` | `#E3BD6E` |
| `--wing` | `#B3A2EE` |
| `--success` | `#6FCF97` |
| `--warning` | `#F2B866` |
| `--danger` | `#F28B82` |
| `--info` | `#7FB3E6` |

### 3.3. Qoidalar

- Ranglar mavzuning o'zidan olingan: tut mevasi (matn va qorong'i yuzalar), tut bargi (asosiy amal), ipak tolasi (urg'u), pilla oqi (fon), qanot (maxsus urg'u).
- Qorong'i mavzu yorug'ning teskarisi emas: alohida tanlangan ranglar, sof qora ishlatilmaydi. **[T]** Qorong'i fon tungi tut rangida.
- Matn va fon kontrasti kamida 4,5:1; yirik matn va belgilar uchun 3:1. Har bir juftlik maket bosqichida o'lchanadi.
- Oltin rang ustida oq matn yozilmaydi (kontrast yetmaydi); faqat to'q matn.
- Holat faqat rang bilan bildirilmaydi: har doim belgi yoki matn ham bor.
- Mavzu tanlovi: tizim sozlamasi, yorug', qorong'i. Tanlov hisobda saqlanadi.

### 3.4. Modul ranglari

Har bir modul o'z belgisi va nozik rang urg'usiga ega; ular navigatsiyada va kartochka chetida ishlatiladi, katta yuzalarda emas.

| Modul | Urg'u |
|---|---|
| P — Pedagogik kuzatuv | Ko'k (`--info`) |
| I — Integratsiya | Binafsha (`--wing`) |
| L — Lingvistika | Yashil (`--primary`) |
| L — Loyihalar | Oltin (`--accent`) |
| A — Amaliyot | To'q sariq-jigarrang (`--warning`) |

## 4. Shriftlar

| Vazifa | Shrift | Sabab |
|---|---|---|
| Sarlavhalar va dars matni | Literata | Kitob o'qish uchun yaratilgan shrift: darslar yaxshi terilgan darslikdek o'qiladi; lotin va kirill |
| Interfeys | Onest | Lotin va kirill bir xil sifatda; kichik o'lchamda aniq |
| Kod va identifikatorlar | JetBrains Mono | Sertifikat raqami, kodlar (kerak bo'lganda qo'shiladi) |

- Shriftlar yig'ish paytida yuklab olinadi va o'z serverimizdan beriladi (brauzer tashqi xizmatga murojaat qilmaydi).
- **Tekshirilgan (F0):** Literata, Literata Italic va Onest fayllarida `oʻ`/`gʻ` belgisi (U+02BB), tutuq belgisi (U+02BC) va kirill harflari bor. Tekshiruv yig'ilgan shrift fayllarining belgilar jadvalini bevosita o'qib bajarilgan.
- Dastlabki taklifdagi Inter va Source Serif 4 almashtirildi: ular juda ko'p saytlarda ishlatiladi va PILLA ni boshqalardan ajratmaydi.

### O'lchamlar

| Token | O'lcham / qator balandligi | Qo'llanishi |
|---|---|---|
| `display` | 40 / 48 | Bosh sahifa sarlavhasi |
| `h1` | 30 / 38 | Sahifa sarlavhasi |
| `h2` | 24 / 32 | Bo'lim |
| `h3` | 20 / 28 | Kartochka sarlavhasi |
| `body-lg` | 18 / 28 | Dars matni |
| `body` | 16 / 24 | Asosiy matn |
| `small` | 14 / 20 | Yordamchi matn |
| `caption` | 12 / 16 | Belgilar, izohlar |

Dars matni 18 px va satr uzunligi 60–75 belgi: uzoq o'qish uchun qulay.

## 5. Bo'shliq, shakl, soya

| Token | Qiymat |
|---|---|
| Bo'shliq birligi | 4 px; shkala: 4, 8, 12, 16, 24, 32, 48, 64 |
| Burchak radiusi | Kichik 6, o'rta 10, katta 16, to'liq dumaloq |
| Soya | Uch daraja; juda mayin; qorong'i mavzuda soya o'rniga och chegara |
| Kontent kengligi | Dars 720 px; ilova 1280 px gacha |
| To'r | 12 ustun (kompyuter), 8 (planshet), 4 (telefon) |

## 6. Harakat

| Qoida | Qiymat |
|---|---|
| Kichik o'zgarishlar (tugma, belgi) | 120–160 ms |
| Panel va dialog | 200–250 ms |
| Sahifa o'tishi | 250 ms dan oshmaydi |
| Egri chiziq | Yumshoq sekinlashuv; sakrash yo'q |
| Ma'noli animatsiyalar | Bosqichga o'tish (qanot ochilishi), mezon bajarilishi, nishon olish |
| Kamaytirilgan harakat | Tizimda "harakatni kamaytirish" yoqilgan bo'lsa, animatsiyalar o'chadi yoki oddiy paydo bo'lishga almashadi |

Animatsiya foydalanuvchini kutdirmaydi: har qanday amalni animatsiya tugashini kutmasdan davom ettirish mumkin.

## 7. Komponentlar

| Guruh | Komponentlar |
|---|---|
| Asos | Tugma, havola, belgi, nishon, yorliq, ajratgich, avatar |
| Forma | Matn maydoni, parol maydoni, telefon maydoni, tanlov, qidiruvli tanlov, belgilash, almashtirgich, sana, fayl yuklash, audio yozish |
| Fikr-mulohaza | Xabarnoma, ogohlantirish, dialog, tasdiqlash dialogi, yuklanish skeleti, bo'sh holat, xato holati |
| Navigatsiya | Yon panel, yuqori panel, pastki panel (telefon), yorliqlar, yo'l ko'rsatkichi, sahifalash |
| Ma'lumot | Jadval (saralash, filtr, ustun tanlash), kartochka, ro'yxat, ko'rsatkich kartochkasi, vaqt chizig'i |
| Ta'lim | Dars bloki, mashq turlari, test savoli, vaqt hisoblagich, o'zlashtirish halqasi, kurs xaritasi |
| PILLA | Bosqich yo'li, mezonlar ro'yxati, kompetensiya radari, nishon kartochkasi, sertifikat ko'rinishi |
| Chat | Suhbatlar ro'yxati, xabar pufagi, holat belgilari, yozish maydoni, biriktirma |
| Admin | Navbat kartochkasi, ommaviy amallar paneli, filtr paneli, audit qatori |

Har bir komponent uchun holatlar: oddiy, ustida, bosilgan, fokusda, o'chirilgan, yuklanmoqda, xato. Ikkala mavzuda va uch tilda tekshiriladi.

## 8. Diagrammalar

| Diagramma | Qo'llanishi |
|---|---|
| Radar | Kompetensiya profili; boshlang'ich va joriy holat ustma-ust |
| Chiziqli | Vaqt bo'yicha o'sish, faollik |
| Ustunli | Guruhlar va universitetlar taqqoslashi |
| Quti diagrammasi | Natijalar taqsimoti |
| Halqa | O'zlashtirish foizi |
| Issiqlik xaritasi | Kunlar bo'yicha faollik; savollar qiyinligi |

Qoidalar:

- Ranglar rangni ajrata olmaydiganlar uchun ham farqlanadigan to'plamdan; qo'shimcha ravishda chiziq turi yoki naqsh.
- Har bir diagrammada sarlavha, o'qlar nomi, birlik va ma'lumot manbai.
- Har bir diagramma ostida "jadval sifatida ko'rish" imkoni (ekran o'quvchilar va aniq raqamlar uchun).
- Raqamlar foydalanuvchi tili qoidasi bo'yicha formatlanadi.
- Namuna hajmi kichik bo'lsa (masalan, 5 dan kam), bu ko'rsatiladi.

## 9. Moslashuvchanlik

| O'lcham | Kenglik | Xususiyat |
|---|---|---|
| Telefon | 360–767 px | Bir ustun; pastki navigatsiya; jadvallar kartochkaga aylanadi |
| Planshet | 768–1023 px | Ikki ustun; yig'iladigan yon panel |
| Kompyuter | 1024 px dan | Doimiy yon panel; ko'p ustunli panellar |

Telefonda bosiladigan elementlar kamida 44×44 px. Test topshirish va dars o'qish telefonda to'liq qulay bo'lishi shart, chunki foydalanuvchilarning ko'pchiligi telefondan kiradi.

Sarlavhadagi til va mavzu tanlovi 768 px dan kichik ekranda bitta ochiladigan panelga yig'iladi: aks holda 360 px ekranga sig'maydi va tugmalar 44 px dan kichik bo'lib qoladi.

## 10. Foydalanish qulayligi

Maqsad: WCAG 2.1 AA.

- Klaviatura bilan to'liq boshqarish; ko'rinadigan fokus chizig'i.
- Har bir rasm uchun muqobil matn; bezak rasmlar ekran o'quvchidan yashirilgan.
- Forma maydonlarida yorliq; xato matni maydon bilan bog'langan.
- Sahifa tili to'g'ri belgilangan (`lang`), shunda ekran o'quvchi to'g'ri talaffuz qiladi.
- Audio uchun matn varianti; video uchun imkon qadar taglavha.
- Vaqt chegarali testlarda qolgan vaqt haqida oldindan ogohlantirish.
- Matn 200% gacha kattalashtirilganda sahifa buzilmaydi.

## 11. Matn uslubi

| Qoida | Misol |
|---|---|
| Hurmatli va sodda; "siz" bilan | "Parolingizni kiriting" |
| Tugma amalni aytadi | "Loyihani yuborish", "Bekor qilish" |
| Xato nima bo'lganini va nima qilishni aytadi | "Kod muddati tugagan. Yangi kod so'rang" |
| Bo'sh holat keyingi qadamni ko'rsatadi | "Hali loyihangiz yo'q. Birinchisini yarating" |
| Ayblovsiz | "Javob noto'g'ri" emas, "To'g'ri javob: ..." |
| Uch tilda bir xil ohang | Tarjima so'zma-so'z emas, ma'no bo'yicha |

## 12. Ish tartibi

1. **F0:** uslub yo'nalishi va oltita asosiy ekran: bosh sahifa, ro'yxatdan o'tish, boshqaruv paneli, dars sahifasi, "Mening yo'lim", Admin bosh paneli. Ikkala mavzuda. Maketlar alohida dasturda emas, to'g'ridan-to'g'ri kodda quriladi: mijoz haqiqiy sahifani ko'radi.
   - Bosh sahifa: **qurilgan** (uch til, ikki mavzu, telefon va kompyuter). Skrinshotlar: [design/](design/).
   - Qolgan besh ekran: hali qurilmagan.
2. Mijoz ekranlarni tasdiqlaydi; ranglar va shriftlar yakunlanadi.
3. Tokenlar kodga ko'chiriladi; komponentlar kutubxonasi quriladi.
4. Har bir yangi sahifa mavjud komponentlardan yig'iladi; yangi komponent kerak bo'lsa, avval shu hujjatga qo'shiladi.
