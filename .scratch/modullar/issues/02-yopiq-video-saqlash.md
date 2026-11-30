# Yopiq videolarni saqlash va ko'rsatish: o'z serverimizdagi Supabase imkoniyatlari

Type: research
Status: open

## Question

O'z serverimizda ishlaydigan (self-hosted) Supabase Storage dars videolarini yopiq saqlash va brauzerda ko'rsatish uchun nima beradi: fayl hajmi chegarasi, katta faylni bo'lib yuklash (resumable / TUS), imzolangan qisqa muddatli havolalar, Range so'rovlari orqali ko'rish (oldinga-orqaga o'tkazish), RLS bilan kirish nazorati, saqlash joyi (lokal disk yoki S3)? HLS uchun videoni qayta kodlash (masalan ffmpeg) alohida kerakmi — Supabase buni qiladimi? Qaysi qismlar Phase 6 dagi to'liq video yechimisiz (Q-05) ham ishlaydi? Birlamchi manbalar: Supabase hujjatlari va manba kodi, repo'dagi `supabase/` sozlamalari.

## Context

- [DECISIONS.md](../../../docs/DECISIONS.md) — Q-05 (video saqlash va oqim, Phase 6)
- [BLOCKERS.md](../../../BLOCKERS.md) — B-08
- [MODULE_SPECIFICATIONS.md](../../../docs/MODULE_SPECIFICATIONS.md) — "Pedagogik kuzatuv", himoya talablari
- [DATABASE_SCHEMA.md](../../../docs/DATABASE_SCHEMA.md) — `media_assets`, `video_assets`
