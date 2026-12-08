import { expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoHorizontalScroll } from "./support/axe";

/**
 * Audit M4: kirishli sahifalarda mobil (360 px) bosiladigan elementlar o'lchami. Samarali nishon — foydalanuvchi bosadigan
 * yuza: `<label>` ichidagi katakcha uchun label, aks holda elementning o'zi. Matn ichidagi havolalar (gap ichida, WCAG 2.5.8
 * istisnosi) hisobga olinmaydi. Talab: balandlik va kenglik ≥ 44 px (loyiha qoidasi), ≥ 24 px — WCAG 2.5.8 (AA) minimumi.
 */
let accounts: TestAccounts;
test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});
test.use({ viewport: { width: 360, height: 740 } });

interface Offender {
  path: string;
  tag: string;
  text: string;
  width: number;
  height: number;
}

const measured: Record<string, number> = {};

async function smallTargets(page: Page, path: string): Promise<Offender[]> {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  // Oqim bilan keladigan qismlar (Suspense) to'liq yuklansin: aks holda faqat skelet o'lchanadi.
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main")).not.toContainText(/Yuklanmoqda…|Saqlanmoqda…/, { timeout: 15_000 });
  await expectNoHorizontalScroll(page);
  const result = await page.evaluate((currentPath) => {
    const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="menuitem"]';
    const visible = (el: Element) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };
    // Matn ichidagi havola: ota-blokda havoladan tashqari matn ham bor (gap ichida).
    const inlineInText = (el: Element) => {
      if (el.tagName !== "A") return false;
      const parent = el.parentElement;
      if (!parent || !["P", "LI", "SPAN", "SMALL", "TD", "DD"].includes(parent.tagName)) return false;
      const own = (el.textContent ?? "").trim().length;
      return (parent.textContent ?? "").trim().length > own + 3;
    };
    const out: { path: string; tag: string; text: string; width: number; height: number }[] = [];
    let count = 0;
    for (const el of Array.from(document.querySelectorAll(selector))) {
      if (!visible(el) || inlineInText(el) || el.closest("[aria-hidden='true']")) continue;
      // Sakrash havolasi faqat fokusda ko'rinadi.
      if (el.matches("a[href='#main']")) continue;
      count += 1;
      const target = (el.matches("input, select, textarea") && el.closest("label")) || el;
      const rect = target.getBoundingClientRect();
      if (rect.height < 44 || rect.width < 44) {
        out.push({ path: currentPath, tag: el.tagName.toLowerCase(), text: ((el as HTMLElement).innerText || el.getAttribute("aria-label") || el.getAttribute("name") || "").trim().slice(0, 40), width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    }
    return { out, count };
  }, path);
  // Sahifa haqiqatan ochilgan (yo'naltirilmagan) va elementlar o'lchangan.
  expect(new URL(page.url()).pathname, `${path} yo'naltirildi`).toBe(path);
  expect(result.count, `${path}: bosiladigan element topilmadi`).toBeGreaterThan(3);
  measured[path] = result.count;
  return result.out;
}

async function signIn(page: Page, username: string) {
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

const report = (offenders: Offender[]) => offenders.map((o) => `${o.path} <${o.tag}> «${o.text}» ${o.width}×${o.height}`).join("\n");

test("talaba: kirishli sahifalarda 360 px da bosiladigan elementlar ≥ 44 px", async ({ page }) => {
  test.setTimeout(180_000);
  const username = await accounts.activeUser("mob");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(username)]);
  await signIn(page, username);
  const offenders: Offender[] = [];
  for (const path of ["/uz/app", "/uz/observation", "/uz/integration", "/uz/integration/new", "/uz/linguistics", "/uz/projects", "/uz/projects/catalog", "/uz/practice", "/uz/notifications", "/uz/messages", "/uz/mentor"]) {
    offenders.push(...(await smallTargets(page, path)));
  }
  console.log(`[mobile-targets] talaba: ${JSON.stringify(measured)}\n${report(offenders)}`);
  expect(offenders.filter((o) => o.height < 24 || o.width < 24), report(offenders)).toEqual([]);
  expect(offenders, report(offenders)).toEqual([]);
});

test("Admin: boshqaruv sahifalarida 360 px da bosiladigan elementlar ≥ 44 px", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, await accounts.admin());
  const offenders: Offender[] = [];
  for (const path of ["/uz/admin", "/uz/admin/users", "/uz/admin/users/new", "/uz/admin/audit", "/uz/admin/overview", "/uz/admin/institutions", "/uz/admin/portfolio", "/uz/practice/manage", "/uz/projects/manage", "/uz/observation/manage"]) {
    offenders.push(...(await smallTargets(page, path)));
  }
  console.log(`[mobile-targets] Admin: ${JSON.stringify(measured)}\n${report(offenders)}`);
  expect(offenders.filter((o) => o.height < 24 || o.width < 24), report(offenders)).toEqual([]);
  expect(offenders, report(offenders)).toEqual([]);
});
