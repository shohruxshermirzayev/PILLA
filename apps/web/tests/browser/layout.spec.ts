import { expect, test } from "@playwright/test";

/**
 * Telefon ekrani (apps/web/AGENTS.md): 360 px kenglikda gorizontal aylanish yo'q, ko'rinib turgan har bir
 * bosiladigan element kamida 44×44 px. To'rt tilda: tarjima uzunligi tartibni buzmasligi kerak.
 */
const LOCALES = ["uz", "uz-Cyrl", "ru", "en"];
const PAGES = ["", "/register", "/login"];

for (const locale of LOCALES) {
  for (const path of PAGES) {
    test(`/${locale}${path}: 360 px da aylanish yo'q, bosiladigan maydonlar 44 px dan kichik emas`, async ({ page }) => {
      await page.goto(`/${locale}${path}`);
      await page.waitForLoadState("networkidle");

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      const small = await page.evaluate(() => {
        const selector = "a[href], button, input:not([type=hidden]), select, textarea, summary";
        return [...document.querySelectorAll<HTMLElement>(selector)]
          .filter((element) => {
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            // Ko'rinmaydigan elementlar (yopiq panel, "asosiy mazmunga o'tish" havolasi) hisobga olinmaydi.
            return style.visibility !== "hidden" && style.display !== "none" && box.width > 1 && box.height > 1;
          })
          .map((element) => {
            const box = element.getBoundingClientRect();
            return { element: `${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim().slice(0, 30)}"`, width: Math.round(box.width), height: Math.round(box.height) };
          })
          .filter((target) => target.height < 44 || target.width < 44);
      });
      expect(small).toEqual([]);
    });
  }
}
