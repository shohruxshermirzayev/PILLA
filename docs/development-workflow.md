# Ishlab chiqish tartibi va GitHub zaxirasi

Holat: **doimiy qoida (2026-12-06, buyurtmachi ko'rsatmasi)** — PILLA to'liq yakunlanib, buyurtmachiga topshirilguncha
barcha ishlarga amal qiladi. Bu tartib production deploy, `main`/`develop`'ga merge yoki production bazasini
o'zgartirishga **ruxsat bermaydi**: ular har safar alohida, aniq ruxsat bilan.

## 1. Har bir vazifa yakunida (Claude va har bir dasturchi)

1. O'zgarishlar tekshiriladi: turlar (`tsc`), lint, tegishli testlar; vizual o'zgarish bo'lsa — brauzerda.
2. Vazifa o'z **feature branch**'ida (`feat/…`, `fix/…`, `docs/…`) commit qilinadi.
3. Feature branch GitHub'ga **push** qilinadi (`git push -u origin <branch>`). Push muvaffaqiyatli bo'lmaguncha ish
   «zaxiralangan» hisoblanmaydi; xato bo'lsa — sababi aytiladi va tuzatishga harakat qilinadi.
4. Qisqa hisobot: kod saqlandimi, commit (hash), push natijasi, branch nomi, ataylab zaxiraga kiritilmagan fayllar.

Taqiqlar: `git push --force` (hech qachon); `main`, `develop`, `preview/*`, production'ga avtomatik merge yoki push;
maxfiy fayl yoki kalitni commit qilish; boshqa branch'dagi ishni ustidan yozish.

## 2. Avtomatik zaxira (macOS, launchd) — qo'lda o'zgartirilgan fayllar ham

Commit qilinmagan ish ham yo'qolmasligi uchun kompyuterda ikki fon vazifasi ishlaydi
(`tools/backup/install-auto-sync.sh install` bilan o'rnatiladi):

| Vazifa | Qachon | Nima qiladi | Qayerga |
|---|---|---|---|
| `uz.pilla.auto-sync` | har 5 daqiqada va kompyuter yoqilganda | Ishchi papka holati (commit qilinmagan va yangi fayllar bilan) → zaxira commit | GitHub: `backup/auto-sync` (asosiy papka `~/Dev/PILLA`), `backup/auto-sync-koordinator` (`~/Dev/PILLA-KOORDINATOR`) |
| `uz.pilla.db-backup` | har kuni 03:30 (uxlagan bo'lsa — uyg'onganda) | Lokal Supabase bazasi va Storage fayllari (`tools/backup/backup.sh`) | `~/PILLA-backups` (14 kun) — **GitHub'ga emas** |

### `auto-sync.sh` qanday ishlaydi

- **Joriy branch, staging va fayllarga tegmaydi.** Snapshot vaqtinchalik index'da yig'iladi (`git add -A` →
  `.gitignore` hurmat qilinadi) va `git commit-tree` bilan zaxira branch'iga yoziladi. Feature branch'lar tarixi va
  mustaqilligi o'zgarmaydi.
- Zaxira commit'ining ota-onalari: oldingi zaxira va papkaning `HEAD`'i — push qilinmagan lokal commit'lar ham GitHub'ga
  tushadi. Xabar: `auto-sync(<papka>): <branch>@<hash> — N fayl o'zgargan`.
- **Guruhlab saqlash:** oxirgi fayl o'zgarishidan keyin 2 daqiqa sokinlik bo'lmaguncha snapshot olinmaydi (har
  saqlashda alohida commit yo'q). O'zgarish bo'lmasa — commit ham yo'q.
- **Faqat fast-forward push**, hech qachon `--force`. Uzoqdagi zaxira branch'i oldinga ketgan bo'lsa (boshqa
  kompyuter) — ikkalasini birlashtiruvchi commit yasaladi.
- **Push muvaffaqiyatsiz bo'lsa** (internet yo'q, GitHub javob bermadi): holat `failed` deb yoziladi, macOS
  bildirishnomasi chiqadi (birinchi xatoda va keyin har ≈30 daqiqada), keyingi ishga tushishda qayta uriniladi;
  tiklanganda «Zaxira yana ishlayapti» xabari.
- Rebase/merge davomida snapshot olinmaydi. Bir vaqtda faqat bitta nusxa ishlaydi.
- Kirish: macOS kalitlar zanjiridagi (osxkeychain) mavjud GitHub kirishi; token kodga yoki skriptga yozilmaydi.

Qo'lda: `~/Library/Application\ Support/PILLA/auto-sync.sh --now` (sokinlik kutilmaydi), `--status` — oxirgi natija.
Jurnal: `~/Library/Logs/pilla-auto-sync.log`. Holat: `tools/backup/install-auto-sync.sh status`.

### Zaxiraga nima kiradi va nima kirmaydi

Kiradi: Git'da kuzatiladigan va `.gitignore`'ga tushmagan barcha fayllar — manba kod, migratsiyalar, testlar,
sozlamalar, hujjatlar, kontent shablonlari, `.env.example`.

Ataylab kirmaydi (ikki qavat himoya):

1. `.gitignore`: `.env`, `.env.*` (`.env.example` dan tashqari), `node_modules/`, `.next/`, `dist/`, `build/`,
   `coverage/`, `test-results/`, `*.log`, `.data/`, `backups/`, `content-inbox/` (mijozning shaxsiy kontenti),
   `pilla-20*` zaxira nusxalari, `supabase/signing_keys.json`, `*.pem`.
2. `auto-sync.sh` ning qo'shimcha ro'yxati (`.gitignore` tasodifan o'zgartirilsa ham): `.env*`, `*.pem`, `*.key`,
   `*.p12`, `id_rsa*`, `secrets/`, `*-secret.txt`, `iso-test-env.sh`, `main-accounts.txt`, `*.dump`, `*.sql.gz`,
   `*.sqlite`, `*.tar.gpg`, `backups/`, `content-inbox/`, 20 MB dan katta fayllar.
3. O'zgargan fayllar ichida maxfiy kalit ko'rinishi (Supabase secret, Anthropic/OpenAI, GitHub token, AWS, Slack,
   shaxsiy kalit) topilsa — **snapshot to'xtatiladi**, hech narsa yuborilmaydi, bildirishnoma chiqadi.

Baza nusxalari, foydalanuvchi yuklagan fayllar va parollar GitHub'ga yuborilmaydi: ular `~/PILLA-backups`da
(faqat egasiga ochiq). Kompyuter yo'qolishidan himoya uchun bu papkaning **shifrlangan** nusxasini boshqa joyda
saqlash kerak (tashqi disk yoki buyurtmachi tanlagan xizmat) — bu buyurtmachi qarori, avtomatik yoqilmagan.

Tarix tekshiruvi (2026-12-06): 402 commit, barcha branch'lar — `.env` fayli hech qachon commit qilinmagan;
maxfiy kalit ko'rinishlari faqat testlardagi `sb_secret_namuna…` (namuna qiymat, haqiqiy kalit emas).

## 3. Tiklash

Batafsil: [RESTORE_FROM_GITHUB.md](RESTORE_FROM_GITHUB.md).
