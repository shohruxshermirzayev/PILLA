# PILLA — holat hisoboti (2026-11-30)

Kim uchun: loyiha egasi. Hisobot `develop` tarmog'idagi holatga tayanadi; har bir "tayyor" deb yozilgan narsa testdan o'tgan va CI'da tekshirilgan. Tekshirilmagan narsa alohida aytilgan.

## 1. Qisqacha

- **Poydevor to'liq tayyor:** 1-versiyadan 2-versiya arxitekturasiga migratsiya (M0–M7) tugagan — Next.js + O'zbekistonda o'rnatiladigan Supabase + Python AI xizmati.
- **Phase 1 (kirish va hisoblar) asosiy qismi brauzerda ishlaydi:** talaba ro'yxatdan o'tadi → Admin (ikki bosqichli kirish bilan) arizani ko'rib chiqadi → talaba kiradi va o'z sahifasini ko'radi. Hammasi 4 tilda (o'zbek lotin, o'zbek kirill, rus, ingliz).
- **Phase 1 dan qolgani:** parolni tiklashning sahifasi (baza qismi tayyor), email tasdiqlash va email orqali tiklash, seanslar ro'yxati, yangi qurilma haqida ogohlantirish, muassasalar ro'yxatini tahrirlash.
- **Modullar (P, I, L, L, A) hali qurilmagan** — bu Phase 2–3. Siz boshqa sessiyada ular uchun reja tuzyapsiz (`.scratch/modullar/`).
- Platforma **hali haqiqiy foydalanuvchilar uchun ochilmagan:** server, domen, email xizmati va huquqshunos matni sizdan kutilmoqda (6-bo'lim).

## 2. Nima tayyor (bosqichma-bosqich)

| Bosqich | Mazmuni | Hujjat |
|---|---|---|
| F0 | Monorepo, eski server va baza poydevori, CI | [F0_FINAL_REPORT.md](F0_FINAL_REPORT.md), teg `f0-final` |
| M0–M7 | Arxitektura migratsiyasi: Supabase muhiti, baza sxemasi, ikki muhitli testlar, RLS, Next.js server qatlami, AI xizmati skeleti, paritet (eski 42 testning har biri yangi tizimda o'z o'rniga ega) | [M0_REPORT.md](M0_REPORT.md) … [M7_PARITY_REPORT.md](M7_PARITY_REPORT.md) |
| Phase 1 · til va dizayn | 4 til, o'zbek kirill avtomatik transliteratsiya, yangi ranglar va bosh sahifa | D-33, D-34 |
| Phase 1 · baza | Ro'yxat maydonlari, muassasalar, arizalar tarixi, Admin funksiyalari (tasdiqlash, rad etish, ma'lumot so'rash, bloklash, rol berish/olish), "kamida bitta faol Admin" qoidasi, urinishlar hisoblagichi, birinchi Admin, parolni tiklash kodlari | D-45–D-50, D-56 |
| Phase 1 · server | Ro'yxatdan o'tish, foydalanuvchi nomi bilan kirish, chiqish, seansni yangilash, urinishlar chegarasi, parol siyosati | D-51 |
| Phase 1 · sahifalar | Ro'yxatdan o'tish, kirish, ariza holati (kutilmoqda / ma'lumot so'ralgan — qayta yuborish / rad etilgan / bloklangan), talaba bosh sahifasi | D-52 |
| Phase 1 · Admin | Ikki bosqichli kirish (TOTP), arizalar navbati va qarorlar, foydalanuvchilar (qidiruv, rollar, bloklash), birinchi Admin buyrug'i | D-48, D-53 |
| Phase 1 · xavfsizlik | Xavfsizlik sarlavhalari (CSP va boshqalar), formalar JavaScript'siz ham ishlaydi | D-54, D-55 |

Barcha qarorlar: [DECISIONS.md](DECISIONS.md). Talablar holati: [FUNCTIONAL_SPECIFICATION.md](FUNCTIONAL_SPECIFICATION.md) §1–2.

## 3. Hozir brauzerda nima ishlaydi

| Sahifa | Kim uchun | Nima qiladi |
|---|---|---|
| `/{til}` | Hamma | Bosh sahifa: platforma, besh modul (to'liq nomlari bilan, GLOSSARY.md bo'yicha), tadqiqot; ro'yxatdan o'tish va kirish havolalari |
| `/{til}/register` | Mehmon | Ariza: hisob, shaxsiy ma'lumotlar, o'qish joyi. Foydalanuvchi nomi bandligi yozish paytida tekshiriladi |
| `/{til}/login` | Mehmon | Foydalanuvchi nomi va parol bilan kirish |
| `/{til}/app` | Kirgan foydalanuvchi | Ariza holati yoki tasdiqlangan hisob uchun bosh sahifa (modullar "Tez orada"); Admin va Expert uchun TOTP sozlash yoki kod |
| `/{til}/admin` | Admin (TOTP bilan) | Arizalar navbati: tasdiqlash, ma'lumot so'rash, rad etish (izoh bilan) |
| `/{til}/admin/users` | Admin (TOTP bilan) | Foydalanuvchilar: qidiruv, holat filtri, rol berish/olish, bloklash |

Lokal ishga tushirish va birinchi Admin: [README.md](../README.md).

## 4. Testlar (oxirgi to'liq CI: run 46410201879, commit `ab2046d`, hammasi yashil)

| To'plam | Soni |
|---|---|
| Umumiy paket (qoidalar: telefon, foydalanuvchi nomi, parol, transliteratsiya) | 206 |
| Baza va rollar — jarayon ichidagi PostgreSQL / haqiqiy Supabase | 305 / 336 (bu hisobotdagi commit bilan) |
| Veb — birlik / yig'ilgan server / haqiqiy Supabase bilan | 202 / 45 / 22 |
| Brauzer testlari (Playwright): oqimlar, qulaylik (axe, WCAG 2.2 AA, ikki mavzu), telefon ekrani 360 px, JavaScript'siz formalar | 35 |
| AI xizmati (Python) | 91 |
| Eski tizim testlari (to'rt muhitda) | 42 |

Himoya testlari ataylab buzib tekshirilgan: baza qoidalari 35 ta, veb kirish qismi 30 ta, interfeys 4 ta — hammasini testlar ushlagan. Batafsil: [TEST-STATUS.md](../TEST-STATUS.md).

Brauzer testlari bu bosqichda bir nechta haqiqiy xatoni topdi va ular tuzatildi: qulaylik (havola nomlari), Admin seansida hisob sahifasi ochilmasligi, skript yuklanmasdan bosilgan formada xato ko'rinmasligi (CI'dagi beqaror testning sababi).

## 5. Xavfsizlik bo'yicha asosiy narsalar

- Har bir jadvalda RLS; ruxsat bazada tekshiriladi (server faqat takrorlaydi). Admin huquqlari faqat ikki bosqichli kirishdan o'tgan seansda.
- Imtiyozli amallar (qaror, rol, bloklash) faqat baza funksiyalari orqali, har biri auditga yoziladi. Admin o'zini bloklay olmaydi, o'z Admin rolini ololmaydi; tizimda kamida bitta faol Admin qoladi (bir vaqtda bajarilgan amallarda ham).
- Kirish: noto'g'ri parol va mavjud bo'lmagan foydalanuvchi uchun bir xil javob; urinishlar chegarasi (bazada, kalit — xesh).
- Seans HttpOnly cookie'da; chiqqandan keyin "orqaga" tugmasi hisob sahifasini ko'rsatmaydi.
- Repozitoriy ochiq: har yuklashda maxfiy kalit skaneri; kalit yoki haqiqiy ma'lumot commit qilinmagan.

## 6. Sizdan kutilayotgan narsalar ([BLOCKERS.md](../BLOCKERS.md))

| № | Nima kerak | Nimani to'xtatib turibdi |
|---|---|---|
| B-01 | Pull request ochish (xohlasangiz) — menda vosita yo'q | Hech narsa |
| B-02 | Eski kodni olib tashlashga (M8) alohida tasdiq | Eski kod hozircha saqlanadi |
| B-03 | `main` ga birlashtirishga tasdiq | Hammasi `develop` da |
| B-04 | Server (provayder, quvvat, to'lov) | Sinov va ishchi server, haqiqiy foydalanuvchilar |
| B-05 | Huquqshunos: shaxsiy ma'lumotga rozilik va maxfiylik siyosati matni, AI'ga uzatish, voyaga yetmaganlar | Haqiqiy foydalanuvchilarni ro'yxatdan o'tkazish (forma hozir rozilik bandisiz) |
| B-06 | Email xizmati (SMTP) | Email tasdiqlash, email orqali parol tiklash |
| B-07 | AI kalitlari va budjet | AI funksiyalari (Phase 4) |
| B-08 | Video saqlash yechimi | Namunali dars videolari |
| B-09 | Click va Payme hisoblari | Haqiqiy to'lov (hozir faqat test rejimi rejalashtirilgan) |
| B-10 | Tadqiqot vositalari va guruhlar | Phase 5 |
| B-11 | O'quv kontenti | Modullar mazmuni |
| B-12 | Domen | Ishchi manzil, HTTPS |
| B-13 | `main` uchun himoya qoidasi (tavsiya) | Hech narsa |
| B-14 | O'zbek kirill matnini mutaxassis ko'rishi | Kirill sahifalarning yakuniy imlosi |

## 7. Qolgan ishlar

**Phase 1 (men mustaqil davom ettiraman):**

1. Parolni tiklash — server amali, `/{til}/recover` sahifasi va Admin'dagi "tiklash kodi" tugmasi (baza qismi tayyor, D-56).
2. Email tasdiqlash (AUTH-05) va email orqali tiklash — lokal pochta tutqich bilan; haqiqiy yuborish B-06 dan keyin.
3. Seanslar ro'yxati va masofadan tugatish (AUTH-09); yangi qurilmadan kirish haqida ogohlantirish, `security_events` (AUTH-10).
4. Muassasalar ma'lumotnomasini Admin tahrirlashi; Technical Administrator paneli va vaqtinchalik to'liq kirish (RBAC-04).
5. 404 sahifa matni JavaScript'siz ko'rinmaydi (K-13).

**Phase 2–3 (modullar):** reja sizning sessiyangizda tuzilmoqda (`.scratch/modullar/map.md`, 12 ta qaror ticket'i); ularning qarorlari `docs/` ga ko'chirilgach qurishni boshlayman. Phase 4–8 (AI, tadqiqot, to'lov, QA, deploy): [ROADMAP.md](ROADMAP.md).

## 8. Repozitoriy holati

- Ish tarmog'i `develop` (GitHub'da). `main` tegilmagan. `f0-final` tegi — orqaga qaytish nuqtasi.
- `main` dan keyin `develop` da 66 ta commit; birlashtirish va pull request sizning tasdig'ingiz bilan (B-01, B-03). Solishtirish: https://github.com/shohruxshermirzayev/PILLA/compare/main...develop
- Ishni davom ettirish yo'riqnomasi va joriy vazifa: [PROGRESS.md](../PROGRESS.md).
- Boshqa sessiyangiz `develop` ga yuklagan rejalashtirish fayllari (`.scratch/modullar/`, `GLOSSARY.md`) saqlangan va o'zgartirilmagan; modul nomlari GLOSSARY.md bo'yicha to'liq ko'rinishga keltirildi.
