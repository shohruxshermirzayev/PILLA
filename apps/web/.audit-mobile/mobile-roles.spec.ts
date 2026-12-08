import { writeFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import uz from "../messages/uz.json";
import { TestAccounts } from "../tests/browser/support/accounts";

const OUT = process.env.AUDIT_OUT ?? "/tmp/audit-mobile.json";
const PAGES: Record<string, string[]> = {
  student: ["/app", "/observation", "/integration", "/integration/new", "/linguistics", "/linguistics/essays", "/linguistics/tests", "/linguistics/mistakes", "/projects", "/projects/catalog", "/projects/competitions", "/practice", "/mentor", "/messages", "/notifications"],
  expert: ["/app", "/observation/review", "/integration/review", "/linguistics/review", "/practice/review", "/messages", "/notifications"],
  admin: ["/admin", "/admin/users", "/admin/users/new", "/admin/overview", "/admin/portfolio", "/admin/audit", "/admin/institutions", "/observation/manage", "/observation/manage/versions", "/linguistics/manage", "/linguistics/manage/sections", "/linguistics/manage/progress", "/linguistics/manage/scripts", "/projects/manage", "/projects/stats", "/projects/payments", "/practice/manage", "/practice/stats", "/messages"],
};

let accounts: TestAccounts;
test.beforeAll(async () => { accounts = await TestAccounts.connect(); });
test.afterAll(async () => { await accounts?.cleanup(); });

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/(app|admin)/);
  return page;
}

test("mobil 360 px: uch rol, barcha modul sahifalari", async ({ browser }) => {
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions order by 1 limit 1");
  const admin = await accounts.admin();
  const student = await accounts.activeUser("mob_student");
  const expert = await accounts.activeUser("mob_expert");
  for (const [name, role] of [[student, "student"], [expert, "expert"]] as const) {
    const id = await accounts.userId(name);
    await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, $2)", [id, role]);
    await accounts.query("update public.profiles set institution_id = $2, course_year = 3, group_name = 'mob-1' where id = $1", [id, institution!.id]);
  }
  const results: unknown[] = [];
  for (const [role, username] of [["student", student], ["expert", expert], ["admin", admin]] as const) {
    const page = await signedIn(browser, username);
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 160)));
    for (const path of PAGES[role]) {
      errors.length = 0;
      const response = await page.goto(`/uz${path}`);
      await page.waitForLoadState("networkidle").catch(() => {});
      const finalUrl = new URL(page.url()).pathname;
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("a[href], button, input:not([type=hidden]), select, textarea, summary")]
        .filter((e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && b.width > 1 && b.height > 1; })
        .map((e) => { const b = e.getBoundingClientRect(); return { el: `${e.tagName.toLowerCase()} "${(e.textContent ?? e.getAttribute("aria-label") ?? "").trim().slice(0, 30)}"`, w: Math.round(b.width), h: Math.round(b.height) }; })
        .filter((t) => t.h < 44 || t.w < 44));
      const wide = overflow > 0 ? await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("body *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 5).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`)) : [];
      results.push({ role, path, status: response?.status(), finalUrl, overflow, smallCount: small.length, small: small.slice(0, 6), wide, errors: [...errors] });
    }
    await page.context().close();
  }
  writeFileSync(OUT, JSON.stringify(results, null, 2));
});
