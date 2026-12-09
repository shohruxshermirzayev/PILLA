import { z } from "zod";
import { luhnValid } from "./payments/card-shared";

/**
 * Server muhit o'zgaruvchilari (docs/M5_REPORT.md).
 *
 * Qiymatlar server ishga tushganda tekshiriladi (`src/instrumentation.ts`): majburiy qiymat yo'q yoki
 * noto'g'ri bo'lsa, ishchi rejimdagi server tushunarli xato bilan to'xtaydi va yarim sozlangan holda
 * ishlamaydi.
 *
 * Nomlarda `NEXT_PUBLIC_` yo'q: bu qiymatlar yig'ish paytida kodga yozib qo'yilmaydi, har bir muhitda
 * (lokal, sinov, ishchi) ishga tushirish paytida o'qiladi. Brauzerga hech biri avtomatik chiqmaydi.
 */
/**
 * Bo'sh qiymat "berilmagan" deb hisoblanadi: `KEY=` yozilgan joylash fayli yoki sinov serveri kalitni aniq
 * o'chirib qo'yishi mumkin (Next.js mavjud o'zgaruvchini `.env*` fayllaridan to'ldirmaydi).
 */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const serverEnvSchema = z.object({
  /** Supabase API manzili (lokalda: http://127.0.0.1:54321). */
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  /** Ochiq kalit: foydalanuvchi huquqi bilan ishlaydi, RLS amal qiladi. */
  SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  /**
   * Maxfiy kalit: RLS'ni chetlab o'tadi. Faqat serverda, faqat aniq ro'yxatdagi Admin amallarida (D-30).
   * Hozircha hech qaysi amal uni ishlatmaydi, shuning uchun majburiy emas.
   */
  SUPABASE_SECRET_KEY: optional(z.string().min(20)),
  /**
   * Server oldida turgan ishonchli proksi-serverlar soni (odatda bitta: TLS'ni yakunlaydigan nginx yoki Caddy).
   * So'rov egasining IP manzili `X-Forwarded-For` ro'yxatining o'ngdan shuncha-inchi yozuvidan olinadi:
   * undan chapdagi yozuvlarni mijozning o'zi yozgan bo'lishi mumkin. Berilmasa — 1.
   */
  TRUSTED_PROXY_COUNT: optional(z.coerce.number().int().min(0).max(5)),
  /**
   * Modullar so'rov chegarasi hisobi (`lib/rate-limit/shared.ts`): `memory` (standart) — har bir `web` jarayoni o'z
   * xotirasida, faqat bitta nusxa uchun to'g'ri; `database` — bazada, bir nechta `web` nusxasi uchun shart.
   */
  RATE_LIMIT_STORE: optional(z.enum(["memory", "database"])),
  /**
   * Seans cookie'sining doirasi (faqat lokal va sinov muhitlari). Berilsa cookie nomi `pilla-<doira>-session`,
   * berilmasa `pilla-session`. Bir brauzerda bir nechta lokal Supabase (asosiy va sinov steki) bilan ishlaganda
   * bir muhitning seansi ikkinchisiga o'tmaydi. Ishchi serverda berilmaydi.
   */
  SESSION_COOKIE_SCOPE: optional(z.string().regex(/^[a-z0-9]{1,16}$/)),
  /**
   * L-2 sinov to'lovi (pul yechilmaydi): `on` — faqat lokal va sinov muhitida. Ishchi serverda berilmaydi.
   * Ikkinchi qulf — bazadagi `payments_test_mode` (standart o'chiq); uchinchisi — Supabase manzili lokal bo'lishi
   * (`src/lib/projects/payments.ts`). Uchalasi bo'lmasa sinov to'lovi ishlamaydi.
   */
  PAYMENTS_TEST_MODE: optional(z.enum(["on", "off"])),
  /**
   * Karta orqali to'lov (Administrator kartasiga o'tkazma, chekni Admin tasdiqlaydi; docs/payments/CARD-RECEIPT-PAYMENTS.md).
   * Karta raqami faqat shu yerda — repozitoriyda, bazada va loglarda yo'q; faqat to'lov oynasida ko'rsatiladi.
   * Bo'shliqlar olib tashlanadi, 16 raqam va Luhn tekshiruvi. Berilmasa karta orqali to'lov o'chiq (ikkinchi qulf —
   * bazadagi `card_payments_enabled`, faqat service_role). Telefon `+998XXXXXXXXX`, Telegram `@nom` (5–32 belgi).
   */
  PAYMENT_CARD_NUMBER: optional(
    z.preprocess((value) => (typeof value === "string" ? value.replace(/[\s-]/g, "") : value), z.string().refine(luhnValid)),
  ),
  PAYMENT_CARD_HOLDER: optional(z.string().trim().min(2).max(80)),
  PAYMENT_ADMIN_PHONE: optional(z.string().regex(/^\+998\d{9}$/)),
  PAYMENT_ADMIN_TELEGRAM: optional(z.string().regex(/^@?[A-Za-z0-9_]{5,32}$/)),
  /**
   * AI xizmati (`apps/ai`) manzili, masalan `http://127.0.0.1:8000`. Berilmasa AI mentor sahifasi «ulanmagan» holatini
   * ko'rsatadi. Sir — xizmat bilan umumiy HMAC kaliti (kamida 32 belgi): faqat serverda, brauzerga chiqmaydi.
   */
  AI_SERVICE_URL: optional(z.url({ protocol: /^https?$/ })),
  AI_INTERNAL_SECRET: optional(z.string().min(32)),
  /**
   * Pochta serveri (SMTP): ro'yxatdan o'tishda emailga bir martalik kod. `SMTP_HOST` berilmasa email tasdiqlash
   * o'chiq — ro'yxatdan o'tish avvalgidek ishlaydi, email tasdiqlanmagan holda saqlanadi. Lokal va sinovda — Supabase
   * yonidagi Mailpit (`127.0.0.1:54325`, xatlar tashqariga chiqmaydi). Parol faqat serverda.
   * `SMTP_SECURE`: `tls` — 465-port (to'liq TLS), `starttls` — STARTTLS majburiy (standart), `off` — shifrsiz (faqat lokal).
   */
  SMTP_HOST: optional(z.string().min(1).max(253)),
  SMTP_PORT: optional(z.coerce.number().int().min(1).max(65535)),
  SMTP_SECURE: optional(z.enum(["tls", "starttls", "off"])),
  SMTP_USER: optional(z.string().min(1).max(320)),
  SMTP_PASSWORD: optional(z.string().min(1).max(1024)),
  /** Yuboruvchi, masalan `PILLA <no-reply@pilla.uz>`. `SMTP_HOST` berilsa majburiy. */
  SMTP_FROM: optional(z.string().min(3).max(320)),
  /**
   * Saytning ommaviy manzili (`https://pilla.uz`): xatlardagi havolalar faqat shundan yasaladi. Berilmasa xatda havola
   * bo'lmaydi — so'rovning `Host` sarlavhasiga ishonilmaydi (aks holda begona domenga havolali «haqiqiy» xat yuborish mumkin).
   */
  SITE_URL: optional(z.url({ protocol: /^https?$/ })),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Muhit noto'g'ri sozlangan. Xabarda faqat o'zgaruvchi nomlari bo'ladi, qiymatlar hech qachon. */
export class EnvironmentError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(
      `Muhit o'zgaruvchilari berilmagan yoki noto'g'ri: ${variables.join(", ")}. Namuna: repozitoriy ildizidagi .env.example.`,
    );
    this.variables = variables;
    this.name = "EnvironmentError";
  }
}

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const variables = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))].sort();
    throw new EnvironmentError(variables);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Tekshirilgan server muhiti. Birinchi chaqiruvda o'qiladi va saqlanadi. */
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

/**
 * Maxfiy kalit. U faqat hisob yaratish kabi aniq server amallarida kerak, shuning uchun muhitda majburiy
 * emas; kerak bo'lgan joyda yo'q bo'lsa — tushunarli xato.
 */
export function requireSecretKey(): string {
  const key = serverEnv().SUPABASE_SECRET_KEY;
  if (!key) throw new EnvironmentError(["SUPABASE_SECRET_KEY"]);
  return key;
}

/**
 * Seans cookie'si doirasi. Faqat shu o'zgaruvchi o'qiladi: boshqa qiymatlar yo'qligi cookie nomini aniqlashga
 * xalal bermaydi (proxy sozlanmagan muhitda ham ishlaydi). Noto'g'ri qiymat jim e'tiborsiz qoldirilmaydi — xato.
 */
export function sessionCookieScope(): string | null {
  const parsed = serverEnvSchema.shape.SESSION_COOKIE_SCOPE.safeParse(process.env.SESSION_COOKIE_SCOPE);
  if (!parsed.success) throw new EnvironmentError(["SESSION_COOKIE_SCOPE"]);
  return parsed.data ?? null;
}
