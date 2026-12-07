import { expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import cyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { mailsTo, mailText } from "./support/signup";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * Parolni tiklash (D-56) — haqiqiy brauzerda, yig'ilgan ilova va haqiqiy Supabase bilan.
 * Admin kodni yaratadi (Admin interfeysi `admin.spec.ts` da sinaladi), foydalanuvchi kod bilan parolni o'zi o'rnatadi.
 */
const f = uz.Auth.fields;
const r = uz.Auth.recover;
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

const newPassword = "Daftar-yangi-Parol-91";

// Next.js avvalgi sahifani yashirin saqlaydi (masalan, kirish sahifasi): yorliq bo'yicha qidiruv ikki maydonni topadi,
// shuning uchun tiklash formasi maydonlari identifikator bilan olinadi.
const recoverField = (page: Page, name: "username" | "code" | "password" | "passwordConfirm") => page.locator(`#recover-${name}`);

test("kirish sahifasidan tiklash sahifasiga o'tiladi; kod bilan parol yangilanadi va yangi parol bilan kiriladi", async ({ page }) => {
  const username = await accounts.activeUser("flow");
  const code = await accounts.recoveryCode(username);

  await page.goto("/uz/login");
  await page.getByRole("link", { name: uz.Auth.login.forgotLink }).click();
  await expect(page).toHaveURL(/\/uz\/recover$/);
  await expect(page.getByRole("heading", { level: 1, name: r.title })).toBeVisible();

  await recoverField(page, "username").fill(username);
  await recoverField(page, "code").fill(code);
  await recoverField(page, "password").fill(newPassword);
  await recoverField(page, "passwordConfirm").fill(newPassword);
  await page.getByRole("button", { name: r.submit }).click();

  await expect(page).toHaveURL(/\/uz\/login\?recovered=1$/);
  await expect(page.getByText(uz.Auth.login.recovered)).toBeVisible();

  // Eski parol endi ishlamaydi, yangisi ishlaydi.
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_CREDENTIALS);
  await page.locator("#login-password").fill(newPassword);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  // Kod bir marta ishlaydi.
  await page.context().clearCookies();
  await page.goto("/uz/recover");
  await recoverField(page, "username").fill(username);
  await recoverField(page, "code").fill(code);
  await recoverField(page, "password").fill(`${newPassword}-2`);
  await recoverField(page, "passwordConfirm").fill(`${newPassword}-2`);
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_RECOVERY);
});

test("xatolar: bo'sh forma, mos kelmagan parol va noto'g'ri kod; kod qayta to'ldirilmaydi, foydalanuvchi nomi saqlanadi", async ({ page }) => {
  const username = await accounts.activeUser("errors");
  await page.goto("/uz/recover");
  await page.getByRole("button", { name: r.submit }).click();
  // Maydon xatolari ostida ko'rsatiladi; birinchi xatoli maydon fokus oladi.
  await expect(page.getByText(uz.Auth.fieldErrors.required)).toHaveCount(4);
  await expect(recoverField(page, "username")).toBeFocused();
  await expect(recoverField(page, "username")).toHaveAttribute("aria-invalid", "true");

  await recoverField(page, "username").fill(username);
  await recoverField(page, "code").fill("ABCD-EFGH-JKLM");
  await recoverField(page, "password").fill(newPassword);
  await recoverField(page, "passwordConfirm").fill("boshqa-parol-123");
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page.getByText(uz.Auth.fieldErrors.passwordConfirm.mismatch)).toBeVisible();

  // Forma xatodan keyin qayta chiziladi: foydalanuvchi nomi saqlanadi, kod va parollar qayta kiritiladi.
  await expect(recoverField(page, "username")).toHaveValue(username);
  await expect(recoverField(page, "code")).toHaveValue("");
  await recoverField(page, "code").fill("ABCD-EFGH-JKLM");
  await recoverField(page, "password").fill(newPassword);
  await recoverField(page, "passwordConfirm").fill(newPassword);
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_RECOVERY);
  await expect(recoverField(page, "username")).toHaveValue(username);
  await expect(recoverField(page, "code")).toHaveValue("");
  await expect(recoverField(page, "password")).toHaveValue("");
});

for (const scheme of ["light", "dark"] as const) {
  test(`qulaylik (${scheme}) va 360 px ekran: tiklash sahifasi, xato bilan`, async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: scheme, viewport: { width: 360, height: 780 } });
    const page = await context.newPage();
    await page.goto("/uz/recover");
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
    await page.getByRole("button", { name: r.submit }).click();
    await expect(page.getByText(uz.Auth.fieldErrors.required)).toHaveCount(4);
    await expectNoAxeViolations(page);
    await expectNoHorizontalScroll(page);
    await context.close();
  });
}

test("tiklash sahifasi barcha tillarda", async ({ page }) => {
  for (const [locale, messages] of [["ru", ru], ["en", en], ["uz-Cyrl", cyrl]] as const) {
    await page.goto(`/${locale}/recover`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Auth.recover.title })).toBeVisible();
    await expect(page.getByLabel(messages.Auth.fields.code.label, { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: messages.Auth.recover.backToLogin })).toHaveAttribute("href", `/${locale}/login`);
    await page.goto(`/${locale}/login`);
    await expect(page.getByRole("link", { name: messages.Auth.login.forgotLink })).toHaveAttribute("href", `/${locale}/recover`);
  }
});

// Email orqali tiklash: xat lokal Mailpit'ga keladi (SMTP sozlangan CI/sinov muhiti). Pochta sozlanmagan muhitda
// sahifa email yo'lini ko'rsatmaydi — bu holat ham tekshiriladi.
test("email orqali: havola so'raladi → xatdagi havola → yangi parol → token manzildan olib tashlanadi → kirish", async ({ page }) => {
  test.skip(!process.env.SMTP_HOST || !process.env.MAILPIT_URL, "SMTP (Mailpit) sozlanmagan");
  const username = await accounts.activeUser("email");
  const email = accounts.email("recover");
  await accounts.setVerifiedEmail(username, email);

  await page.goto("/uz/recover");
  await page.locator("#recover-email-identifier").fill(email.toUpperCase());
  await page.getByRole("button", { name: r.email.submit }).click();
  await expect(page.getByText(r.email.sent)).toBeVisible();

  await expect.poll(async () => (await mailsTo(email)).length).toBe(1);
  const text = await mailText((await mailsTo(email))[0]!.ID);
  expect(text).toContain(username);
  const link = /https?:\/\/[^\s]+\/uz\/recover\/email#token=[0-9a-f]{64}/.exec(text)?.[0];
  expect(link).toBeTruthy();
  const url = new URL(link!);

  await page.goto(`${url.pathname}${url.hash}`);
  await expect(page.getByRole("heading", { level: 1, name: r.link.title })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
  await page.locator("#recover-link-password").fill(newPassword);
  await page.locator("#recover-link-passwordConfirm").fill(newPassword);
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page).toHaveURL(/\/uz\/login\?recovered=1$/);

  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(newPassword);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  // Havola ikkinchi marta ishlamaydi.
  await page.context().clearCookies();
  await page.goto(`${url.pathname}${url.hash}`);
  await page.locator("#recover-link-password").fill(`${newPassword}-2`);
  await page.locator("#recover-link-passwordConfirm").fill(`${newPassword}-2`);
  await page.getByRole("button", { name: r.submit }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.RECOVERY_LINK_INVALID);
});

test("email orqali: havolasiz yoki buzuq havola bilan ochilgan sahifa — aniq xabar, forma yo'q", async ({ page }) => {
  await page.goto("/uz/recover/email");
  await expect(page.getByText(uz.Auth.errors.RECOVERY_LINK_INVALID)).toBeVisible();
  await expect(page.locator("#recover-link-password")).toHaveCount(0);
  await expectNoAxeViolations(page);
});
