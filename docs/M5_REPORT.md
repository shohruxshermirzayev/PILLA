# M5 hisoboti — Next.js server qatlami

**Sana:** 2026-11-30 · **Tarmoq:** `migration/m5-next-server` (asosi: `migration/m4-rls`) · **Ruxsat:** D-40 · **Qarorlar:** D-28, D-30

M5 — biznes amallari uchun server qatlamining poydevori: muhit tekshiruvi, Supabase server mijozlari va salomatlik manzili. Eski server (`apps/api`) o'zgarmagan va ishlashda davom etadi. Hech qaysi fayl o'chirilmagan, `main` ga hech narsa birlashtirilmagan.

## 1. Bajarilgan ishlar

| № | Ish | Fayl |
|---|---|---|
| 1 | Server muhit o'zgaruvchilarini tekshirish (Zod) | [apps/web/src/lib/env.ts](../apps/web/src/lib/env.ts) |
| 2 | Ishga tushishda tekshiruv: ishchi rejimda noto'g'ri sozlama serverni to'xtatadi | [instrumentation.ts](../apps/web/src/instrumentation.ts), [instrumentation-node.ts](../apps/web/src/instrumentation-node.ts) |
| 3 | Supabase server mijozlari: seansli (cookie) va seanssiz | [apps/web/src/lib/supabase/server.ts](../apps/web/src/lib/supabase/server.ts) |
| 4 | Salomatlik manzili `GET /api/health` | [route.ts](../apps/web/src/app/api/health/route.ts), [health.ts](../apps/web/src/lib/health.ts) |
| 5 | Bazada salomatlik funksiyasi `public.health()` | [20261130110000_health_function.sql](../supabase/migrations/20261130110000_health_function.sql) |
| 6 | Veb testlari: birlik (18) va yig'ilgan server (8) | [apps/web/tests/](../apps/web/tests) |
| 7 | Haqiqiy Supabase bilan butun zanjir tekshiruvi | [tools/ci/web-health-check.sh](../tools/ci/web-health-check.sh) |
| 8 | Paritet yakunlandi: salomatlik manzilining 4 ta eski testi bog'landi | [parity-manifest.json](../tools/ci/parity-manifest.json) |

## 2. Salomatlik manzili: eski va yangi

| | Eski (`apps/api`) | Yangi (`apps/web`) |
|---|---|---|
| Manzil | `GET /api/v1/health` | `GET /api/health` |
| Hammasi joyida | 200; `status: "ok"`, `checks.database: "up"` | Xuddi shunday; `service: "pilla-web"` |
| Baza javob bermasa | 503; `status: "degraded"`, `checks.database: "down"` | Xuddi shunday |
| Sabab | Javobga chiqmaydi | Javobga chiqmaydi (manzil, port, xato matni, kalit — testlangan) |
| Vaqt chegarasi | 2 soniya | 2 soniya |
| Baza tekshiruvi | `select 1` (to'g'ridan-to'g'ri ulanish) | REST API orqali `public.health()`: API shlyuzi, REST xizmati va baza birga tekshiriladi |
| Server dasturi sarlavhasi | Yo'q | Yo'q |
| Kesh | — | `Cache-Control: no-store`; har bir so'rovda qaytadan tekshiriladi |
| Muhit noto'g'ri bo'lsa | Ishga tushmaydi | Ishchi rejimda ishga tushmaydi (chiqish kodi 1); ishlab chiqishda ogohlantiradi |

`public.health()` hech qanday ma'lumot o'qimaydi va doim `'ok'` qaytaradi. Bu API orqali anonim chaqiriladigan yagona narsa; test `public` sxemasidagi funksiyalarga berilgan huquqlar ro'yxatini aniq solishtiradi.

## 3. Muhit o'zgaruvchilari

| Nom | Majburiy | Izoh |
|---|---|---|
| `SUPABASE_URL` | Ha | Supabase API manzili (`http` yoki `https`) |
| `SUPABASE_PUBLISHABLE_KEY` | Ha | Ochiq kalit: foydalanuvchi huquqi bilan ishlaydi, RLS amal qiladi |
| `SUPABASE_SECRET_KEY` | Yo'q | Maxfiy kalit: hozircha hech qaysi amal ishlatmaydi (D-30) |

Nomlarda `NEXT_PUBLIC_` yo'q: qiymatlar yig'ish paytida kodga yozib qo'yilmaydi, bitta yig'ilgan ilova har xil muhitda (lokal, sinov, ishchi) o'z sozlamasi bilan ishlaydi va hech biri brauzerga chiqmaydi. Xato xabarida faqat o'zgaruvchi nomlari bo'ladi. Namuna: [.env.example](../.env.example).

## 4. Paritet: yakuniy holat

Eski tizimning 42 ta testi: **40 tasi yangi testlarga bog'langan, 2 tasi asosli bekor qilingan** (bosqich tushunchasi 2-versiyada yo'q), kutayotgani yo'q. CI'dagi tekshiruvdan `--allow-pending` olib tashlandi: endi bog'lanmagan eski test paydo bo'lsa CI yiqiladi.

| Eski salomatlik testi | Yangi test (`apps/web/tests/e2e/health.e2e.test.ts`) |
|---|---|
| `GET /api/v1/health` — 200, "ok", "up" | `GET /api/health` — 200, "ok", "up" |
| prefikssiz manzil topilmaydi | `/health` va eski `/api/v1/health` topilmaydi (404) |
| server dasturi oshkor qilinmaydi | xuddi shu (API manzili va sahifada) |
| 503, "degraded", sabab oshkor qilinmaydi | xuddi shu: xato javobi, ulanish rad etilishi va tiklanish |

Eski "muhit tekshiruvi" (`DATABASE_URL` noto'g'ri bo'lsa ishga tushmaydi) o'rniga: `env` birlik testlari (9 ta) va "ishga tushmaydi" testi.

## 5. Dalillar

| Qayerda | Natija |
|---|---|
| Lokal: build, lint, typecheck (barcha paketlar) | Chiqish kodi 0; yig'ishda ogohlantirish yo'q; `/api/health` dinamik manzil sifatida |
| Lokal: veb testlari | Birlik 18/18; yig'ilgan server 8/8 |
| Lokal: baza testlari | Jarayon ichidagi baza 135/135; haqiqiy Supabase 149/149 |
| Lokal: haqiqiy Supabase bilan butun zanjir (2026-11-30) | 200 (ok, up) → API shlyuzi to'xtatilganda 503 (degraded, down), javobda ichki tafsilot yo'q → shlyuz qaytgach 200 |
| Eski tizim | O'zgarmagan: 42/42; umumiy paket 86/86; server birlik 4/4 |
| CI: run [46355540354](https://github.com/shohruxshermirzayev/PILLA/actions/runs/46355540354) (`05bc598`) | Oltita ishning barchasi muvaffaqiyatli. Veb: birlik 18/18, yig'ilgan server 8/8; baza: 135/135 va haqiqiy Supabase'da 149/149; `web-health-check` haqiqiy Supabase bilan o'tdi; paritet: "bog'langan 40, bekor qilingan 2, kutmoqda 0"; eski testlar 42/42 to'rtta muhitda |

## 6. Qabul sharti

| Shart ([ARCHITECTURE_MIGRATION_PLAN.md](ARCHITECTURE_MIGRATION_PLAN.md) M5) | Holat |
|---|---|
| NestJS salomatlik testlariga mos testlar Next.js'da o'tadi | Bajarildi (run 46355540354): 4 ta eski test bog'langan va o'tadi; qo'shimcha 4 ta test |

## 7. Bajarilmagan va ochiq qolgan ishlar

| Ish | Sabab | Qachon |
|---|---|---|
| Kirish, ro'yxatdan o'tish, seansni yangilab turish (`proxy.ts`) | Bu Phase 1 funksiyalari; M5 faqat poydevor | Phase 1 |
| Brauzer tomonidagi Supabase mijozi | Kirish funksiyasi bilan birga | Phase 1 |
| Maxfiy kalit bilan ishlaydigan server mijozi | Aniq Admin amali paydo bo'lganda, audit bilan (D-30) | Phase 1 |
| Xavfsizlik sarlavhalari (CSP, `frame-ancestors`), urinishlar chegarasi | Kirish sahifalari bilan birga | Phase 1, Phase 7 |
| Eski server ishlatadigan boshqa xizmatlar holati (Redis, fayl ombori) | 2-versiyada ular Supabase tarkibida; alohida tekshiruv kerak bo'lsa qo'shiladi | Kerak bo'lganda |
| Ishchi serverda ishga tushirish yo'riqnomasi | Server tanlanmagan (Q-01) | Sinov serveri; M7 da lokal yo'riqnoma |
| Pull request ochish | PR'ni egasi ochadi | [`migration/m4-rls` ← `migration/m5-next-server`](https://github.com/shohruxshermirzayev/PILLA/compare/migration/m4-rls...migration/m5-next-server?expand=1) |

## 8. Keyingi bosqich

M6 — FastAPI skeleti (`apps/ai`): `/ai/health`, provayder interfeysi va adapterlar qobig'i (kalitsiz), soxta provayder bilan testlar, CI'da Python ishi.
