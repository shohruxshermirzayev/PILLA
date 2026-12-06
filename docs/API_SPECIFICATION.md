# API spetsifikatsiyasi

Holat: rejalashtirilgan. Har bir manzil amalga oshirilganda shu hujjat yangilanadi.

## 1. Uch qatlam

| Qatlam | Qachon ishlatiladi | Ruxsat |
|---|---|---|
| **Supabase (PostgREST) foydalanuvchi sessiyasi bilan** | Oddiy o'qish va yozish: o'z profili, darslar, natijalar, xabarlar | RLS |
| **Next.js server amallari** (`/api/...`, server actions) | Bir nechta jadvalni o'zgartiradigan, tashqi xizmat yoki service role talab qiladigan amallar | Server kodi + RLS |
| **FastAPI** (`/ai/...`, faqat Next.js serveridan) | AI, RAG, hujjat tahlili, statistik hisob | Ichki token + foydalanuvchi identifikatori; brauzerdan to'g'ridan-to'g'ri yopiq |

## 2. Umumiy qoidalar

| Qoida | Tavsif |
|---|---|
| Format | JSON, UTF-8; vaqt ISO 8601 (UTC) |
| Kirish | Supabase sessiyasi (HttpOnly cookie); server uni tekshiradi |
| Tekshirish | Har bir kirish Zod sxemasi bilan |
| Xato | `{ "error": { "code": "AUTH_PENDING_APPROVAL", "request_id": "..." } }`; matnni interfeys foydalanuvchi tilida ko'rsatadi |
| Takrorlanmaslik | To'lov va topshirish amallarida `Idempotency-Key` |
| Tezlik chegarasi | Kirish, ro'yxat, parol tiklash, AI, yuklash uchun alohida |
| Ruxsat yo'q | 404 (obyekt mavjudligi oshkor bo'lmaydi) |

| HTTP | Qachon |
|---|---|
| 400 / 422 | Noto'g'ri so'rov / maydon tekshiruvi |
| 401 | Kirilmagan |
| 403 | Hisob tasdiqlanmagan yoki bloklangan |
| 404 | Topilmadi yoki ruxsat yo'q |
| 409 | Ziddiyat (band username, holat mos emas) |
| 429 | Tezlik chegarasi |
| 503 | Bog'liq xizmat (AI provayder, baza) ishlamayapti |

## 3. Next.js server manzillari (Phase 1–3)

| Usul | Manzil | Vazifa | Faza |
|---|---|---|---|
| POST | Ro'yxatdan o'tish (server amali, D-51) | Ariza: Auth foydalanuvchisi + `pending` profil, so'ng avtomatik kirish va `/{til}/app`. **Amalga oshirilgan** (sahifa `/{til}/register`) | 1 |
| GET | `/api/institutions?locale=` | Faol muassasalar ro'yxati (`{ items: [{ id, label }] }`), brauzer 5 daqiqa saqlaydi; 503 — baza. **Amalga oshirilgan** (D-55) | 1 |
| GET | `/api/auth/username-available?username=` | Username bandligi: `{ available }` yoki `{ available: false, reason }`; 429 — chegara, 503 — baza. **Amalga oshirilgan** | 1 |
| POST | Kirish (server amali, D-51) | Username + parol → HttpOnly cookie'dagi seans → `/{til}/app`. **Amalga oshirilgan** (sahifa `/{til}/login`) | 1 |
| POST | `/api/auth/logout` | Chiqish: oddiy HTML forma, javob 303 bilan bosh sahifaga to'liq o'tish (brauzer xotirasidagi sahifalar tozalanadi, D-52); boshqa saytdan kelgan so'rov 403. **Amalga oshirilgan** | 1 |
| POST | `/api/auth/recover/email` | Email orqali tiklash havolasi | 1 |
| POST | Parolni tiklash (server amali, D-56) | Username + Admin bergan bir martalik kod + yangi parol → `consume_recovery_code`, Auth'da parol yangilanadi, `revoke_user_sessions` bilan barcha seanslar tugatiladi, so'ng `/{til}/login?recovered=1`. Xato kodlari: `INVALID_INPUT` (maydon xatolari), `INVALID_RECOVERY` (noto'g'ri username, kod, eskirgan yoki ishlatilgan kod — bir xil javob), `RATE_LIMITED` (hisob bo'yicha soatiga 10 noto'g'ri urinish, manzil bo'yicha soatiga 30 urinish), `UNAVAILABLE`. Parol kod ishlatilishidan oldin tekshiriladi. **Amalga oshirilgan** (sahifa `/{til}/recover`; kirish sahifasida "Parolni unutdingizmi?" havolasi) | 1 |
| POST | Admin: tiklash kodi (server amali, D-56) | `create_recovery_code` orqali Adminning o'z seansi bilan (Admin, aal2); kod faqat shu javobda ko'rsatiladi, bazada xesh. Xatolar: `PL001` topilmadi, `PL002` holat mos emas (bloklangan, rad etilgan), `PL003` o'z hisobi. **Amalga oshirilgan** (`/{til}/admin/users`, "Tiklash kodi" tugmasi) | 1 |
| POST | Admin: emailsiz hisob ochish (server amali, D-72) | Adminning o'z seansi bilan `can_manage_users` → maxfiy kalit bilan faqat Auth hisobi (texnik manzil, ko'rsatilmaydigan tasodifiy parol) → Adminning o'z seansi bilan `admin_create_account` (profil, rol, kod, audit); xato bo'lsa Auth hisobi o'chiriladi. Javob: username va bir martalik kod (faqat shu javobda). Xatolar: `INVALID_INPUT` (maydonlar), `USERNAME_TAKEN`, `PHONE_TAKEN`, `NOT_PERMITTED`, `UNAVAILABLE`, `INTERNAL`. **Amalga oshirilgan** (`/{til}/admin/users/new`) | 1 |
| POST | Ariza bo'yicha qaror (server amali, D-53) | Tasdiqlash, rad etish, ma'lumot so'rash — `review_registration` orqali. **Amalga oshirilgan** (sahifa `/{til}/admin`) | 1 |
| POST | Rol berish/olish, bloklash (server amallari, D-53) | `grant_role`, `revoke_role`, `set_profile_blocked` orqali. **Amalga oshirilgan** (sahifa `/{til}/admin/users`) | 1 |
| POST | `/api/admin/portfolio` | Admin portfoliosi: yangi yutuq (multipart forma: maydonlar + asl PDF, 20 MB gacha). Server PDF imzosi, hajmi va xeshini tekshiradi, faylni Admin seansi bilan `portfolio-originals` ga yuklab `create_portfolio_achievement` ni chaqiradi; javob 303. Boshqa saytdan — 403; Admin emas — 404. **Amalga oshirilgan** (`/{til}/admin/portfolio`) | — |
| GET, POST | `/api/admin/portfolio/{id}/original` | Asl PDF'ni yuklab olish (ilova sifatida) va almashtirish (`replace_portfolio_original`: yangi reviziya, qoralama, eski fayllar o'chiriladi). Faqat Admin. **Amalga oshirilgan** | — |
| POST | `/api/admin/portfolio/{id}/pages` | Bitta sahifa rasmi (JPEG, 5 MB gacha): Admin brauzeri pdf.js bilan chizadi, server PDF'ni ochmaydi. **Amalga oshirilgan** | — |
| POST | `/api/admin/portfolio/{id}/previews` | Rasm natijasi (JSON): `{revision, pageCount}` → `complete_portfolio_previews` (hamma sahifa bo'lsa); `{revision, error}` → `fail_portfolio_previews`. **Amalga oshirilgan** | — |
| POST | `/api/admin/portfolio/photo` | Loyiha boshqaruvchisi surati (JPEG, PNG, WebP; tur fayl imzosidan) yoki `action=delete`. **Amalga oshirilgan** | — |
| GET | `/api/portfolio/{id}/{revision}/{page}` | Sahifa rasmi: so'rov egasi seansi bilan (kirmagan — anon); e'lon qilingan yutuqning joriy sahifalari hammaga, qoralama faqat Admin'ga (Storage siyosati). Yo'q va ruxsat yo'q — 404. **Amalga oshirilgan** (`/{til}/portfolio`) | — |
| GET | `/api/portfolio/photo` | Loyiha boshqaruvchisi surati (hammaga). **Amalga oshirilgan** | — |
| GET | `/api/chat/unread` | O'qilmagan suhbatlar soni (sarlavhadagi belgi). **Amalga oshirilgan** | — |
| GET, POST | `/api/chat/{id}/state` | GET — `{ status, lastMessageAt, readUpTo }` (matnsiz; ochiq sahifa har 5 s so'raydi, D-73); POST — `ch_mark_read`. Ko'ra olmaydiganga 404, chegara 429. **Amalga oshirilgan** | — |
| POST | `/api/chat/{id}/files` | Chat fayli (≤ 10 MiB; tur fayl imzosidan), `ch_attach_file` faqat server tekshiruvidan keyin. **Amalga oshirilgan** | — |
| GET | `/api/chat/files/{fileId}` | Faylni yuklab olish — so'rov egasi seansi bilan (RLS; yashirilgan xabar fayli faqat Admin'ga). **Amalga oshirilgan** | — |
| GET | `/{til}/messages?q=` | Suhbatlar qidiruvi (mavzu va xabar matni, 2–100 belgi; D-73). **Amalga oshirilgan** | — |
| GET | `/api/admin/analytics/export?format=csv\|xlsx&locale=&period=&from=&to=&bucket=&institution=&faculty=&specialization=&group=&course=&studyForm=&module=` | Analitika markazi tanlovi bo'yicha jadvallar (Umumiy, Dinamika, Modullar, Taqsimot, Portfolio) — fayl `pilla-analitika-{from}_{to}.csv/.xlsx`. Faqat sonlar va guruh nomlari. Boshqa saytdan 403, noto'g'ri format 400, kirmagan 401, Admin emas 404 (`PL001`), noto'g'ri davr/filtr 400 (`22023`), baza 503; `Cache-Control: no-store` (D-75). **Amalga oshirilgan** | — |
| POST | `/api/linguistics/lectures/{lectureId}/media` | L-1 mavzu materiali (D-76): tana — fayl (PNG, JPEG, PDF, DOCX, PPTX, XLSX; ≤ 10 MiB), sarlavhalar `x-file-name`, `x-alt` (rasm uchun majburiy). `lg_media_reserve` foydalanuvchi seansi bilan → server imzo, aniq o'lcham, SHA-256 ni tekshiradi, rasmdan metama'lumotni olib tashlaydi, Storage'ga o'zi yozadi → `lg_attach_media` (service_role). Javoblar: 403 boshqa sayt, 411/413/415, 400 `name`/`alt`, 401, 404 ruxsat yo'q, 409 `notDraft`/`limit`, 429, 503. **Amalga oshirilgan** | — |
| GET | `/api/linguistics/media/{id}[?download=1]` | Materialni ochish (rasm, PDF — inline) yoki yuklab olish; ruxsat — `lg_media` RLS (mavzuni ko'ra olgan), so'ng server kaliti bilan uzatiladi. Ko'ra olmaydiganga 404, kirmaganga 401; `no-store`, `nosniff`, `sandbox` CSP. **Amalga oshirilgan** | — |
| PATCH, DELETE | `/api/linguistics/media/{id}` | PATCH `{ name, alt }` → `lg_update_media`; DELETE → `lg_delete_media`, so'ng Storage obyekti server nomidan o'chiriladi. Faqat qoralama mavzu (409 `notDraft`). **Amalga oshirilgan** | — |
| POST | Admin: sinov hisobi belgisi (server amali, D-75) | `admin_set_test_account` orqali Adminning o'z seansi bilan (sahifa `/{til}/admin/users`). **Amalga oshirilgan** | — |
| POST | `/api/admin/access-grants` | Tech Admin uchun vaqtinchalik kirish | 1 |
| POST | `/api/files/upload-url`, `/api/files/:id/url` | Imzolangan havolalar | 2 |
| POST | `/api/projects/:id/orders` | Buyurtma | 6 |
| POST | `/api/payments/callback/:provider` | Click/Payme qaytuvi (imzo, summa, takrorlanmaslik) | 6 |
| POST | `/api/projects/:id/files/:fileId/download` | Huquq tekshiruvi → qisqa muddatli havola | 6 |
| POST | `/api/certificates/:id/issue`, `/revoke`, `/reissue` | Sertifikat | 3 |
| GET | `/verify/:code` | Sertifikatni ochiq tekshirish | 3 |
| POST | `/api/research/exports` | Psevdonimlashtirilgan eksport | 5 |

### 3a. Baza funksiyalari va xato kodlari (Phase 1)

Hisob bilan bog'liq server manzillari bazadagi funksiyalarga tayanadi ([DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) §3a). Funksiyalar **amalga oshirilgan va sinalgan**; ularni chaqiradigan server manzillari va sahifalar hali yo'q.

Funksiya xatoni kod bilan qaytaradi (`packages/shared`: `DATABASE_ERRORS`); server uni quyidagicha aylantiradi (rejalashtirilgan):

| Kod | Ma'nosi | HTTP |
|---|---|---|
| `PL001` | Topilmadi yoki ruxsat yo'q | 404 |
| `PL002` | Holat bu amalga mos emas | 409 |
| `PL003` | O'z hisobi ustidan bajarib bo'lmaydigan amal | 409 |
| `PL004` | Oxirgi faol Adminni olib tashlab bo'lmaydi | 409 |
| `PL010`, `PL011`, `PL012` | Username, telefon yoki email band | 409 |
| `PL005` | Ichki nomuvofiqlik (foydalanuvchi xatosi emas) | 500 |

## 4. FastAPI manzillari (Phase 4)

| Usul | Manzil | Vazifa |
|---|---|---|
| POST | `/ai/runs` | Orkestratorga vazifa (oqim bilan javob) |
| GET | `/ai/runs/:id` | Holat, agent qadamlari, xarajat |
| POST | `/ai/runs/:id/cancel` | Bekor qilish |
| POST | `/ai/kb/ingest` | Manbani qayta ishlash (navbatga) |
| POST | `/ai/kb/search` | Faqat tasdiqlangan manbalardan qidiruv |
| POST | `/ai/assess/preliminary` | Dastlabki tahlil (Expert uchun) |
| POST | `/ai/lab/sessions` | Virtual laboratoriya seansi |
| GET | `/ai/health` | Xizmat va provayderlar holati (sozlangan yoki yo'q; provayderga so'rov yuborilmaydi). **Amalga oshirilgan (M6)**; javob shakli: [M6_REPORT.md](M6_REPORT.md) §4 |

Har bir AI javobida: manbalar ro'yxati, Auditor xulosasi (toifa), "AI tomonidan yaratilgan" belgisi.

## 5. Real vaqt (Supabase Realtime)

| Kanal | Hodisa |
|---|---|
| `conversation:{id}` | Yangi xabar, o'qildi |
| `user:{id}` | Bildirishnoma |
| `admin:queues` | Yangi ariza, moderatsiya, tiket |

Realtime kanallari ham RLS bilan himoyalangan.
