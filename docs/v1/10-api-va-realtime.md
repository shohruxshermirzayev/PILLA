> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [API_SPECIFICATION.md](../API_SPECIFICATION.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 10. API va real vaqt aloqasi

Bu hujjat API ning qoidalari va asosiy manzillarini beradi. To'liq ro'yxat dasturlash paytida OpenAPI hujjatida avtomatik hosil bo'ladi.

## 1. Umumiy qoidalar

| Qoida | Tavsif |
|---|---|
| Asos manzil | `/api/v1` |
| Format | JSON, UTF-8 |
| Kirish | Seans cookie'si (`HttpOnly`, `Secure`, `SameSite=Lax`) |
| CSRF | O'zgartiruvchi so'rovlarda `X-CSRF-Token` sarlavhasi |
| Til | `Accept-Language` yoki foydalanuvchi sozlamasi; ko'p tilli maydonlar shu tilda qaytadi |
| Vaqt | ISO 8601, UTC |
| Sahifalash | Kursor asosida: `?limit=20&cursor=...`; javobda `next_cursor` |
| Saralash va filtr | `?sort=-created_at&filter[status]=active` |
| Takrorlanmaslik | To'lov va yuborish so'rovlarida `Idempotency-Key` sarlavhasi |
| Versiya | Manzilda (`v1`); buzuvchi o'zgarish yangi versiya |

## 2. Xato formati

```json
{
  "error": {
    "code": "AUTH_INVALID_CREDENTIALS",
    "message_key": "errors.auth.invalid_credentials",
    "details": { "field": "password" },
    "request_id": "01JE..."
  }
}
```

Server xato **matnini** qaytarmaydi, **kodini** qaytaradi; interfeys uni foydalanuvchi tilida ko'rsatadi. Shu tufayli barcha xato xabarlari uch tilda bo'ladi.

| HTTP | Qachon |
|---|---|
| 400 | So'rov noto'g'ri tuzilgan |
| 401 | Kirilmagan |
| 403 | Hisob bloklangan yoki tasdiqlanmagan |
| 404 | Topilmadi yoki ruxsat yo'q |
| 409 | Ziddiyat (takroriy username, holat mos emas) |
| 422 | Maydon tekshiruvi o'tmadi |
| 429 | Urinishlar chegarasi |

## 3. Asosiy manzillar

### 3.1. Hisob

| Usul | Manzil | Vazifa |
|---|---|---|
| POST | `/auth/register` | Ro'yxatdan o'tish |
| GET | `/auth/username-available` | Username bo'shligi |
| POST | `/auth/verify/telegram/start` | Tasdiqlash havolasini olish |
| GET | `/auth/verify/status` | Tasdiqlanganini tekshirish |
| POST | `/auth/verify/manual-request` | Qo'lda faollashtirishni so'rash |
| POST | `/auth/login` | Kirish |
| POST | `/auth/login/second-factor` | Admin ikkinchi bosqichi |
| POST | `/auth/logout` | Chiqish |
| POST | `/auth/recover/start` | Tiklashni boshlash |
| POST | `/auth/recover/confirm` | Kod va yangi parol |
| GET, DELETE | `/auth/sessions`, `/auth/sessions/:id` | Seanslar |
| GET, PATCH | `/me`, `/me/profile`, `/me/settings` | O'z ma'lumoti |
| POST | `/me/password` | Parolni o'zgartirish |
| GET, POST | `/me/consents` | Roziliklar |
| GET | `/reference/institutions`, `/faculties`, `/specializations` | Ma'lumotnomalar |

### 3.2. Kontent va baholash

| Usul | Manzil | Vazifa |
|---|---|---|
| GET | `/modules/:module/courses` | Kurslar |
| GET | `/courses/:id` | Kurs daraxti va o'zlashtirish |
| GET | `/lessons/:id` | Dars (joriy versiya) |
| POST | `/lessons/:id/progress` | Qatlamni boshlash yoki tugatish |
| POST | `/lessons/:id/exercises/:qid/answer` | Mashq javobi |
| GET | `/resources` | Resurslar |
| GET | `/assessments/available` | Topshirish mumkin bo'lganlar |
| POST | `/assessments/:id/attempts` | Urinishni boshlash |
| GET | `/attempts/:id` | Urinish holati, savollar |
| PUT | `/attempts/:id/answers/:itemId` | Javobni saqlash |
| POST | `/attempts/:id/submit` | Topshirish |
| GET | `/attempts/:id/result` | Natija |
| GET | `/me/competency-profile` | Kompetensiya profili |
| GET | `/me/progress` | O'sish dinamikasi |
| GET | `/me/history` | Tarix |
| GET | `/me/journey` | Bosqich va mezonlar holati |

### 3.3. Loyihalar

| Usul | Manzil | Vazifa |
|---|---|---|
| GET | `/projects` | Katalog |
| POST | `/projects` | Yaratish |
| GET, PATCH | `/projects/:id` | Ko'rish, tahrirlash |
| POST | `/projects/:id/versions` | Yangi versiya |
| GET | `/projects/:id/versions` | Versiyalar tarixi |
| POST | `/projects/:id/submit` | Tasdiqqa yuborish |
| GET, POST, DELETE | `/projects/:id/members` | A'zolar |
| POST | `/projects/:id/join-requests` | Qo'shilish so'rovi |
| GET, POST | `/projects/:id/comments` | Muhokama |
| POST | `/comments/:id/report` | Shikoyat |
| POST | `/projects/:id/orders` | Buyurtma yaratish |
| GET | `/orders/:id` | Buyurtma holati |
| POST | `/projects/:id/files/:fileId/download` | Yuklab olish havolasi |
| GET | `/me/downloads` | Yuklab olganlarim |

### 3.4. Amaliyot

| Usul | Manzil | Vazifa |
|---|---|---|
| GET, POST, PATCH, DELETE | `/practice/diary` | Kundalik |
| GET | `/practice/assignments` | Topshiriqlar |
| POST, PATCH | `/practice/assignments/:id/submissions` | Ish yuborish |
| GET, POST, PATCH | `/practice/lesson-plans` | Dars ishlanmalari |
| GET, POST | `/practice/videos` | Video kuzatuv |
| GET, POST, PATCH | `/practice/portfolio` | Portfolio |
| GET | `/practice/feedback` | Olingan fikrlar |
| POST | `/practice/final/request` | Yakuniy baholashga ariza |
| GET | `/practice/peers` | Fikr uchun ochiq ishlar (5-bosqich) |
| POST | `/feedback` | Fikr yozish |

### 3.5. Muloqot

| Usul | Manzil | Vazifa |
|---|---|---|
| GET | `/conversation` | O'z suhbati |
| GET | `/conversation/messages?before=&after=` | Xabarlar tarixi |
| POST | `/conversation/messages` | Xabar yuborish (`client_id` bilan) |
| POST | `/conversation/read` | O'qildi deb belgilash |
| GET | `/conversation/search?q=` | Qidiruv |
| GET | `/notifications` | Bildirishnomalar |
| POST | `/notifications/read` | O'qildi |
| GET, PUT | `/me/notification-preferences` | Sozlamalar |

### 3.6. Fayllar

| Usul | Manzil | Vazifa |
|---|---|---|
| POST | `/uploads` | Yuklash manzilini olish (tur, hajm, maqsad) |
| POST | `/uploads/:id/complete` | Yuklash tugadi; tekshirish |
| GET | `/files/:id/url` | Ko'rish manzili (ruxsat tekshiriladi) |

### 3.7. Mentor

| Usul | Manzil | Vazifa |
|---|---|---|
| GET | `/mentor/students` | Biriktirilgan talabalar |
| GET | `/mentor/queue` | Navbat |
| GET | `/mentor/submissions/:id` | Ish |
| POST | `/mentor/submissions/:id/review` | Baholash |
| POST | `/mentor/transitions/:id/decide` | 3→4 tasdiq |

### 3.8. Admin

Barcha manzillar `/admin` ostida va `admin` rolini talab qiladi.

| Guruh | Manzillar |
|---|---|
| Navbatlar | `/admin/queues`, `/admin/queues/:type` |
| Foydalanuvchilar | `/admin/users`, `/admin/users/:id`, `.../block`, `.../activate`, `.../recovery-code`, `.../roles`, `.../stage`, `.../sessions` |
| Ma'lumotnomalar | `/admin/reference/*`, `.../merge` |
| Mentorlar | `/admin/mentors`, `/admin/mentor-assignments` |
| Kontent | `/admin/courses`, `/admin/units`, `/admin/lessons`, `.../publish`, `/admin/resources`, `/admin/media`, `/admin/import/*` |
| Baholash | `/admin/questions`, `/admin/assessments`, `.../versions`, `.../publish`, `/admin/administrations`, `/admin/grading`, `/admin/rubrics`, `/admin/competencies` |
| Bosqichlar | `/admin/stages/requirements`, `/admin/stages/transitions`, `.../decide` |
| Loyihalar | `/admin/projects`, `.../review`, `/admin/comments/reports`, `/admin/downloads`, `/admin/orders`, `/admin/entitlements`, `/admin/payments/report` |
| Amaliyot | `/admin/practice/assignments`, `/admin/practice/submissions`, `/admin/portfolio`, `/admin/finals` |
| Muloqot | `/admin/conversations`, `/admin/conversations/:id/messages`, `.../close`, `.../reopen`, `/admin/broadcasts` |
| Tadqiqot | `/admin/studies`, `.../cohorts`, `.../measurement-points`, `/admin/indicators`, `.../recompute`, `/admin/quality-flags`, `/admin/exports` |
| Tizim | `/admin/analytics/*`, `/admin/certificates`, `/admin/achievements`, `/admin/audit`, `/admin/settings`, `/admin/legal`, `/admin/system` |

### 3.9. Ochiq manzillar

| Usul | Manzil | Vazifa |
|---|---|---|
| GET | `/public/projects`, `/public/projects/:slug` | Katalog |
| GET | `/public/certificates/:code` | Sertifikatni tekshirish |
| GET | `/public/legal/:type` | Huquqiy hujjat |
| GET | `/health` | Salomatlik |
| POST | `/webhooks/payments/:provider` | To'lov provayderi so'rovlari |

## 4. WebSocket

Manzil: `/ws` (Socket.IO). Ulanish seans cookie'si bilan tasdiqlanadi.

### 4.1. Serverdan mijozga

| Hodisa | Ma'lumot | Kimga |
|---|---|---|
| `message:new` | Xabar | Suhbat ishtirokchilari |
| `message:read` | `conversation_id`, `last_read_message_id` | Suhbat ishtirokchilari |
| `conversation:updated` | Holat, oxirgi xabar, o'qilmaganlar soni | Admin ro'yxati |
| `conversation:typing` | `conversation_id` | Qarshi tomon |
| `notification:new` | Bildirishnoma | Foydalanuvchi |
| `queue:updated` | Navbat turi va soni | Admin, mentor |
| `attempt:time` | Qolgan vaqt | Test topshirayotgan foydalanuvchi |
| `export:ready` | Eksport identifikatori | Admin |

### 4.2. Mijozdan serverga

| Hodisa | Ma'lumot |
|---|---|
| `message:send` | `client_id`, `body`, `attachment_ids`; server tasdiq qaytaradi |
| `conversation:read` | `last_read_message_id` |
| `conversation:typing` | — |

### 4.3. Ishonchlilik

1. Mijoz har bir xabarga `client_id` beradi. Server shu `client_id` bilan xabar bor bo'lsa, yangisini yaratmaydi.
2. Xabar avval bazaga yoziladi, keyin tarqatiladi.
3. Qayta ulanganda mijoz `GET /conversation/messages?after=<oxirgi id>` bilan o'tkazib yuborilganlarni oladi.
4. WebSocket ishlamasa, interfeys har 10 soniyada REST orqali tekshiradi.

## 5. Telegram-bot

| Buyruq yoki holat | Bot nima qiladi |
|---|---|
| `/start <token>` | Ro'yxatdan o'tish tokenini taniydi, "Raqamni ulashish" tugmasini ko'rsatadi |
| Kontakt ulashildi | Kontakt yuboruvchining o'ziniki ekanini va raqam ro'yxatdagi bilan mosligini tekshiradi; hisobni faollashtiradi |
| `/start` (tokensiz) | Hisobni ulash yo'riqnomasini beradi |
| Tiklash so'rovi | Bir martalik kodni yuboradi |
| Admin kirishi | Ikkinchi bosqich kodini yuboradi |
| Bildirishnoma | Qisqa matn va saytga havola |
| `/stop` | Bildirishnomalarni o'chiradi |
| `/lang` | Tilni tanlash |

Bot foydalanuvchi tilida yozadi. Bot orqali Admin bilan suhbat yuritilmaydi; suhbat faqat saytda.

## 6. To'lov provayderi so'rovlari

`POST /webhooks/payments/:provider`

1. Imzo yoki avtorizatsiya tekshiriladi.
2. So'rov `payment_transactions` ga to'liq yoziladi.
3. Buyurtma topiladi, summa solishtiriladi.
4. Holat o'zgaradi; `paid` bo'lsa huquq beriladi.
5. Takroriy so'rov o'sha natijani qaytaradi.

Batafsil: [14-hujjat](14-tolov-va-yuklab-olish-huquqi.md).
