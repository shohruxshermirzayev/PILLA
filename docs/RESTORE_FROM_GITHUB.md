# PILLA'ni GitHub'dan tiklash

Kompyuter yo'qolsa, disk buzilsa yoki papka o'chib ketsa — loyihani GitHub'dagi zaxiradan qayta tiklash yo'riqnomasi.
Repozitoriy: `https://github.com/shohruxshermirzayev/PILLA` (yopiq; kirish huquqi kerak).

## 1. Qaysi branch'dan?

| Branch | Ichida |
|---|---|
| `main` | Tasdiqlangan asosiy kod |
| `preview/p-i-local` | Lokal sinov uchun birlashtirilgan versiya (asosiy papka shu branch'da ishlaydi) |
| `feat/…`, `fix/…` | Alohida vazifalar (har biri o'z branch'ida) |
| `backup/auto-sync` | Asosiy papkaning (`~/Dev/PILLA`) **oxirgi holati**, commit qilinmagan o'zgarishlar bilan (har ≈5 daqiqa) |
| `backup/auto-sync-koordinator` | Ikkinchi ishchi papkaning (`~/Dev/PILLA-KOORDINATOR`) oxirgi holati |

Zaxira commit xabarida qaysi branch va commit ustida ishlangani yozilgan:
`auto-sync(PILLA): preview/p-i-local@32cff85 — 3 fayl o'zgargan`.

## 2. Yangi kompyuterda (yoki shu Mac'da) tiklash

```bash
# 1) Kerakli dasturlar: git, Node.js 24, Docker (Colima yoki Docker Desktop), Supabase CLI, Python 3.12 (AI uchun)
xcode-select --install                      # git
brew install node@24 colima docker supabase/tap/supabase

# 2) Repozitoriy (GitHub kirishi: brauzer orqali yoki shaxsiy token — token faylga yozilmaydi, kalitlar zanjirida)
git clone https://github.com/shohruxshermirzayev/PILLA.git ~/Dev/PILLA
cd ~/Dev/PILLA

# 3a) Asosiy branch'dan davom etish
git switch preview/p-i-local                # yoki kerakli feature branch

# 3b) YOKI eng oxirgi avtomatik zaxiradan (commit qilinmagan ish ham bor)
git fetch origin backup/auto-sync
git log -1 --format='%s' origin/backup/auto-sync        # qaysi branch@commit ustida ishlangani
git switch preview/p-i-local                            # xabarda ko'rsatilgan branch
git restore --source=origin/backup/auto-sync --worktree -- .   # fayllar zaxiradagidek; commit qilinmagan holda qoladi
git status                                              # tiklangan o'zgarishlarni ko'rib chiqing

# 4) Paketlar
corepack enable pnpm
pnpm install

# 5) Lokal Supabase (migratsiyalar avtomatik qo'llanadi) va muhit o'zgaruvchilari
colima start
supabase start
supabase status -o env 2> /dev/null \
  | sed -n -e 's/^API_URL=/SUPABASE_URL=/p' -e 's/^PUBLISHABLE_KEY=/SUPABASE_PUBLISHABLE_KEY=/p' \
           -e 's/^SECRET_KEY=/SUPABASE_SECRET_KEY=/p' \
  > apps/web/.env.local
# Qolgan o'zgaruvchilar (SMTP, AI, to'lov) — .env.example ro'yxati bo'yicha; qiymatlar parol menejeridan
# (GitHub'da yo'q — ataylab). Lokal sinov uchun ular shart emas.

# 6) Ishga tushirish
pnpm --filter @pilla/web dev                # http://localhost:3000/api/health → 200
pnpm --filter @pilla/web admin:create       # bo'sh bazada birinchi Admin

# 7) Avtomatik zaxirani qayta yoqish
tools/backup/install-auto-sync.sh install "$HOME/Dev/PILLA|backup/auto-sync"
```

## 3. Lokal baza ma'lumotlarini tiklash (ixtiyoriy)

Git faqat kod va sxemani saqlaydi. Foydalanuvchilar, javoblar va yuklangan fayllar — `~/PILLA-backups/pilla-<vaqt>/`
dagi kunlik nusxada (yoki uning boshqa joydagi shifrlangan nusxasida):

```bash
tools/backup/restore-drill.sh supabase_db_pilla ~/PILLA-backups/pilla-<vaqt>   # avval vaqtinchalik bazada tekshiradi
```

To'liq tiklash va server tartibi: [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).

## 4. Oldingi versiyaga qaytish

```bash
git log --oneline -20 <branch>                      # kerakli commit'ni toping
git restore --source=<commit> -- path/to/file       # bitta faylni oldingi holatga
git switch -c restore/<sana> <commit>               # butun loyihani oldingi holatda yangi branch'da ochish
git log --oneline origin/backup/auto-sync           # avtomatik zaxiralar ro'yxati (har biri — vaqt bo'yicha holat)
git restore --source=<zaxira commit> -- .           # o'sha paytdagi fayllar
```

`git reset --hard` va `git push --force` ishlatmang: ular boshqa ishni o'chirib yuborishi mumkin. Har doim yangi
branch oching.
