<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# apps/web — PILLA veb-ilovasi

Spetsifikatsiya: `docs/` (asosiylari: `UX_UI_DESIGN_SYSTEM.md`, `LOCALIZATION_AND_ACCESSIBILITY.md`, `ROLE_PERMISSION_MATRIX.md`). Xulq o'zgarsa, avval hujjat yangilanadi.

## Loyiha qoidalari

- Interfeys matni kodda qattiq yozilmaydi: har bir matn barcha til fayllariga (`messages/*.json`) **birga** qo'shiladi. Tillar: uz (lotin, asosiy), uz-Cyrl, ru, en.
  `pnpm i18n:check` yo'q kalitni, bo'sh qiymatni va mos kelmagan o'zgaruvchini topadi; yig'ish shu tekshiruvdan boshlanadi.
- O'zbekcha matnda `oʻ`/`gʻ` (U+02BB) va tutuq belgisi (U+02BC) ishlatiladi. Oddiy apostrof bilan yozib, `pnpm i18n:fix` ni ishga tushiring.
- Ilova ichidagi havolalar uchun `@/i18n/navigation` dagi `Link`, `useRouter`, `usePathname` ishlatiladi (`next/link` emas): til prefiksini o'zi qo'shadi.
- Ranglar faqat tokenlar orqali (`bg-bg`, `text-ink`, `text-muted`, `border-line`, `bg-primary`, `text-thread`): `src/app/globals.css`.
  Har bir yangi sahifa yorug' va qorong'i mavzuda tekshiriladi.
- Telefonda bosiladigan elementlar kamida 44×44 px; sahifa 360 px kenglikda gorizontal aylanmasligi kerak.
- "use client" faylidan komponent bo'lmagan qiymatni (obyekt, konstanta) server komponentiga import qilmang: u yerda bo'sh keladi.
  Umumiy konstantalar alohida, "use client" siz faylda turadi (`src/i18n/locale-names.ts` ga qarang).
- Ochiq sayt sahifalari `src/app/[locale]/(site)/` ichida. Foydalanuvchi ilovasi va Admin paneli o'z guruhiga ega bo'ladi.
- Tashqi skript, shrift yoki analitika xizmati ulanmaydi: hamma narsa o'z serverimizdan beriladi.

## Server qatlami (docs/M5_REPORT.md)

- Biznes amallari shu ilovaning server tomonida yoziladi (route handler, server action): alohida API serveri yo'q (D-28).
- Muhit o'zgaruvchilari `src/lib/env.ts` da Zod bilan tekshiriladi va faqat `serverEnv()` orqali o'qiladi; `process.env` ga to'g'ridan-to'g'ri murojaat qilinmaydi.
  Server qiymatlari `NEXT_PUBLIC_` siz nomlanadi: ular yig'ishda kodga yozib qo'yilmaydi va brauzerga chiqmaydi. Namuna: repozitoriy ildizidagi `.env.example`; lokal qiymatlar `apps/web/.env.local` da.
- Supabase mijozlari `src/lib/supabase/server.ts` da: foydalanuvchi seansi bilan — `getSupabaseServerClient()`, seanssiz ochiq so'rovlar uchun — `createSupabaseAnonClient()`.
  Har bir so'rovga yangi mijoz. Maxfiy kalitli mijoz (`src/lib/supabase/admin.ts`, `server-only`) faqat Auth'da hisob yaratish va o'chirish hamda faqat serverga ochilgan baza funksiyalari uchun (D-30, D-51);
  Admin amallari undan foydalanmaydi — ular Adminning o'z seansi bilan, bazadagi ruxsat tekshiruvi orqali bajariladi (D-46).
- Seans HttpOnly cookie'da (`pilla-session`, `src/lib/supabase/session-cookie.ts`); brauzerda Supabase mijozi yo'q. Seansni `src/proxy.ts` sahifa chizilishidan oldin yangilaydi.
- Kirish qismi (`src/lib/auth/`): ro'yxatdan o'tish, username bilan kirish, chiqish, urinishlar chegarasi. Natija xato kodi bilan qaytadi (`result.ts`), matnni interfeys tarjima qiladi.
  Jurnalga username, telefon, parol, token yoki IP manzil yozilmaydi — faqat hodisa nomi va texnik kod (`logAuthError`).
- Ruxsat bazada (RLS) tekshiriladi; server kodi uni takrorlaydi, lekin almashtirmaydi. Interfeysdagi yashirish himoya emas.
- Xato sababi (manzil, port, baza xatosi matni) javobga chiqarilmaydi.
- Testlar: `pnpm test` — birlik (`tests/unit`), Next.js'siz; `pnpm test:e2e` — yig'ilgan ilova haqiqiy server sifatida (`tests/e2e`; avval `pnpm build`). Supabase o'rnida `tests/support/fake-supabase.ts`.
  `pnpm test:integration` — server kodi haqiqiy Supabase bilan (`tests/integration`; muhit o'zgaruvchilari: supabase/README.md). Berilmasa o'tkazib yuboriladi; CI'da doim yuradi.
  `pnpm test:browser` — Playwright: yig'ilgan ilova + haqiqiy Supabase, haqiqiy brauzerda (`tests/browser`): oqimlar, axe (WCAG 2.2 AA, ikki mavzu), 360 px ekran 4 tilda. Lokalda `PLAYWRIGHT_CHANNEL=chrome` (o'rnatilgan Chrome). Matnlar tarjima fayllaridan olinadi.
- Hisob sahifalari `src/app/[locale]/(app)/`, kirish sahifalari `(auth)/`. Seansni o'qiydigan qism `<Suspense>` ichida va `connection()` dan keyin (Auth mijozi joriy vaqtni ishlatadi; oldindan tayyorlash paytida bu xato).
- Next.js avvalgi sahifalarni brauzer xotirasida yashirin saqlaydi (holatni saqlash): shuning uchun chiqish oddiy forma bilan (`/api/auth/logout`), sahifa to'liq qayta yuklanadi.
- `cacheComponents` yoqilgan: har bir so'rovda bajarilishi kerak bo'lgan route handler boshida `await connection()` chaqiradi.
