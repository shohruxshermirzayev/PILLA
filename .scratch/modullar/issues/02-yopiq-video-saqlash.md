# Yopiq videolarni saqlash va ko'rsatish: o'z serverimizdagi Supabase imkoniyatlari

Type: research
Status: resolved

## Question

O'z serverimizda ishlaydigan (self-hosted) Supabase Storage dars videolarini yopiq saqlash va brauzerda ko'rsatish uchun nima beradi: fayl hajmi chegarasi, katta faylni bo'lib yuklash (resumable / TUS), imzolangan qisqa muddatli havolalar, Range so'rovlari orqali ko'rish (oldinga-orqaga o'tkazish), RLS bilan kirish nazorati, saqlash joyi (lokal disk yoki S3)? HLS uchun videoni qayta kodlash (masalan ffmpeg) alohida kerakmi — Supabase buni qiladimi? Qaysi qismlar Phase 6 dagi to'liq video yechimisiz (Q-05) ham ishlaydi? Birlamchi manbalar: Supabase hujjatlari va manba kodi, repo'dagi `supabase/` sozlamalari.

## Context

- [DECISIONS.md](../../../docs/DECISIONS.md) — Q-05 (video saqlash va oqim, Phase 6)
- [BLOCKERS.md](../../../BLOCKERS.md) — B-08
- [MODULE_SPECIFICATIONS.md](../../../docs/MODULE_SPECIFICATIONS.md) — "Pedagogik kuzatuv", himoya talablari
- [DATABASE_SCHEMA.md](../../../docs/DATABASE_SCHEMA.md) — `media_assets`, `video_assets`

## Answer

To'liq topilmalar va manbalar (51 ta havola): [research/yopiq-video-saqlash tarmog'idagi fayl](https://github.com/shohruxshermirzayev/PILLA/blob/317ff89d0c5f18a96428c16ff5f3e942bdd913a5/.scratch/modullar/research/02-yopiq-video-saqlash.md) (commit `317ff89`; tarmoq birlashtirilmaydi). Hech narsa ishga tushirib sinalmagan — xulosalar hujjat va manba kodiga asoslangan.

- **Hozir ishlaydi (Phase 6 siz):** yopiq bucket + `storage.objects` RLS (siyosatlarni platforma jadvallariga, masalan rozilikka bog'lash mumkin); signed URL bilan oddiy MP4 ko'rsatish, `Range` so'rovlari lokal disk va S3 da `206` qaytaradi (oldinga-orqaga o'tkazish mumkin); TUS bilan katta faylni bo'lib yuklash; bucket bo'yicha hajm va MIME cheklovi.
- **Yo'q:** videoni qayta kodlash, HLS va adaptiv sifat (Storage kodida ffmpeg/HLS yo'q — alohida worker kerak, har bir segmentga alohida signed URL kerak bo'ladi), CDN, fayl mazmuni bo'yicha turini aniqlash va virus tekshiruvi.
- **Xavfsizlik nuqtasi:** signed URL egasini tekshirmaydi — muddati ichida havolani olgan har kim faylni ko'radi va yuklab oladi; bitta havolani bekor qilib bo'lmaydi. Muddat har bir so'rovda tekshiriladi, ko'rish davomida eskirsa keyingi so'rovlar rad etiladi.
- **Hajm chegarasi:** rasmiy self-hosted sozlamada umumiy chegara 50 MiB (`FILE_SIZE_LIMIT`, oshirsa bo'ladi); lokal Supabase CLI 3.4.0 da ~48.8 GiB ustun turadi, shuning uchun repo'dagi `50MiB` lokalda amal qilmasligi mumkin. Repo'da hali bucket ham, storage siyosati ham yo'q.
- **Unumdorlik:** lokal disk rejimida har bir so'rov butun fayldan MD5 hisoblaydi; `STORAGE_FILE_ETAG_ALGORITHM=mtime` buni o'chiradi (ta'siri o'lchanmagan).
- **Ochiq qolgan faktlar:** lokal chegara amalda; TUS bo'lak hajmi talabi self-hosted'da; player havola eskirganda qanday ishlaydi; telefon video formatlari brauzerda ijro etilishi — bular "Pedagogik kuzatuv moduli videolari" ticket'ida yoki qurishda sinab aniqlanadi.
