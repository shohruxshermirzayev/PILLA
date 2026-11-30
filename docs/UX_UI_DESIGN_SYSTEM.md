# UX/UI dizayn tizimi

Yo'nalish (CONFIRMED): premium milliy-akademik ko'rinish; to'q ko'k, indigo, ko'k, nozik oltin; nafis shishasimon effekt; nazoratli soyalar; ipak tolasi va pilla, milliy naqsh va akademik ramzlardan ilhomlangan belgi. Oddiy admin shablonidek ko'rinmasligi kerak. Token qiymatlari PROPOSED (D-34); kontrast har bir juftlik uchun o'lchanadi.

## 1. Brend g'oyasi

- **Ipak tolasi:** bitta uzluksiz oltin chiziq urug'dan kapalakkacha bosqichlarni chizadi (mavjud chizma saqlanadi, rangi oltinga o'tadi).
- **Milliy naqsh:** girih geometriyasidan olingan juda nozik chiziqli naqsh; faqat katta to'q yuzalarda, past kontrastda.
- **Akademik ramz:** serifli sarlavhalar, tartibli to'r, aniq iyerarxiya.

## 2. Ranglar

### Yorug' mavzu

| Token | Qiymat | Qo'llanishi |
|---|---|---|
| `--bg` | `#F6F7FB` | Sahifa foni |
| `--surface` | `#FFFFFF` | Kartochka |
| `--surface-2` | `#ECEFF7` | Ikkinchi darajali yuza |
| `--border` | `#D9DEEC` | Chegaralar |
| `--text` | `#0F1A3D` | Asosiy matn (to'q ko'k) |
| `--text-muted` | `#4A5478` | Ikkinchi darajali matn |
| `--primary` | `#2F3A8F` | Asosiy amal (indigo) |
| `--primary-hover` | `#262F76` | |
| `--primary-fg` | `#FFFFFF` | |
| `--blue` | `#2B5FD9` | Ma'lumot, havola urg'usi |
| `--gold` | `#A9822F` | Ipak tolasi, nishonlar, nozik urg'u (ustida faqat to'q matn) |
| `--success` / `--warning` / `--danger` | `#2E7D4F` / `#A8620A` / `#B3261E` | Holatlar |

### Qorong'i mavzu

| Token | Qiymat |
|---|---|
| `--bg` | `#0A1230` |
| `--surface` | `#111A40` |
| `--surface-2` | `#18224D` |
| `--border` | `#28346A` |
| `--text` | `#EEF1FA` |
| `--text-muted` | `#A7B1D2` |
| `--primary` | `#9AA6FF` (ustida `#0A1230`) |
| `--blue` | `#7FA6FF` |
| `--gold` | `#D9B562` |

Bosh sahifa hero qismi har ikki mavzuda to'q ko'k fonda (`#0A1230` → `#16205A` gradiyent) va oltin tola bilan.

## 3. Shishasimon effekt qoidalari

- Faqat to'q yoki gradiyentli fon ustida suzib turadigan qatlamlarda: sarlavha paneli, hero ichidagi kartochkalar, dialoglar.
- `backdrop-filter: blur(16px)`, fon shaffofligi 60–75%, ingichka yorug' chegara.
- Matn ostida kontrast har doim tekshiriladi; "shaffoflikni kamaytirish" sozlamasida effekt to'liq yuzaga almashadi.
- Ma'lumot jadvallari va formalar shishasimon emas: to'liq yuza.

## 4. Tipografiya

| Vazifa | Shrift | Sabab |
|---|---|---|
| Sarlavhalar, ma'ruza matni | Literata | Kitob o'qishga mo'ljallangan serif; lotin, kirill va `oʻ`/`gʻ` tekshirilgan |
| Interfeys | Onest | Lotin va kirill bir xil sifatda |

Shkala: 12, 14, 16, 18, 21, 24, 36, 48, 60, 72 px. Ma'ruza matni 18 px, satr 60–75 belgi. Shriftlar o'z serverimizdan.

## 5. Shakl, bo'shliq, soya, harakat

- Bo'shliq birligi 4 px; radius: 6 / 10 / 16 / to'liq; iyerarxiyaga qarab har xil.
- Soyalar: ikki daraja, ko'kish tusli (`rgb(15 26 61 / 0.08–0.16)`); qorong'i mavzuda soya o'rniga yorug' chegara.
- Harakat: sahifa ochilishida bitta asosiy lahza (oltin tolaning chizilishi); qolgani foydalanuvchi amaliga javob (ochilish, tasdiqlash). "Harakatni kamaytirish" hurmat qilinadi.

## 6. Panellar

| Panel | Asosiy kompozitsiya |
|---|---|
| Bosh sahifa | Hero (tola va P-I-L-L-A), 5 modul, AI mentor, videolar, imtihon simulyatori, yutuqlar, statistika, chaqiruvlar |
| Student | Bugungi reja, kompetensiya xaritasi, modullar, AI mentor, imtihon, reyting, xabarlar |
| Expert | Kutayotgan baholar navbati, AI dastlabki tahlili yonida rubrika |
| Admin | Chap navigatsiya guruhlari, global qidiruv, navbatlar, filtrlar |
| Tech Admin | Holat kartalari, grafiklar; shaxsiy ma'lumot niqoblangan |

Har bir rolning paneli va navigatsiyasi alohida.

## 7. Komponentlar

shadcn/ui asosida, PILLA tokenlari bilan: tugma, maydon, tanlov, dialog, jadval, yorliq, kartochka, bildirishnoma, bo'sh holat, yuklanish skeleti, grafiklar. Har biri: oddiy, ustida, fokus, o'chirilgan, yuklanmoqda, xato holatlari; 2 mavzu va 4 tilda tekshiriladi.

## 8. Amalga oshirilgan holat

Bosh sahifa ushbu tokenlarga o'tkazildi (2026-11-30, D-34): to'q ko'k, indigo, oltin; yorug' va qorong'i mavzu; tuzilma, shriftlar va ipak tolasi chizmasi saqlangan. Mazmuni 2-versiyaga moslangan: besh modul (P, I, L, L, A) va tadqiqot bo'limi; 1-versiyadagi "besh bosqich" bo'limi olib tashlangan. To'rt tilda, 360 px kenglikda gorizontal toshish yo'q, telefonda bosiladigan elementlar 44 px dan kichik emas (o'lchangan). Shishasimon effekt va milliy naqshlar hali qo'llanmagan: panellar bilan birga.
