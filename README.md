# PILLA

Bo'lajak pedagogning rivojlanishini dalillar asosida kuzatadigan ta'lim va tadqiqot platformasi.
**From Learner to Educator.**

Spetsifikatsiya [docs/](docs/README.md) papkasida. Kod shu hujjatlarga mos yoziladi; xulq o'zgarsa, avval hujjat yangilanadi.

## Tuzilish

```
apps/
  web/                 Next.js: interfeys (uz, ru, en; yorug' va qorong'i mavzu)
  api/                 NestJS: REST API, WebSocket, fon vazifalari; baza sxemasi va migratsiyalar
packages/
  shared/              Umumiy turlar va qoidalar (telefon, username, o'zbek matni, rollar va ruxsatlar)
tools/
  content-templates/   Kontent shablonlarini yaratadigan skript
content-templates/     Mijoz to'ldiradigan Excel va Word shablonlari
infra/
  docker/              Mahalliy xizmatlar: PostgreSQL, Redis, MinIO
docs/                  Spetsifikatsiya
```

## Talablar

| Vosita | Versiya | Izoh |
|---|---|---|
| Node.js | 22 yoki yangiroq | `.node-version` da 24 |
| pnpm | `package.json` dagi `packageManager` | `corepack enable pnpm` (bir marta; `sudo` kerak bo'lishi mumkin) |
| Docker | Compose v2 bilan | Ixtiyoriy: haqiqiy PostgreSQL, Redis va MinIO uchun. Docker'siz ham ishlash mumkin |

## Boshlash

```bash
corepack enable pnpm        # bir marta
pnpm install
cp .env.example .env        # qiymatlarni ko'rib chiqing
pnpm build                  # umumiy paket ilovalardan oldin yig'ilishi kerak
```

Keyin bazani ishga tushiring. Ikki yo'l bor.

**Docker'siz** (hech narsa o'rnatish shart emas). `.env` da `DATABASE_URL` ni izohdagi ikkinchi qatorga almashtiring, so'ng:

```bash
pnpm db:dev                 # alohida terminalda; ishlab turadi
pnpm db:migrate             # jadvallarni yaratadi
pnpm dev                    # web: http://localhost:3000, api: http://localhost:4000/api/v1/health
```

**Docker bilan** (haqiqiy PostgreSQL 18, Redis, MinIO):

```bash
docker compose -f infra/docker/compose.dev.yml --env-file .env up -d
pnpm db:migrate
pnpm dev
```

Docker'siz baza faqat ishlab chiqish uchun: bitta ulanish orqali ishlaydi. Testlar esa hech qanday baza serverini talab qilmaydi.

## Buyruqlar

| Buyruq | Vazifa |
|---|---|
| `pnpm dev` | Barcha ilovalarni kuzatuv rejimida ishga tushiradi |
| `pnpm build` | Hammasini yig'adi |
| `pnpm test` | Birlik testlari |
| `pnpm test:e2e` | Baza va API testlari (jarayon ichidagi PostgreSQL ustida) |
| `pnpm db:dev` | Docker'siz mahalliy bazani ishga tushiradi |
| `pnpm db:generate` | Sxema o'zgarishidan yangi migratsiya yaratadi |
| `pnpm db:migrate` | Migratsiyalarni bazaga qo'llaydi |
| `pnpm lint` | Kod uslubi tekshiruvi |
| `pnpm typecheck` | Turlar tekshiruvi |
| `pnpm templates` | Kontent shablonlarini qayta yaratadi |

## Avtomatik tekshiruv (CI)

`.github/workflows/ci.yml` har bir tarmoqqa har bir yuklashda ikki ishni bajaradi:

1. Yig'ish, lint, turlar tekshiruvi, birlik testlari, baza va API testlari (jarayon ichidagi PostgreSQL), sxema va migratsiyalar mosligi.
2. Xuddi shu baza testlari haqiqiy PostgreSQL 18 serveri ustida, migratsiyalar va serverning ishga tushishi.

Baza testlarini lokal ravishda haqiqiy PostgreSQL ustida yuritish uchun: `TEST_DATABASE_URL=postgresql://... pnpm test:e2e`. Har bir test fayli serverda vaqtinchalik baza yaratadi va oxirida o'chiradi.

## Qoidalar

- Maxfiy kalitlar faqat `.env` da; repozitoriyga tushmaydi.
- Tashqi telemetriya va pullik bulut xizmatlari ulanmaydi: ma'lumot o'z serverimizda qoladi.
- Interfeys matni uch tilda birga yoziladi; kodda qattiq yozilgan matn bo'lmaydi.
- Har bir ruxsat serverda tekshiriladi.
- Ish tugallangan hisoblanishi uchun [docs/16](docs/16-test-va-sifat-nazorati.md) §6 dagi mezonlar bajarilishi kerak.
