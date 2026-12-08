import { assertSafeTestTarget } from "@pilla/supabase/test-support/target-guard";
import { defineConfig, devices } from "@playwright/test";

/**
 * Brauzer testlari (docs/QA_TEST_PLAN.md): yig'ilgan ilova (`next start`) haqiqiy Supabase bilan, haqiqiy
 * brauzerda. Kerak: `pnpm build`, ishlab turgan Supabase va muhit o'zgaruvchilari — SUPABASE_API_URL,
 * SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_DB_URL (supabase/README.md).
 *
 * Brauzer: CI'da Playwright'ning Chromium'i; lokalda `PLAYWRIGHT_CHANNEL=chrome` bilan o'rnatilgan Chrome.
 */
// Asosiy yoki tashqi bazada brauzer testlari (ular hisob yaratadi) ishga tushmaydi — server ham (fail-closed).
assertSafeTestTarget();

const port = Number(process.env.PILLA_BROWSER_PORT ?? 3210);
const baseURL = `http://localhost:${port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL || undefined;

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // CI'da yiqilgan test GitHub izohi sifatida ham ko'rinadi (jurnalni ochmasdan sababini ko'rish uchun).
  reporter: [
    ["list"],
    ...(process.env.PLAYWRIGHT_JSON_OUTPUT_NAME ? [["json"] as const] : []),
    ...(process.env.GITHUB_ACTIONS ? [["github"] as const] : []),
  ],
  outputDir: "test-results/browser",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    // Asosiy oqimlar va qulaylik tekshiruvi — kompyuter ekranida.
    { name: "desktop", testIgnore: /layout\.spec\.ts/, use: { ...devices["Desktop Chrome"], channel, locale: "uz-UZ" } },
    // Telefon: 360 px kenglik, gorizontal aylanish yo'q, bosiladigan maydonlar 44 px dan kichik emas.
    {
      name: "mobile",
      testMatch: /layout\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel, viewport: { width: 360, height: 780 }, locale: "uz-UZ" },
    },
  ],
  webServer: {
    command: `node node_modules/next/dist/bin/next start -p ${port} -H localhost`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      SUPABASE_URL: process.env.SUPABASE_API_URL ?? "",
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
      // L-2 sinov to'lovi (pul yechilmaydi): ilova uni faqat lokal Supabase bilan yoqadi; bazadagi qulfni test boshqaradi.
      PAYMENTS_TEST_MODE: process.env.PAYMENTS_TEST_MODE ?? "on",
      // Ro'yxatdan o'tish email kodi lokal Mailpit'ga (xat tashqariga chiqmaydi); testlar kodni `MAILPIT_URL` API'sidan o'qiydi.
      SMTP_HOST: process.env.SMTP_HOST ?? "",
      SMTP_PORT: process.env.SMTP_PORT ?? "",
      SMTP_SECURE: process.env.SMTP_SECURE ?? "",
      SMTP_FROM: process.env.SMTP_FROM ?? "",
      // Karta orqali to'lov (tests/browser/card-payments.spec.ts): FAQAT soxta rekvizitlar, muhitdan o'qilmaydi — haqiqiy
      // karta testga yoki videoga tushmaydi. Bazadagi qulfni (`pj_set_card_payments`) test o'zi yoqadi va qaytaradi.
      PAYMENT_CARD_NUMBER: "4111 1111 1111 1111",
      PAYMENT_CARD_HOLDER: "PILLA TEST",
      PAYMENT_ADMIN_PHONE: "+998900000000",
      PAYMENT_ADMIN_TELEGRAM: "@pilla_test_admin",
      // Chekni AI dastlabki tekshiruvi (ixtiyoriy): berilmasa ilova «AI tekshira olmadi» deb Administratorga yuboradi.
      AI_SERVICE_URL: process.env.AI_SERVICE_URL ?? "",
      AI_INTERNAL_SECRET: process.env.AI_INTERNAL_SECRET ?? "",
      // Xatlardagi havolalar (parolni tiklash) faqat shu manzildan yasaladi.
      SITE_URL: process.env.SITE_URL ?? baseURL,
    },
  },
});
