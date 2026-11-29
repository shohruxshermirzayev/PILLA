# Rollar va ruxsatlar matritsasi

Rollar (CONFIRMED): **Admin**, **Student**, **Expert**, **Technical Administrator**. Ruxsatlar ikki qatlamda tekshiriladi: server kodida va RLS'da. Holat: rejalashtirilgan (Phase 1 da amalga oshiriladi).

## 1. Model

- `roles`, `permissions`, `role_permissions`, `user_roles` jadvallari; yangi rol kod o'zgartirmasdan qo'shiladi.
- Qamrov: `own` (o'ziniki), `assigned` (biriktirilgan), `all` (hammasi), `masked` (shaxsiy maydonlarsiz).
- Ruxsatlar ro'yxatining manbai `packages/shared/src/access.ts`; bazadagi ro'yxat migratsiya bilan to'ldiriladi va test ikkalasi bir xilligini tekshiradi.
- Hisob `active` bo'lmaguncha (Admin tasdig'igacha) RLS hech qanday ma'lumot bermaydi; faqat o'z ariza holatini ko'radi.

## 2. Matritsa

Belgilar: ✓ hammasi · **o'** o'ziniki · **b** biriktirilgan · **n** niqoblangan · **v** vaqtinchalik, Admin bergan va auditlanadigan ruxsat bilan · — yo'q.

| Amal | Student | Expert | Tech Admin | Admin |
|---|---|---|---|---|
| Profilni ko'rish va tahrirlash | o' | o' | o' | ✓ |
| Ro'yxat arizalarini ko'rish, tasdiqlash, rad etish | — | — | — | ✓ |
| Boshqa foydalanuvchi profilini ko'rish | — | b | n (v) | ✓ |
| Rol berish, bloklash, seanslarni tugatish | — | — | — | ✓ |
| Nashr qilingan kontentni o'qish | ✓ | ✓ | — | ✓ |
| Kontent yaratish, nashr qilish | — | taklif | — | ✓ |
| Test topshirish | o' | — | — | — |
| Natijalarni ko'rish | o' | b | — | ✓ |
| Rubrika bo'yicha baholash | — | b | — | ✓ |
| AI dastlabki tahlilini ko'rish | o' | b | — | ✓ |
| Loyiha yuklash | ✓ | ✓ | — | ✓ |
| Loyiha moderatsiyasi | — | — | — | ✓ |
| Pullik faylni yuklab olish | to'lovdan keyin | to'lovdan keyin | — | ✓ |
| To'lov hisobotlari | o' (tarix) | — | — | ✓ |
| Portfolio va amaliyot ishlari | o' | b | — | ✓ |
| Admin bilan chat | o' | — | — | ✓ |
| AI mentor | o' | o' | — | ✓ |
| AI xotirasini ko'rish, tahrirlash, o'chirish | o' | — | — | — (faqat talaba roziligi bilan) |
| Bilim bazasiga manba taklif qilish | ✓ | ✓ | — | ✓ |
| Manbani ilmiy tekshirish | — | ✓ | — | ✓ |
| Manbani nashr qilish | — | — | — | ✓ |
| AI provayderlari, budjet | — | — | holat (n) | ✓ |
| Tadqiqot: ishtirokchi, guruh, eksport | — | — | — | ✓ |
| Sertifikat berish, bekor qilish | — | — | — | ✓ |
| Reyting | ✓ (guruh a'zoligisiz) | ✓ | — | ✓ |
| Yordam tiketi | o' | o' | texnik (n) | ✓ |
| Audit jurnali | — | — | n | ✓ |
| Infratuzilma, zaxira holati, xatolar | — | — | ✓ | ✓ |
| Sozlamalar | — | — | — | ✓ |

## 3. Maxsus qoidalar

1. **Expert** barcha talabalar yoki tadqiqot yozuvlariga avtomatik kirmaydi: faqat `expert_assignments` dagi faol biriktirishlar.
2. **Technical Administrator** shaxsiy ma'lumotni standart holatda niqoblangan ko'radi. To'liq kirish faqat Admin bergan, muddati cheklangan va auditlanadigan ruxsat (`sensitive_access_grants`) bilan.
3. **Admin va Expert** uchun ikki bosqichli kirish (TOTP) majburiy.
4. Admin o'z rolini olib tashlay olmaydi; tizimda kamida bitta faol Admin qoladi.
5. Ruxsat berilmagan obyekt uchun javob "topilmadi": obyekt mavjudligi oshkor bo'lmaydi.
6. Rol berish, olib tashlash, niqobsiz kirish va barcha Admin amallari auditga yoziladi.
7. Reytinglarda tadqiqot guruhi a'zoligi ko'rinmaydi.

## 4. Testlar

Har bir katak uchun RLS testi: ruxsat etilgan rol ko'radi, qolganlari ko'rmaydi. CI'da haqiqiy Supabase ustida yuradi (D-32).
