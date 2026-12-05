import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** WCAG 2.2 A va AA qoidalari (docs/LOCALIZATION_AND_ACCESSIBILITY.md §4). */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Sahifada axe tekshiruvi: topilgan har bir buzilish testni yiqitadi. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  // Server amali va `refresh()` dan keyin sarlavha (`<title>`) oqim bilan bir lahzadan so'ng keladi (CI run 200).
  // Kutish qisqa va natijani o'zgartirmaydi: sarlavha haqiqatan yo'q bo'lsa axe baribir `document-title` ni topadi.
  await page.waitForFunction(() => document.title.trim().length > 0, null, { timeout: 5_000 }).catch(() => undefined);
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = result.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}

/** 360 px kenglikda gorizontal aylanish yo'q. */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}
