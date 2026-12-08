# PILLA — sinov (staging) va ishchi serverga joylash qo'llanmasi

Kim uchun: server administratori yoki loyiha egasi. Maqsad: bitta Linux serverda PILLA'ni Docker Compose bilan xavfsiz
ishga tushirish.

> **Ruxsat chegarasi.** Server sotib olish, ishchi (production) serverga joylash, ishchi bazaga migratsiya qo'llash,
> haqiqiy to'lovlarni yoqish va pullik AI'ni yoqish — faqat **egasining alohida ruxsati** bilan. Bu qo'llanma joylashni
> tayyorlaydi, lekin uni bajarmaydi.

## 1. Nima ishga tushadi

Fayl: [`infra/production/compose.yml`](../../infra/production/compose.yml).

| Xizmat | Vazifasi | Tashqariga ochiqmi | Xotira chegarasi |
|---|---|---|---|
| `caddy` | Yagona kirish. HTTPS (Let's Encrypt avtomatik), web'ga proksi, kirish jurnali | **Ha**, 80 va 443 | 256 MB |
| `gateway` | Ichki Supabase shlyuzi (Caddy): `/auth/v1`, `/rest/v1`, `/storage/v1` | Yo'q | 128 MB |
| `web` | Next.js (standalone). Barcha sahifa va API | Yo'q (faqat Caddy orqali) | 1.5 GB |
| `ai` | AI xizmati, faqat Gemini Free | Yo'q | 384 MB |
| `db` | PostgreSQL 17 (Supabase tasviri) | Yo'q | 2 GB |
| `auth` | Supabase Auth (parol, sessiya, TOTP) | Yo'q | 256 MB |
| `rest` | PostgREST | Yo'q | 256 MB |
| `storage` | Supabase Storage (fayllar diskda) | Yo'q | 512 MB |
| `migrate` | Bir martalik: migratsiyalar (profil `ops`) | — | — |
| `backup` | Bir martalik: shifrlangan zaxira (profil `ops`) | — | — |
| `clamav` | Ixtiyoriy antivirus (profil `antivirus`) | Yo'q | 1.5 GB |

**Ataylab yo'q:**

* NestJS (`apps/api`): ishchi serverda ishlatilmaydi, hech qaysi sahifa unga murojaat qilmaydi.
* Supabase Realtime, Studio, Analytics, Edge Functions, imgproxy va Kong.
* Redis va MinIO.

Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi: barcha so'rovlar web serveri orqali o'tadi.

Tarmoqlar:

* `edge`: faqat Caddy.
* `internal`: Internetga chiqishi yo'q.
* `egress`: tashqi xizmatga chiqishi kerak bo'lganlar uchun.
  * `web` — Gmail SMTP.
  * `ai` — Gemini API.
  * `backup` — tashqi saqlash.
  * `clamav` — antivirus imzolari.

## 2. Server talablari

* **Minimal (sinov serveri, antivirussiz):** 4 vCPU, 8 GB RAM, 80 GB SSD. Konteynerlar xotira chegaralari jami
  ≈ 5.4 GB.
* **Antivirus bilan:** yana +1.5 GB RAM.
* **Disk:** Storage (kuzatuv videolari 2 GB gacha, amaliyot fayllari 50 MB gacha) va zaxiralar hajmiga qarab oshadi ([BACKUP.md](BACKUP.md)).
* **OS:** Ubuntu 24.04 LTS yoki Debian 12. Docker Engine va Compose plagini (`docker compose`). BuildKit kerak emas:
  Dockerfile'lar oddiy builder bilan ham yig'iladi.
* **Joylashuv:** shaxsiy ma'lumotlar bazasi qayerda turishi kerakligi —
  [../legal/AI-PRIVACY-AND-PERSONAL-DATA.md](../legal/AI-PRIVACY-AND-PERSONAL-DATA.md) dagi ochiq savol. Server tanlashdan
  oldin yurist bilan aniqlang.

2000 foydalanuvchi uchun hisob-kitob (yuklama sinovi emas): [CAPACITY-2000.md](CAPACITY-2000.md).

## 3. Serverni tayyorlash (bir marta)

1. SSH faqat kalit bilan: `PasswordAuthentication no`, `PermitRootLogin no`.
2. Firewall: faqat 22, 80 va 443 ochiq.
   ```bash
   ufw default deny incoming && ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443 && ufw enable
   ```
   **Diqqat:** Docker `ports:` bilan ochilgan portlar ufw'ni chetlab o'tadi. Shuning uchun compose faylida faqat Caddy
   port ochadi. Boshqa xizmatga `ports:` qo'shmang.
3. Avtomatik xavfsizlik yangilanishlari: `unattended-upgrades`.
4. DNS: `A`/`AAAA` yozuvi `PILLA_DOMAIN` → server IP. `www.` ham shu serverga yo'naltirilsa, Caddy uni asosiy domenga
   yo'naltiradi. Pochta uchun SPF, DKIM va DMARC Gmail'dan yuborilganda Google tomonida. O'z domeningizdan yuborilsa —
   pochta xizmati ko'rsatmasi bo'yicha.

## 4. Birinchi joylash

```bash
sudo mkdir -p /opt/pilla && sudo chown "$USER" /opt/pilla
git clone <repo> /opt/pilla && cd /opt/pilla && git checkout <tasdiqlangan-teg-yoki-commit>

# Sirlar: tasodifiy yaratiladi, ekranga chiqmaydi, fayl 0600
node tools/deploy/generate-secrets.mjs /opt/pilla/.env.production
# Qolgan qatorlar: infra/production/env.production.example dan nusxa ko'chiring va to'ldiring
#   (domen, ACME email, Gmail App Password, Gemini kaliti, zaxira)
nano /opt/pilla/.env.production

alias dc='docker compose -f infra/production/compose.yml --env-file /opt/pilla/.env.production'
dc config -q                                   # sozlama to'liqmi (bo'sh majburiy qiymat bo'lsa nomi bilan xato)
dc build                                       # web, ai, backup tasvirlari
dc up -d db auth rest storage gateway          # baza va Supabase xizmatlari
dc --profile ops run --rm migrate              # qaysi migratsiyalar qo'llanmagan — faqat ro'yxat
```

**Migratsiya.** Ishchi bazada faqat egasining ruxsati bilan va yangi zaxiradan keyin bajariladi:

```bash
dc --profile ops run --rm backup               # (birinchi marta baza bo'sh — o'tkazsa bo'ladi)
dc --profile ops run --rm migrate --apply
```

**Ilova:**

```bash
dc up -d web ai caddy
dc ps                                          # hammasi (healthy)
dc logs web | grep deploy_check                # [error] bo'lmasligi kerak
curl -fsS https://<domen>/api/health           # {"status":"ok",...,"database":"up"}
```

`web` konteyneri ishga tushganda joylash sozlamasini tekshiradi ([`src/lib/deploy-check.ts`](../../apps/web/src/lib/deploy-check.ts)).
Quyidagi hollarda ishchi rejimdagi web umuman ishga tushmaydi:

* `SITE_URL` HTTPS emas;
* sinov to'lovi yoqilgan;
* `TRUSTED_PROXY_COUNT` aniq berilmagan;
* Gmail paroli App Password emas.

Jurnalda faqat qoida kodi va o'zgaruvchi nomi yoziladi, qiymat yozilmaydi.

**Universitet tarmog'i (kampus NAT).** Talabalar universitet tarmog'idan bitta tashqi manzil orqali chiqsa, kirish va
ro'yxatdan o'tishning IP chegaralari (masalan ro'yxat soatiga 60) semestr boshida yetmaydi. IT bo'limidan
universitetning Internetga chiqish manzillarini (NAT/proksi, IPv4 va IPv6) so'rang va `.env.production` ga yozing:
`RATE_LIMIT_SHARED_NETWORKS=203.0.113.0/24, 2001:db8:10::/48`. Bu manzillar uchun IP chegaralari
`RATE_LIMIT_SHARED_NETWORK_FACTOR` (standart 20) marta yuqori; parolni terib topishdan himoya (hisob bo'yicha chegara)
o'zgarmaydi. Berilmasa `deploy_check` `RATE_LIMIT_SHARED_NETWORKS_UNSET` ogohlantirishini yozadi. Chegaraga urilish
jurnalda ko'rinadi: `dc logs web | grep auth.rate_limited` — `rule=…:ip` ko'p chiqsa, manzillar ro'yxatini tekshiring.

**Birinchi Admin.** Skript web tasvirida yo'q. U repo nusxasidan, vaqtinchalik Node konteynerida, ichki tarmoqda
ishlaydi:

```bash
set -a; . /opt/pilla/.env.production; set +a
docker run --rm -it --network pilla_internal -v /opt/pilla:/repo:ro -w /repo/apps/web \
  -e SUPABASE_URL=http://gateway:8000 -e SUPABASE_SECRET_KEY="$SERVICE_ROLE_KEY" \
  node:24.22.1-bookworm-slim node --no-warnings scripts/create-first-admin.mts
```

Skript ma'lumotlarni so'raydi. Parol ekranda ko'rinmaydi. Repo nusxasida `pnpm install` va
`pnpm --filter @pilla/shared build` bajarilgan bo'lishi kerak.

**Majburiy TOTP.** Admin TOTP'ni yoqqach, xodimlar uchun bayroqni yoqing ([ADMIN-MFA.md](ADMIN-MFA.md)):

```bash
dc exec db psql -U postgres -c "select public.set_staff_mfa_required(true);"
```

Bayroq o'chiq bo'lsa, web jurnalida `deploy_check [warning] STAFF_MFA_NOT_REQUIRED` turadi.

**Zaxira taymeri:** [BACKUP.md](BACKUP.md) «O'rnatish» bo'limi.

**Kuzatuv:** [MONITORING.md](MONITORING.md).

## 5. Yangilash va qaytarish

```bash
cd /opt/pilla && git fetch && git checkout <yangi-teg>
export PILLA_VERSION=$(git rev-parse --short HEAD)
dc build web ai
dc --profile ops run --rm migrate              # yangi migratsiya bormi
# bor bo'lsa: zaxira → egasining ruxsati → migrate --apply
dc up -d web ai
```

* **Qaytarish (rollback).** Oldingi tasvir yorlig'i bilan qayting:
  ```bash
  PILLA_VERSION=<oldingi> dc up -d web ai
  ```
* **Migratsiyalar.** Ular faqat oldinga yuradi. `supabase/rollback/` fayllari avtomatik ishlatilmaydi: ular faqat qo'lda,
  zaxiradan keyin ishlatiladi. Agar yangi kod eski sxema bilan ishlamasa, kodni qaytarish yetmaydi: bazani zaxiradan
  tiklash kerak bo'ladi ([BACKUP.md](BACKUP.md)).

## 6. Bitta nusxa va masshtab

* `web` bitta nusxada ishlaydi. Modullarning so'rov chegaralari jarayon xotirasida (`RATE_LIMIT_STORE=memory`).
* Nusxalar ko'paytirilsa (`WEB_REPLICAS>1`), `RATE_LIMIT_STORE=database` qiling. Shunda hisob bazada bo'ladi va barcha
  nusxalar uni ko'radi. Busiz web ishga tushmaydi.
* Kirish urinishlari chegarasi har doim bazada.
* `ai` xizmatining kunlik hisobi SQLite faylida (`ai-data` volume). U bitta nusxa uchun mo'ljallangan.

## 7. Lokal sinov natijasi (2026-12-07, Docker/colima, arm64)

Bu sinov serverda emas, kompyuterda bajarildi. Yuklama sinovi ham bajarilmadi.

Tekshirilgan:

* `docker compose config`: sozlama to'g'ri.
* `caddy validate`: ikkala Caddyfile to'g'ri.
* Tasvirlar yig'ildi: `pilla-web` (standalone) va `pilla-ai`.
* Toza bazaga 56 ta migratsiya `migrate --apply` bilan xatosiz qo'llandi. Qayta ishga tushirilganda: `qo'llanmagan: 0`.
* Hamma xizmat `healthy` holatda.
* `https://…/api/health` → `database: up`.
* Supabase yo'llari (`/rest/v1`, `/auth/v1`) tashqaridan ochilmaydi: so'rov web'ga tushadi.
* Javoblarda `Server` sarlavhasi yo'q; HSTS, CSP, `X-Frame-Options` bor.
* Birinchi Admin skript bilan yaratildi.
* Brauzerda HTTPS orqali kirish ishladi: seans cookie'si `Secure; HttpOnly; SameSite=Lax`. Admin sahifasi ochildi.
* Chala Gmail sozlamasi bilan web ishga tushmadi va jurnalda faqat o'zgaruvchi nomlari chiqdi.

Tekshirilmagan:

* haqiqiy domen va Let's Encrypt (lokalda Caddy ichki CA bilan);
* x86_64 serverda yig'ish;
* Gmail orqali haqiqiy xat;
* Gemini bilan haqiqiy so'rov;
* tashqi zaxira joyi;
* yuklama.
