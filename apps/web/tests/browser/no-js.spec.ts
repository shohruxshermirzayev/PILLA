import { expect, test } from "@playwright/test";
import { randomBytes } from "node:crypto";
import uz from "../../messages/uz.json";
import { signupCode } from "./support/signup";

/** JavaScript'siz (yoki skript hali yuklanmagan paytda) formalar ishlaydi: server javobida xato ko'rinadi. */
test.use({ javaScriptEnabled: false });

test("kirish formasi JavaScript'siz: noto'g'ri parol xabari ko'rinadi", async ({ page }) => {
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill("kimdir_yoq");
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill("Kitob-daftar-7");
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_CREDENTIALS);
});

test("ro'yxatdan o'tish JavaScript'siz: bo'sh email xatosi, so'ng email → kod → ma'lumotlar bosqichi server javobida", async ({ page }) => {
  await page.goto("/uz/register");
  await page.getByRole("button", { name: uz.Auth.signup.email.submit }).click();
  await expect(page.locator("form [role=alert]")).toContainText(uz.Auth.errors.INVALID_INPUT);

  const email = `br-nojs-${randomBytes(4).toString("hex")}@pilla.test`;
  await page.getByLabel(uz.Auth.fields.email.label, { exact: true }).fill(email);
  await page.getByRole("button", { name: uz.Auth.signup.email.submit }).click();
  await expect(page.getByRole("heading", { name: uz.Auth.signup.code.title })).toBeVisible();
  await page.getByLabel(uz.Auth.signup.code.label, { exact: true }).fill(await signupCode(email));
  await page.getByRole("button", { name: uz.Auth.signup.code.submit }).click();
  await expect(page.getByText(uz.Auth.signup.details.verified)).toBeVisible();
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page.locator("form [role=alert]")).toContainText(uz.Auth.errors.INVALID_INPUT);
  // Hisob yaratilmaydi; sinov bazasida faqat shu manzilning ishlatilgan kod yozuvi qoladi (shaxsiy ma'lumot emas).
});

test("parolni tiklash formasi JavaScript'siz: noto'g'ri kod xabari ko'rinadi", async ({ page }) => {
  await page.goto("/uz/recover");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill("kimdir_yoq");
  await page.getByLabel(uz.Auth.fields.code.label, { exact: true }).fill("ABCD-EFGH-JKLM");
  await page.getByLabel(uz.Auth.recover.newPassword, { exact: true }).fill("Kitob-daftar-7");
  await page.getByLabel(uz.Auth.fields.passwordConfirm.label, { exact: true }).fill("Kitob-daftar-7");
  await page.getByRole("button", { name: uz.Auth.recover.submit }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_RECOVERY);
});
