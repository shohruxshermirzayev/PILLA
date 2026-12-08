import { defineConfig, devices } from "@playwright/test";
import base from "../playwright.config";
// Vaqtinchalik audit konfiguratsiyasi (commit qilinmaydi): faqat mobil, faqat .audit-mobile.
export default defineConfig({
  ...base,
  testDir: ".",
  outputDir: "../test-results/audit-mobile",
  timeout: 600_000,
  webServer: { ...(base.webServer as object), cwd: "/Users/macbook/Dev/PILLA-KOORDINATOR/apps/web" },
  projects: [{ name: "mobile-audit", use: { ...devices["Pixel 7"], channel: process.env.PLAYWRIGHT_CHANNEL || undefined, viewport: { width: 360, height: 780 }, locale: "uz-UZ" } }],
});
