# Serverda zaxira: avtomatik, shifrlangan, serverdan tashqarida, signal bilan

Umumiy maqsadlar (RPO, RTO, 3-2-1) — `docs/BACKUP_AND_RECOVERY.md`. Bu hujjat staging yoki production serverdagi amaliy
tartib.

## Tarkibi

| Fayl | Vazifasi |
|---|---|
| `infra/backup/Dockerfile` | Zaxira konteyneri: `pg_dump` 17, `age`, `rclone`, `curl`. Tasvirda kalit yo'q |
| `tools/backup/server-backup.sh` | Bir marta ishga tushirish: dump, qatorlar soni, Storage, SHA256, shifrlash, tashqariga yuklash, saqlash siyosati, signal |
| `tools/backup/retention.sh` (+ `retention.test.sh`, CI'da) | Tashqi joyda 7 kunlik, 4 haftalik, 12 oylik nusxalarni saqlaydi |
| `tools/backup/restore-archive.sh` | Deshifrlash, ochish va SHA256 ni tekshirish |
| `tools/backup/restore-drill.sh` | Vaqtinchalik bazaga tiklab, qatorlar sonini solishtirish |
| `infra/backup/pilla-backup.{service,timer}` | systemd: har kecha soat 03:15 da (Toshkent vaqti) |

## Xavfsizlik qoidalari

* **Shifrlash majburiy.** `PILLA_BACKUP_AGE_RECIPIENTS` (age ochiq kaliti) berilmasa, skript ishlamaydi. Serverda faqat
  **ochiq** kalit turadi. Yopiq kalit (`age-keygen` chiqargan fayl) egasida va ikkinchi ishonchli joyda (seyf yoki
  parollar menejeri) saqlanadi. Server buzilsa ham, zaxiralarni o'qib bo'lmaydi.
* **Serverdan tashqarida.** `PILLA_BACKUP_REMOTE` (rclone manzili) berilmasa, skript ishlamaydi. Yuklangan nusxaning
  hajmi lokal nusxa bilan solishtiriladi.
* Fayllar `umask 077` bilan yoziladi. Jurnalga faqat qadam nomi, hajm va sonlar chiqadi; parol, kalit va ma'lumot
  chiqmaydi.
* Tashqi joyga beriladigan kalit (`RCLONE_CONFIG_*`) faqat **yozish va ro'yxatni ko'rish** huquqiga ega bo'lgani
  ma'qul. Saqlash siyosati o'chirishni talab qiladi, shuning uchun o'chirish huquqi ham kerak. Provayder versiyalash yoki
  object lock taklif qilsa, uni yoqing: server buzilganda eski nusxalarni o'chirib bo'lmaydi.

## Saqlash joyi va hajmi (reja)

* **Joy.** Egasining avvalgi qarori (D-26): alohida joy O'zbekiston hududida. Huquqiy asos va hal qilinmagan savollar —
  `docs/legal/AI-PRIVACY-AND-PERSONAL-DATA.md`. Variantlar: O'zbekistondagi S3-mos obyekt saqlash yoki ikkinchi VPS
  (SFTP). rclone ikkalasini ham qo'llab-quvvatlaydi. Provayderni egasi tanlaydi.
* **Hajm.** Sinov stekida bitta shifrlangan arxiv taxminan 0,5 MB (bo'sh baza). Real hajm Storage'dagi fayllarga
  (videolar, portfolio) bog'liq va hozir o'lchanmagan. Saqlanadigan nusxalar soni: ≤ 7 + 4 + 12 = 23 ta. Taxminiy hajm:
  `23 × (DB dump + Storage)`. Storage 20 GB bo'lsa, taxminan 460 GB. Bu holda Storage uchun to'liq nusxa o'rniga
  rclone `sync` va versiyalash arzonroq. Real o'lchov birinchi oydan keyin qilinadi.
* **RPO.** Kunlik dump bilan RPO 24 soat. 1 soatlik RPO uchun WAL arxivi kerak: bu server yoki hosting sozlamasi,
  hozir yo'q.

## O'rnatish (egasi yoki administrator, server tayyor bo'lgach)

1. Lokal kompyuterda: `age-keygen -o pilla-backup-identity.txt`. Chiqqan `age1…` ochiq kalitni serverga
   `PILLA_BACKUP_AGE_RECIPIENTS` sifatida yozing. Identity faylini serverga **qo'ymang**.
2. Tashqi saqlash joyini yarating va rclone sozlamasini server maxfiy sozlamalariga kiriting. Masalan, S3 uchun
   `RCLONE_CONFIG_OFFSITE_TYPE=s3`, `..._PROVIDER`, `..._ENDPOINT`, `..._ACCESS_KEY_ID`, `..._SECRET_ACCESS_KEY` va
   `PILLA_BACKUP_REMOTE=offsite:pilla-backups`.
3. healthchecks.io (bepul tarif) yoki shunga o'xshash xizmatda «check» yarating: davri 1 kun, kutish 2 soat.
   Uning URL'ini `PILLA_BACKUP_HEALTHCHECK_URL` ga yozing. Xizmat signal kelmasa yoki `/fail` kelsa email yoki
   Telegram orqali xabar beradi.
4. `infra/backup/pilla-backup.{service,timer}` ni o'rnating (fayl boshidagi buyruqlar). Birinchi ishga tushirishni qo'lda
   bajaring va jurnalni tekshiring.

## Tiklash sinovi (oylik, majburiy)

Bu — vaqtinchalik bazaga tekshiruv (ishlayotgan bazaga tegmaydi). Server yo'qolganda yoki baza buzilganda **to'liq
tiklash** tartibi: [DISASTER-RECOVERY.md](DISASTER-RECOVERY.md).

```bash
# 1. Oxirgi nusxani tashqi joydan yuklab olish (serverda yoki alohida kompyuterda)
rclone copy offsite:pilla-backups/pilla-YYYYMMDDTHHMMSSZ.tar.age ./drill/
# 2. Deshifrlash (identity faylini egasi beradi, ish tugagach o'chiriladi)
tools/backup/restore-archive.sh ./drill/pilla-….tar.age ./pilla-backup-identity.txt ./drill/out
# 3. Vaqtinchalik bazaga tiklash va solishtirish (ishlayotgan bazaga tegmaydi)
PILLA_DRILL_ALLOW=1 tools/backup/restore-drill.sh <db konteyner> ./drill/out/pilla-…
```

### Sinov stekida tekshirilgan (2026-12-07, `supabase_db_pilla_iso`, Docker/colima)

Zanjir quyidagicha bajarildi:

1. Zaxira konteyneri `supabase_network_pilla_iso` tarmog'ida ishga tushirildi.
2. pg_dump olindi va Storage volume'i faqat o'qish uchun ulandi.
3. age bilan shifrlandi; arxiv `age-encryption.org/v1` sarlavhasi bilan boshlanadi.
4. Arxiv rclone `:local:` "tashqi" papkaga yuklandi va hajmi tekshirildi.
5. Signal qabul qiluvchiga `/start` va OK signallari keldi.
6. `restore-archive.sh` bilan deshifrlandi; SHA256 uchala faylda (db.dump, rows.tsv, storage.tar) OK.
7. `restore-drill.sh` bilan tiklandi: **90 jadval, 125 qator mos, tiklash 1 s**.

Xato holatlari ham tekshirildi:

* Noto'g'ri DB paroli → `pg_dump` qadamida xato, `/fail` signali yuborildi, vaqtinchalik fayllar o'chirildi.
* Tashqi joy berilmagan → skript ishlamadi.

Tekshirilmaganlar:

* Haqiqiy tashqi provayder (S3/SFTP).
* Haqiqiy server va katta hajm.
* Storage arxivini yangi Storage'ga qaytarish.
