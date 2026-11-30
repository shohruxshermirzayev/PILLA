# Deploy qo'llanmasi

Holat: **rejalashtirilgan, bajarilmagan.** Server hali tanlanmagan (Q-01). Bu hujjat Phase 1 oxirida sinov serverida haqiqatan bajarilgach aniq buyruqlar bilan yangilanadi.

## 1. Server talablari (taxminiy, yuklama sinovidan keyin aniqlanadi)

| Resurs | Boshlang'ich | Izoh |
|---|---|---|
| Protsessor | 8 vCPU | Supabase (~10 konteyner) + Next.js + FastAPI + fon vazifalari |
| Xotira | 16–32 GB | |
| Disk | 300+ GB SSD | Videolar ko'paysa alohida disk yoki ombor |
| OS | Ubuntu LTS | Docker va Compose |
| Tarmoq | Doimiy IP, 80/443 ochiq | Domen (Q-09) |
| Joylashuv | O'zbekiston (D-26) | |

## 2. Tarkib

| Xizmat | Manba |
|---|---|
| Supabase: PostgreSQL, Auth, PostgREST, Realtime, Storage, Kong, Studio (faqat ichki tarmoqdan) | Rasmiy self-hosting compose |
| `web` | Next.js Docker tasviri |
| `ai` | FastAPI Docker tasviri (Phase 4) |
| `worker` | Fon vazifalari |
| `caddy` | HTTPS |
| `backup` | [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md) |

## 3. Maxfiy sozlamalar

Serverdagi `.env` (repozitoriyda faqat `.env.example`):

| O'zgaruvchi | Izoh |
|---|---|
| `POSTGRES_PASSWORD`, `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY` | Supabase; har biri tasodifiy va uzun |
| `SMTP_*` | Email (Q-03) |
| `AI_*` | Provayder kalitlari (Phase 4) |
| `CLICK_*`, `PAYME_*` | Merchant (Phase 6) |

Nusxasi shifrlangan holda Admin va dasturchida saqlanadi.

## 4. Deploy oqimi

```
o'zgarish → CI (testlar) → Docker tasvirlari → sinov serveri → mijoz tekshiruvi → zaxira → ishchi server → salomatlik tekshiruvi
```

- Migratsiyalar oldinga mos yoziladi; muammo bo'lsa oldingi tasvirga qaytiladi.
- Faol imtihon yoki baholash oynasi paytida deploy qilinmaydi.
- Har bir deploy oldidan baza zaxirasi.

## 5. Xavfsizlik sozlamalari

SSH faqat kalit bilan; `root` bilan kirish yo'q; tashqaridan faqat 80, 443 va SSH; Studio va baza porti tashqariga yopiq; avtomatik xavfsizlik yangilanishlari; muvaffaqiyatsiz SSH urinishlari bloklanadi.

## 6. Lokal ishlab chiqish

[README](../README.md): Docker + `supabase start` + `pnpm --filter @pilla/web dev`; AI xizmati alohida (`apps/ai`). Tekshirilgan (2026-11-30, [M7_PARITY_REPORT.md](M7_PARITY_REPORT.md) §6). Eski yo'l (`apps/api`, `pnpm db:dev`) eskirgan, lekin ishlaydi.
