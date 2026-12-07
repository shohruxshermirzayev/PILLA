import { totp } from "@pilla/supabase/test-support/api";
import { expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations } from "./support/axe";

/**
 * Xodimlar uchun majburiy TOTP (`staff_mfa_required`, supabase/migrations/20261212110000_staff_mfa_required.sql) va
 * tiklash kodlari — haqiqiy brauzerda. Bayroq butun sinov bazasi uchun: testlar ketma-ket, oxirida o'chiriladi.
 */
test.describe.configure({ mode: "serial" });

const f = uz.Auth.fields;
let accounts: TestAccounts;
let adminUsername = "";
let totpSecret = "";
let recoveryCodes: string[] = [];
let lastStep = -1;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminUsername = await accounts.admin();
  await accounts.setStaffMfaRequired(true);
});
test.afterAll(async () => {
  await accounts?.setStaffMfaRequired(false);
  await accounts?.cleanup();
});

async function freshCode(): Promise<string> {
  let step = Math.floor(Date.now() / 30_000);
  if (step <= lastStep) {
    await new Promise((resolve) => setTimeout(resolve, (lastStep + 1) * 30_000 - Date.now() + 500));
    step = Math.floor(Date.now() / 30_000);
  }
  lastStep = step;
  return totp(totpSecret);
}

async function signIn(page: Page) {
  await page.goto("/uz/login");
  await page.getByLabel(f.username.label, { exact: true }).fill(adminUsername);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

async function enroll(page: Page) {
  await expect(page.getByRole("heading", { level: 2, name: uz.Mfa.required.title })).toBeVisible();
  await page.getByRole("button", { name: uz.Mfa.setup.start }).click();
  totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.setup.submit }).click();
  // Majburiy keyingi qadam: tiklash kodlarini yaratish (boshqaruv hali ko'rinmaydi).
  await expect(page.getByText(uz.Mfa.recovery.missing)).toBeVisible();
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toHaveCount(0);
  await page.getByRole("button", { name: uz.Mfa.recovery.create }).click();
  const list = page.getByTestId("mfa-recovery-codes").locator("li");
  await expect(list).toHaveCount(10);
  recoveryCodes = (await list.allTextContents()).map((code) => code.trim());
  for (const code of recoveryCodes) expect(code).toMatch(/^[0-9a-f]{4}(-[0-9a-f]{4}){3}$/);
}

test("majburiy: TOTP'siz Admin boshqaruvga kira olmaydi, avval sozlaydi va tiklash kodlarini bir marta ko'radi", async ({ page }) => {
  await signIn(page);
  // Hisob sahifasi faqat majburiy sozlashni ko'rsatadi: Admin havolasi yo'q, Admin bo'limi yopiq.
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toHaveCount(0);
  await page.goto("/uz/admin");
  await expect(page).toHaveURL(/\/uz\/app$/);
  await expectNoAxeViolations(page);

  await enroll(page);
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: uz.Mfa.recovery.done }).click();
  await expect(page.getByRole("heading", { level: 2, name: uz.Mfa.enabled.title })).toBeVisible();
  // Kodlar qayta ko'rsatilmaydi, faqat soni.
  await expect(page.getByText(uz.Mfa.recovery.remaining.replace("{count}", "10"))).toBeVisible();
  await expect(page.getByText(recoveryCodes[0]!)).toHaveCount(0);
  await page.getByRole("link", { name: uz.Account.home.adminLink }).click();
  await expect(page).toHaveURL(/\/uz\/admin$/);
});

test("telefon yo'qoldi: tiklash kodi TOTP'ni o'chiradi, seanslarni tugatadi; qayta kirishda TOTP yana majburan sozlanadi", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page);
  await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.verify.title })).toBeVisible();
  await page.getByText(uz.Mfa.recovery.useTitle).click();
  const input = page.getByLabel(uz.Mfa.recovery.codeLabel, { exact: true });
  await input.fill("ffff-ffff-ffff-ffff");
  await page.getByRole("button", { name: uz.Mfa.recovery.submit }).click();
  await expect(page.getByText(uz.Mfa.recovery.invalid)).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByLabel(uz.Mfa.recovery.codeLabel, { exact: true }).fill(recoveryCodes[0]!.toUpperCase());
  await page.getByRole("button", { name: uz.Mfa.recovery.submit }).click();
  await expect(page).toHaveURL(/\/uz\/login\?mfaReset=1$/);
  await expect(page.getByText(uz.Auth.login.mfaReset)).toBeVisible();

  // Eski seans ham tugagan: hisob sahifasi kirishni so'raydi.
  await page.goto("/uz/app");
  await expect(page).toHaveURL(/\/uz\/login/);

  await signIn(page);
  await enroll(page);
  await page.context().close();
});
