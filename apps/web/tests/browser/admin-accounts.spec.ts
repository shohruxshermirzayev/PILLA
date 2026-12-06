import { expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * Admin emailsiz hisob ochadi (supabase/migrations/20261208110000_admin_created_accounts.sql) — haqiqiy brauzerda:
 * Admin formani to'ldiradi va bir martalik kodni oladi; foydalanuvchi parolni kod bilan o'zi o'rnatadi va kiradi.
 */
const f = uz.Auth.fields;
const c = uz.Admin.users.create;
let accounts: TestAccounts;
let adminUsername = "";

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminUsername = await accounts.admin();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signIn(page: Page, username: string, password = accounts.password) {
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

async function fillAccount(page: Page, values: { lastName: string; firstName: string; phone: string; username?: string; role?: string }) {
  await page.getByLabel(f.lastName.label, { exact: true }).fill(values.lastName);
  await page.getByLabel(f.firstName.label, { exact: true }).fill(values.firstName);
  await page.getByLabel(f.phone.label, { exact: true }).fill(values.phone);
  if (values.role) await page.getByLabel(c.role, { exact: true }).selectOption(values.role);
  if (values.username) await page.getByLabel(f.username.label).fill(values.username);
}

test("Admin hisob ochadi, foydalanuvchi kod bilan parolni o'zi o'rnatadi va kiradi; kod bir martalik; audit yoziladi", async ({ page, browser }) => {
  await signIn(page, adminUsername);
  await page.goto("/uz/admin/users");
  await page.getByRole("link", { name: c.link }).click();
  await expect(page).toHaveURL(/\/uz\/admin\/users\/new$/);
  await expect(page.getByRole("heading", { level: 1, name: c.title })).toBeVisible();
  // Admin roli tanlovda yo'q.
  await expect(page.getByLabel(c.role, { exact: true }).locator("option")).toHaveText([
    uz.Account.home.roles.student,
    uz.Account.home.roles.expert,
    uz.Account.home.roles.tech_admin,
  ]);
  await expectNoAxeViolations(page);

  const username = accounts.username("made");
  await fillAccount(page, { lastName: "Karimova", firstName: "Aziza", phone: accounts.phone(), username: username.toUpperCase(), role: "expert" });
  await page.getByRole("button", { name: c.submit }).click();

  await expect(page.getByRole("heading", { level: 2, name: c.done.title })).toBeVisible();
  await expect(page.getByTestId("created-username")).toHaveText(username);
  const code = (await page.getByTestId("created-code").textContent())!.trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  await expectNoAxeViolations(page);

  const [profile] = await accounts.query<{ id: string; status: string; email: string | null; roles: string[]; actor: string }>(
    `select p.id::text, p.status::text, p.email,
            array(select r.role_code from public.user_roles r where r.user_id = p.id and r.revoked_at is null) as roles,
            (select a.actor_id::text from public.audit_logs a where a.action = 'users.created' and a.entity_id = p.id::text) as actor
     from public.profiles p where p.username = $1`,
    [username],
  );
  expect(profile).toMatchObject({ status: "active", email: null, roles: ["expert"], actor: await accounts.userId(adminUsername) });

  // Foydalanuvchi: boshqa brauzer oynasi, Admin seansisiz. Parol hali yo'q — kod bilan o'zi o'rnatadi.
  const user = await (await browser.newContext()).newPage();
  const password = "Daftar-Qalam-Yangi-47";
  await user.goto("/uz/recover");
  await user.locator("#recover-username").fill(username);
  await user.locator("#recover-code").fill(code.toLowerCase());
  await user.locator("#recover-password").fill(password);
  await user.locator("#recover-passwordConfirm").fill(password);
  await user.getByRole("button", { name: uz.Auth.recover.submit }).click();
  await expect(user).toHaveURL(/\/uz\/login\?recovered=1$/);
  await signIn(user, username, password);

  // Kod ikkinchi marta ishlamaydi.
  await user.context().clearCookies();
  await user.goto("/uz/recover");
  await user.locator("#recover-username").fill(username);
  await user.locator("#recover-code").fill(code);
  await user.locator("#recover-password").fill("Boshqa-Parol-Yangi-58");
  await user.locator("#recover-passwordConfirm").fill("Boshqa-Parol-Yangi-58");
  await user.getByRole("button", { name: uz.Auth.recover.submit }).click();
  await expect(user.getByText(uz.Auth.errors.INVALID_RECOVERY)).toBeVisible();
  await user.context().close();
});

test("username bo'sh qoldirilsa familiya va ismdan hosil qilinadi; band telefon — maydon xatosi, qiymatlar saqlanadi; 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await signIn(page, adminUsername);
  await page.goto("/uz/admin/users/new");
  await expectNoHorizontalScroll(page);

  const lastName = `Sinovov${accounts.suffix.replace(/[0-9]/g, "x")}`;
  const phone = accounts.phone();
  await fillAccount(page, { lastName, firstName: "Ғайрат", phone });
  await page.getByRole("button", { name: c.submit }).click();
  const generated = page.getByTestId("created-username");
  await expect(generated).toHaveText(`${lastName.toLowerCase()}.gayrat`.slice(0, 27));
  accounts.track((await generated.textContent())!.trim());
  await expectNoHorizontalScroll(page);

  // Yana bitta — shu telefon bilan: rad etiladi, Auth'da ortiqcha hisob qolmaydi.
  await page.getByRole("button", { name: c.done.another }).click();
  const second = accounts.username("dup");
  await fillAccount(page, { lastName: "Valiyev", firstName: "Ali", phone, username: second });
  await page.getByRole("button", { name: c.submit }).click();
  await expect(page.getByRole("alert").filter({ hasText: c.errors.PHONE_TAKEN })).toBeVisible();
  await expect(page.getByText(uz.Auth.fieldErrors.phone.taken)).toBeVisible();
  await expect(page.getByLabel(f.lastName.label, { exact: true })).toHaveValue("Valiyev");
  expect(await accounts.query("select 1 from auth.users where email = $1", [`${second}@users.pilla.invalid`])).toEqual([]);
});

test("Admin bo'lmagan foydalanuvchi uchun sahifa yo'q («topilmadi»)", async ({ page }) => {
  const student = await accounts.activeUser("plain");
  await signIn(page, student);
  await page.goto("/uz/admin/users/new");
  await expect(page.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: c.title })).toHaveCount(0);
});
