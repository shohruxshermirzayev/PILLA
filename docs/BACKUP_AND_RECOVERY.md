# Zaxira va tiklash

Holat: **skript tayyor va sinov stekida tekshirilgan (2026-12-05); serverda avtomatik ishga tushirish — server tanlangach (Q-01).** Dissertatsiya ma'lumoti qayta to'planmaydi, shuning uchun bu qism ishga tushirishdan oldin majburiy.

## 1. Maqsadlar

| Ko'rsatkich | Maqsad |
|---|---|
| Yo'qotilishi mumkin bo'lgan ma'lumot (RPO) | ≤ 24 soat; muhim ma'lumot uchun ≤ 1 soat |
| Tiklash vaqti (RTO) | ≤ 4 soat |

## 2. Nima, qanday, qachon ("3-2-1": 3 nusxa, 2 xil joy, 1 tasi boshqa binoda)

| Nima | Qanday | Qachon | Qayerda |
|---|---|---|---|
| PostgreSQL to'liq nusxa | `pg_dump`, siqilgan, shifrlangan | Har kecha | Serverda + alohida joyda |
| PostgreSQL uzluksiz jurnal (WAL) | WAL arxivi | Uzluksiz | Alohida joyda |
| Storage fayllari | Ko'zgu nusxa | Har kecha | Alohida joyda |
| Sozlamalar (`.env`, compose) | Shifrlangan nusxa | O'zgarganda | Admin va dasturchida |

Saqlash: 7 kunlik, 4 haftalik, 12 oylik. Shifrlash kaliti serverda emas.

Alohida joy O'zbekiston hududida bo'lishi kerak (D-26).

## 2a. Skriptlar (`tools/backup/`)

| Skript | Nima qiladi |
|---|---|
| `backup.sh <db> <storage yoki -> <papka>` | `pg_dump` (custom format; `public`, `private`, `auth`, `storage`, `supabase_migrations`, `extensions`), Storage fayllari (`storage.tar`), jadvallardagi aniq qatorlar soni (`rows.tsv`), `SHA256SUMS`. Faqat o'qiydi. `PILLA_BACKUP_GPG_RECIPIENT` berilsa — gpg bilan shifrlaydi va shifrlanmagan nusxani o'chiradi. Papka `umask 077`. |
| `restore-drill.sh <db> <zaxira papkasi>` | Nazorat yig'indisini tekshiradi, nusxani o'sha klasterdagi **vaqtinchalik** bazaga tiklaydi (ruxsatlar bilan, superuser orqali), qatorlar sonini solishtiradi, vaqtinchalik bazani o'chiradi. Ishlayotgan bazaga tegmaydi; `…_iso` bo'lmagan konteynerda faqat `PILLA_DRILL_ALLOW=1` bilan. |
| `auto-sync.sh` | Dasturchi kompyuteri: ishchi papkalar (commit qilinmagan ish bilan) → GitHub `backup/auto-sync*` branch'lari, har 5 daqiqa (launchd). Joriy branch va index'ga tegmaydi, maxfiy fayl/matnni o'tkazmaydi, faqat fast-forward push. [development-workflow.md](development-workflow.md) |
| `db-backup-daily.sh` | Dasturchi kompyuteri: har kuni lokal baza + Storage → `~/PILLA-backups` (14 kun), `backup.sh` orqali. GitHub'ga emas. |
| `install-auto-sync.sh install\|uninstall\|status` | Yuqoridagi ikkalasini macOS launchd'ga o'rnatadi (`uz.pilla.auto-sync`, `uz.pilla.db-backup`). |

Birinchi sinov (2026-12-05, sinov steki `supabase_db_pilla_iso`): nusxa 3,5 MB + Storage 2 fayl; tiklash **7 s**,
**78 jadval, 28 403 qator mos**. Storage arxivi tiklanishi (fayllarni yangi Storage'ga qaytarish) hali mashq qilinmagan —
server bilan birga.

Serverda: `cron` (har kecha) → `backup.sh` → shifrlangan arxivni alohida joyga nusxalash; oylik `restore-drill.sh`.
WAL arxivi (≤ 1 soat RPO) — server/hosting sozlamasi, skriptda yo'q.

## 3. Tiklash sinovi

- **Oylik:** oxirgi zaxira alohida joyda tiklanadi; asosiy jadvallardagi qatorlar soni va bir nechta fayl solishtiriladi; natija Tech Admin panelida.
- **Choraklik:** yangi serverga to'liq ko'chirish mashqi.
- Sinov aynan yozma yo'riqnoma bo'yicha bajariladi; yo'riqnoma natijaga qarab tuzatiladi.

## 4. Hodisalar

| Hodisa | Harakat |
|---|---|
| Xizmat to'xtadi | Avtomatik qayta ishga tushish; bo'lmasa qo'lda |
| Noto'g'ri deploy | Oldingi tasvirga qaytish |
| Ma'lumot buzildi | WAL bilan buzilishdan oldingi vaqtga tiklash |
| Server yo'qoldi | Yangi serverda to'liq tiklash |
| AI provayder ishlamaydi | Zaxira provayder; ikkalasi ham ishlamasa aniq xabar |

## 5. Kuzatuv

Zaxira muvaffaqiyatsiz bo'lsa yoki 26 soatdan beri bo'lmasa, disk 80% dan oshsa — Admin va Tech Admin'ga signal.
