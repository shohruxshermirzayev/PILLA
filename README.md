# PILLA

Bo'lajak pedagogning rivojlanishini dalillar asosida kuzatadigan ta'lim va tadqiqot platformasi.
**From Learner to Educator.**

Spetsifikatsiya [docs/](docs/README.md) papkasida. Kod shu hujjatlarga mos yoziladi; xulq o'zgarsa, avval hujjat yangilanadi.

## Tuzilish

```
apps/
  web/                 Next.js: interfeys (uz, ru, en; yorug' va qorong'i mavzu)
  api/                 NestJS: REST API, WebSocket, fon vazifalari
packages/
  shared/              Umumiy turlar va qoidalar (telefon, username, o'zbek matni)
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
| Docker | Compose v2 bilan | Baza, Redis va MinIO uchun |

## Boshlash

```bash
corepack enable pnpm        # bir marta
pnpm install
cp .env.example .env        # qiymatlarni ko'rib chiqing
docker compose -f infra/docker/compose.dev.yml --env-file .env up -d
pnpm build                  # umumiy paket ilovalardan oldin yig'ilishi kerak
pnpm dev                    # web: http://localhost:3000, api: http://localhost:4000/api/v1/health
```

## Buyruqlar

| Buyruq | Vazifa |
|---|---|
| `pnpm dev` | Barcha ilovalarni kuzatuv rejimida ishga tushiradi |
| `pnpm build` | Hammasini yig'adi |
| `pnpm test` | Birlik testlari |
| `pnpm lint` | Kod uslubi tekshiruvi |
| `pnpm typecheck` | Turlar tekshiruvi |
| `pnpm templates` | Kontent shablonlarini qayta yaratadi |

## Qoidalar

- Maxfiy kalitlar faqat `.env` da; repozitoriyga tushmaydi.
- Tashqi telemetriya va pullik bulut xizmatlari ulanmaydi: ma'lumot o'z serverimizda qoladi.
- Interfeys matni uch tilda birga yoziladi; kodda qattiq yozilgan matn bo'lmaydi.
- Har bir ruxsat serverda tekshiriladi.
- Ish tugallangan hisoblanishi uchun [docs/16](docs/16-test-va-sifat-nazorati.md) §6 dagi mezonlar bajarilishi kerak.
