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

### 2026-12-06: dizayn tizimi v2 (feat/design-system)

**G'oya — qurt → pilla → kapalak.** Talabaning yo'li uch bosqich bilan ko'rsatiladi (Student paneli, `GrowthPath`): faol modullar soni 0–1 — *qurt*, 2–3 — *pilla*, 4+ yoki amaliyot yakunlangan — *kapalak* (`growthOf`, `lib/progress-shared.ts`; qoida ekranda ochiq yoziladi, bu baho emas). Belgi (`components/logo.tsx`): tanasi tola o'ralgan pilla bo'lgan kapalak — qanotlar firuza (Samarqand koshinlari), pilla oltin. Belgi vaqtinchalik: yakuniy logotip mijoz tasdig'idan keyin.

**Qo'shilgan tokenlar** (`globals.css`, yorug' / qorong'i):

| Token | Yorug' | Qorong'i | Qo'llanishi |
|---|---|---|---|
| `--gold-ink` | `#8E6A1E` | `#D9B562` | Oltin matn/harf (oq fonda AA kontrast) |
| `--firuza` | `#0A6E74` | `#5ED0C9` | Ikkinchi urg'u: AI mentor, «hozirgi bosqich» |
| `--hero-firuza` | `#5ED0C9` | `#5ED0C9` | Lojuvard (girih) yuzasi ustida |
| `--radius-field` / `--radius-card` / `--radius-panel` | 10 / 16 / 24 px | | Iyerarxiya bo'yicha radius |
| `--ease-silk` | `cubic-bezier(0.22, 0.61, 0.36, 1)` | | Yagona harakat egri chizig'i |
| `--header-h` | 0 | | Sarlavha yopishqoq emas (kattalashtirilgan ekranda joy egallamaydi, maydonlarni yopmaydi — WCAG 1.4.10, 2.4.11); ichki yopishqoq panellar `top-(--header-h)` |
| `--bottom-nav-h` | telefonda ilova: 3.5rem + safe-area | | `scroll-padding-bottom` (fokus pastki panel ostida qolmaydi) |

**Komponent sinflari** (`@layer components`): `.btn` + `.btn-primary` / `.btn-secondary` / `.btn-quiet` / `.btn-danger`, `.btn-lg` (48 px); `.card`, `.card-raised`; `.field`; `.badge`, `.badge-firuza`, `.badge-gold`; `.page-title`; `.silk-track` / `.silk-fill` (ipak tolasi progress chizig'i); `.silk-rule` (sarlavha ostidagi oltin→firuza tola); `.girih-surface` (lojuvard fon + sakkiz qirrali yulduz naqshi, to'liq `background-color` — axe kontrastni to'g'ri o'lchaydi); `.stage-reveal` (yagona kirish harakati, «harakatni kamaytirish»da o'chadi). Modullardagi tugma konstantalari (`primaryButton`, `quietButton`, …) shu sinflarga o'tkazildi; 62 faylda kartochka `.card` ga.

**Navigatsiya:** `ModuleNav` — P · I · L · L · A harflari navigatsiyaning o'zi. ≥ 768 px: sarlavha ostidagi qator (sarlavha ham, bu qator ham yopishqoq emas — yopishqoq blok aylantirilgan maydonlarni yopib qo'yardi, axe target-size; telefonda modullar pastki panelda) (Bosh sahifa, 5 modul, AI mentor), faol bo'lim ostida oltin→firuza tola va `aria-current="page"`. Telefonda: pastki 5 ustunli panel (har tugma ≥ 44 × 56 px), sahifa pastida panel balandligicha bo'sh joy.

**Sahifalar:** Student paneli (girih hero, rivojlanish yo'li, 5 modul kartasi, tezkor amallar, mentor kartasi, xavfsizlik formalari 2 ustunda), kirish/ro'yxatdan o'tish/tiklash (≥ 1024 px da chap tomonda girih hikoya paneli), barcha modul sahifalari (tugma va kartochka sinflari orqali).

**Tekshiruv:** axe (WCAG 2.2 AA) — a11y, account, admin, linguistics, observation spec'lari o'tdi; 360 px da gorizontal aylanish yo'q (layout spec, 4 til); to'liq brauzer to'plami 102/109 (2 yiqilish: biri eski test sanasi — tuzatilgan, biri yopishqoq sarlavha ostida qolgan maydon — `--header-h` bilan tuzatilgan; qayta ishga tushirishda 65/65).

**Hali qilinmagan:** bosh sahifa hero'ni yangi belgiga moslash, Admin/Expert panellarining alohida kompozitsiyasi (§6), chat va bildirishnomalar sahifalarini sayqallash, shishasimon effekt (§3).
