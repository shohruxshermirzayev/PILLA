# Qo'llanma videolari (foydalanuvchi va Administrator)

Ikkita video: foydalanuvchi (ro'yxatdan o'tish → karta orqali to'lov → chek → tasdiq → yuklab olish) va Administrator
(arizalar, foydalanuvchilar, moderatsiya, cheklarni tekshirish, audit). Videolar **repoga qo'shilmaydi**: GitHub
Release'ga ilova qilinadi.

Qoidalar: faqat sinov stekida (asosiy yoki production bazada emas, `assertSafeTestTarget`); faqat soxta ma'lumot —
karta `4111 1111 1111 1111`, «PILLA TEST», `+998900000000`, `@pilla_test_admin`, `@pilla.test` manzillari;
haqiqiy chek, bank ma'lumoti yoki parol videoga tushmaydi (parol maydoni yashirin).

## Yozish

1. Ovoz: `python tools/guides/tts.py "$GUIDE_DIR" user admin` (edge-tts, ovozlar `uz-UZ-MadinaNeural`, `uz-UZ-SardorNeural`).
   Bu mashina ovozi — e'lon qilishdan oldin odam tinglab chiqishi kerak.
2. Video (yig'ilgan ilova, sinov Supabase, Mailpit, ixtiyoriy AI xizmati):
   ```sh
   cd apps/web && pnpm build
   export GUIDE_DIR=... SUPABASE_*=... SMTP_*=... MAILPIT_URL=... AI_SERVICE_URL=... AI_INTERNAL_SECRET=...
   pnpm exec playwright test -c playwright.guides.config.ts -g "foydalanuvchi: ro"
   pnpm exec playwright test -c playwright.guides.config.ts -g "Administrator"
   ```
   Har video alohida brauzer kontekstida, 1280×720. Subtitr va kursor sahifaga chiziladi (modal oynadan ham ustun),
   gaplar vaqti `<GUIDE_DIR>/<nom>/timeline.json` ga yoziladi.
3. Yig'ish: `python tools/guides/mux.py "$GUIDE_DIR" user <chiqish>/pilla-qollanma-foydalanuvchi` (va `admin`).
   Natija: MP4 (H.264 + AAC + o'zbekcha subtitr yo'lagi) va alohida `.srt`.
