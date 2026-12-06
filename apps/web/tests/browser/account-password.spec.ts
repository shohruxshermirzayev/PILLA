import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations } from "./support/axe";
import { signOutFromHeader } from "./support/header";

/**
 * Hisob sahifasida parolni almashtirish — haqiqiy brauzer va haqiqiy Supabase: noto'g'ri joriy parol rad etiladi,
 * to'g'risi bilan yangi parol o'rnatiladi, boshqa qurilmadagi seans bazadan o'chiriladi, keyingi kirish yangi parol bilan.
 */
test.describe.configure({ mode: "serial" });

const f = uz.Auth.fields;
const p = uz.Account.password;
let accounts: TestAccounts;
let username = "";
const next = `Daftar-yangi-${Date.now().toString(36)}`;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  username = await accounts.activeUser("chpw");
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signIn(page: Page, password: string): Promise<void> {
  await page.goto("/uz/login");
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
}

async function otherDevice(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, accounts.password);
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

test("parolni almashtirish: joriy parol tekshiriladi, boshqa seans tugaydi, yangi parol bilan kiriladi", async ({ page, browser }) => {
  const other = await otherDevice(browser);

  await signIn(page, accounts.password);
  await expect(page).toHaveURL(/\/uz\/app$/);
  const form = page.locator("section").filter({ has: page.getByRole("heading", { name: p.title }) });
  await expect(form).toBeVisible();
  await expectNoAxeViolations(page);

  // Noto'g'ri joriy parol.
  await form.getByLabel(p.current, { exact: true }).fill("Notogri-parol-1");
  await form.getByLabel(p.new, { exact: true }).fill(next);
  await form.getByLabel(p.confirm, { exact: true }).fill(next);
  await form.getByRole("button", { name: p.submit }).click();
  await expect(page.getByText(uz.Auth.fieldErrors.currentPassword.invalid_current)).toBeVisible();

  // Takror mos emas.
  await form.getByLabel(p.current, { exact: true }).fill(accounts.password);
  await form.getByLabel(p.new, { exact: true }).fill(next);
  await form.getByLabel(p.confirm, { exact: true }).fill(`${next}x`);
  await form.getByRole("button", { name: p.submit }).click();
  await expect(page.getByText(uz.Auth.fieldErrors.passwordConfirm.mismatch)).toBeVisible();

  // To'g'ri.
  await form.getByLabel(p.current, { exact: true }).fill(accounts.password);
  await form.getByLabel(p.new, { exact: true }).fill(next);
  await form.getByLabel(p.confirm, { exact: true }).fill(next);
  await form.getByRole("button", { name: p.submit }).click();
  await expect(page.getByText(p.changed)).toBeVisible();
  // Joriy seans davom etadi.
  await page.reload();
  await expect(page).toHaveURL(/\/uz\/app$/);

  // Boshqa qurilmadagi seans bazadan o'chirilgan (yangilanmaydi, rolga bog'liq ruxsatlar darhol yo'qoladi —
  // private.session_active). Uning qisqa muddatli tokeni o'z muddatigacha imzo bo'yicha qabul qilinadi (jwt_expiry).
  const userId = await accounts.userId(username);
  const sessions = await accounts.query<{ n: number }>("select count(*)::int as n from auth.sessions where user_id = $1", [userId]);
  expect(sessions[0]!.n).toBe(1);
  await other.context().close();

  // Chiqib, eski parol bilan kirib bo'lmaydi, yangisi bilan — bo'ladi.
  await signOutFromHeader(page);
  await signIn(page, accounts.password);
  await expect(page.getByText(uz.Auth.errors.INVALID_CREDENTIALS)).toBeVisible();
  await signIn(page, next);
  await expect(page).toHaveURL(/\/uz\/app$/);
});
