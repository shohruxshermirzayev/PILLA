import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import uz from "../messages/uz.json";
import { TestAccounts } from "../tests/browser/support/accounts";

const FORBIDDEN = ["/admin", "/admin/users", "/admin/overview", "/admin/audit", "/admin/portfolio", "/observation/manage", "/observation/review", "/integration/review", "/linguistics/manage", "/linguistics/review", "/projects/manage", "/projects/payments", "/projects/stats", "/practice/manage", "/practice/review", "/practice/stats"];
const EXPERT_FORBIDDEN = ["/admin", "/admin/users", "/admin/overview", "/admin/audit", "/linguistics/manage", "/projects/manage", "/projects/payments", "/practice/manage", "/observation/manage"];
const API = ["/api/admin/portfolio", "/api/practice/stats/00000000-0000-0000-0000-000000000000", "/api/admin/analytics/export"];
let accounts: TestAccounts;
test.beforeAll(async () => { accounts = await TestAccounts.connect(); });
test.afterAll(async () => { await accounts?.cleanup(); });

test("ruxsatsiz sahifalar: talaba va ekspert", async ({ browser }) => {
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions order by 1 limit 1");
  const out: unknown[] = [];
  for (const [role, list] of [["student", FORBIDDEN], ["expert", EXPERT_FORBIDDEN]] as const) {
    const name = await accounts.activeUser(`deny_${role}`);
    const id = await accounts.userId(name);
    await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, $2)", [id, role]);
    await accounts.query("update public.profiles set institution_id = $2, course_year = 3, group_name = 'den-1' where id = $1", [id, institution!.id]);
    const page = await (await browser.newContext()).newPage();
    await page.goto("/uz/login");
    await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(name);
    await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
    await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
    await expect(page).toHaveURL(/\/uz\/app$/);
    for (const path of list) {
      const response = await page.goto(`/uz${path}`);
      const text = (await page.locator("main").innerText().catch(() => "")).slice(0, 120).replace(/\s+/g, " ");
      out.push({ role, path, status: response?.status(), finalUrl: new URL(page.url()).pathname, text });
    }
    for (const path of API) {
      const r = await page.request.get(path);
      out.push({ role, path, status: r.status(), api: true });
    }
    await page.context().close();
  }
  writeFileSync(process.env.AUDIT_DENY_OUT ?? "/tmp/deny.json", JSON.stringify(out, null, 2));
});
