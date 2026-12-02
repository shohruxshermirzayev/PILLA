# Rollar va ruxsatlar matritsasi

Rollar (CONFIRMED): **Admin**, **Student**, **Expert**, **Technical Administrator**. Ruxsatlar ikki qatlamda tekshiriladi: server kodida va RLS'da. Holat: rollar va ruxsat kodlari bazada va umumiy paketda amalga oshirilgan (M2, 5-bo'lim); hisob, rollar va audit uchun RLS siyosatlari va rol testlari amalga oshirilgan (M4, [M4_REPORT.md](M4_REPORT.md) §2, §4); qolgan kataklar tegishli funksiyalar bilan birga.

## 1. Model

- `roles`, `permissions`, `role_permissions`, `user_roles` jadvallari; yangi rol kod o'zgartirmasdan qo'shiladi.
- Qamrov: `own` (o'ziniki), `assigned` (biriktirilgan), `all` (hammasi), `masked` (shaxsiy maydonlarsiz).
- Ruxsatlar ro'yxatining manbai `packages/shared/src/v2/access.ts` (`accessV2`); bazadagi ro'yxat migratsiya bilan to'ldiriladi va test ikkalasi bir xilligini tekshiradi. 1-versiya ro'yxati (`access.ts`) eski server olib tashlanmaguncha saqlanadi.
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
3. **Admin va Expert** uchun ikki bosqichli kirish (TOTP) **ixtiyoriy, lekin tavsiya etiladi** (D-67; avval majburiy edi — D-42). Bazada tekshiriladi: TOTP yoqilgan foydalanuvchida bu rollarning ruxsatlari faqat kod bilan tasdiqlangan (`aal2`) seansda amal qiladi; yoqilmagan bo'lsa parol bilan kirgan seansda ham.
4. Admin o'z rolini olib tashlay olmaydi; tizimda kamida bitta faol Admin qoladi. Bazada ta'minlangan: funksiya va trigger bilan, bir vaqtda bajarilgan amallarda ham (Phase 1; D-46, D-49).
5. Ruxsat berilmagan obyekt uchun javob "topilmadi": obyekt mavjudligi oshkor bo'lmaydi. Baza funksiyalarida: `PL001` kodi ruxsat yo'qligi va obyekt yo'qligi uchun bir xil.
6. Rol berish, olib tashlash, niqobsiz kirish va barcha Admin amallari auditga yoziladi. Ariza qarori, bloklash, rol berish va olish — amal bilan bitta tranzaksiyada (Phase 1); qolganlari tegishli funksiya bilan birga.
7. Reytinglarda tadqiqot guruhi a'zoligi ko'rinmaydi.

## 4. Testlar

Har bir katak uchun RLS testi: ruxsat etilgan rol ko'radi, qolganlari ko'rmaydi. CI'da haqiqiy Supabase ustida yuradi (D-32).

## 5. Ruxsat kodlari (amalga oshirilgan, M2)

Rol kodlari: `student`, `expert`, `tech_admin`, `admin`. Quyidagi jadval bazadagi `role_permissions` va [packages/shared/src/v2/access.ts](../packages/shared/src/v2/access.ts) bilan bir xil; test buni tekshiradi. Bu yerda faqat hozirgacha qurilgan qismlar uchun kerakli kodlar bor: matritsaning qolgan kataklari uchun kodlar tegishli funksiya quriladigan bosqichda, migratsiya bilan birga qo'shiladi.

Belgilar: ✓ hammasi (`all`) · **b** biriktirilgan (`assigned`) · **n** niqoblangan (`masked`) · — yo'q.

| Kod | Ma'nosi | Student | Expert | Tech Admin | Admin |
|---|---|---|---|---|---|
| `users.read` | Foydalanuvchilarni ko'rish | — | b | n | ✓ |
| `users.manage` | Bloklash, faollashtirish, rol berish | — | — | — | ✓ |
| `registrations.review` | Ro'yxat arizalarini ko'rish, tasdiqlash, rad etish | — | — | — | ✓ |
| `content.manage` | Dars va resurslarni boshqarish | — | — | — | ✓ |
| `assessments.manage` | Test va savollarni boshqarish | — | — | — | ✓ |
| `assessments.grade` | Qo'lda baholash | — | b | — | ✓ |
| `projects.moderate` | Loyihalarni moderatsiya qilish | — | — | — | ✓ |
| `practice.review` | Amaliyot ishlarini ko'rish va baholash | — | b | — | ✓ |
| `experts.assign` | Ekspertga talaba biriktirish | — | — | — | ✓ |
| `messages.admin` | Barcha suhbatlarni yuritish | — | — | — | ✓ |
| `notifications.broadcast` | Ommaviy bildirishnoma yuborish | — | — | — | ✓ |
| `payments.read` | To'lov hisobotlarini ko'rish | — | — | — | ✓ |
| `certificates.manage` | Sertifikatlarni boshqarish | — | — | — | ✓ |
| `research.manage` | Tadqiqot guruhlari va ko'rsatkichlarini boshqarish | — | — | — | ✓ |
| `research.export` | Tadqiqot ma'lumotini eksport qilish | — | — | — | ✓ |
| `audit.read` | Audit jurnalini ko'rish | — | — | n | ✓ |
| `infrastructure.read` | Infratuzilma, zaxira va xatolar holatini ko'rish | — | — | ✓ | ✓ |
| `settings.manage` | Platforma sozlamalarini boshqarish | — | — | — | ✓ |

Talabaning o'z ma'lumoti ustidagi amallari ruxsat kodi bilan emas, egalik tekshiruvi bilan boshqariladi. 1-versiyadan farqi: `stages.decide` olib tashlangan (bosqich tushunchasi yo'q), `mentors.assign` → `experts.assign`, `registrations.review` va `infrastructure.read` qo'shilgan.

