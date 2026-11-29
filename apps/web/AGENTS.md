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
