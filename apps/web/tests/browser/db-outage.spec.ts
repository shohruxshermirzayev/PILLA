import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";

/**
 * Audit M1: baza javob bermasa kirishli sahifa osilib qolmasin — xato sahifasi chiqsin, baza qaytgach «Qayta urinish»
 * ishlasin. Faqat lokal sinov stekida, aniq ruxsat bilan: `PILLA_DB_PAUSE_CONTAINER=supabase_db_pilla_iso` (test bazani
 * `docker pause` qiladi). CI'da va o'zgaruvchisiz o'tkazib yuboriladi.
 */
const container = process.env.PILLA_DB_PAUSE_CONTAINER ?? "";
test.skip(!/^supabase_db_[a-z0-9_]+$/.test(container) || container === "supabase_db_pilla", "faqat sinov steki bazasi bilan");

let accounts: TestAccounts;
test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

test("baza to'xtasa kirishli sahifalar osilmaydi: o'z xabari yoki xato sahifasi; baza qaytgach qayta urinish ishlaydi", async ({ page }) => {
  test.setTimeout(300_000);
  const username = await accounts.activeUser("outage");
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  const errorHeading = page.getByRole("heading", { name: uz.ErrorPage.title });
  const timings: Record<string, number> = {};
  execFileSync("docker", ["pause", container]);
  try {
    for (const path of ["/uz/app", "/uz/projects", "/uz/notifications", "/uz/messages"]) {
      const started = Date.now();
      // Sahifa to'liq yuklanadi (osilmaydi): bo'limning o'z xabari («Maʼlumotlarni yuklab boʻlmadi» va h.k.) yoki umumiy
      // xato chegarasi (`error.tsx`) — ikkalasi ham asosiy qismda.
      await page.goto(path, { timeout: 90_000 });
      await expect(page.locator("main")).toBeVisible({ timeout: 60_000 });
      timings[path] = Date.now() - started;
      await page.screenshot({ path: test.info().outputPath(`${path.replaceAll("/", "_")}.png`) });
    }
  } finally {
    execFileSync("docker", ["unpause", container]);
  }
  console.log(`[db-outage] ${JSON.stringify(timings)}`);
  for (const ms of Object.values(timings)) expect(ms).toBeLessThan(35_000);

  // Baza qaytdi: sahifa tiklanadi (xato chegarasi bo'lsa — «Qayta urinish» orqali).
  if (await errorHeading.isVisible()) await page.getByRole("button", { name: uz.ErrorPage.retry }).click();
  else await page.reload();
  await expect(errorHeading).toBeHidden({ timeout: 30_000 });
  await page.goto("/uz/app");
  await expect(page.getByText(uz.Account.unavailable)).toBeHidden({ timeout: 30_000 });
});
