import base from "./playwright.config";
import { devices } from "@playwright/test";

/** Qo'llanma videolari (faqat lokal yozuv uchun): tests/guides, bitta kompyuter ekrani loyihasi. */
const config = {
  ...base,
  testDir: "tests/guides",
  timeout: 900_000,
  outputDir: "test-results/guides",
  projects: [{ name: "guides", use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHANNEL || undefined, locale: "uz-UZ", viewport: { width: 1280, height: 720 } } }],
};

export default config;
