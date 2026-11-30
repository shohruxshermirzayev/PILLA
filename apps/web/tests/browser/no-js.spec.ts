import { expect, test } from "@playwright/test";
import uz from "../../messages/uz.json";

/** JavaScript'siz (yoki skript hali yuklanmagan paytda) formalar ishlaydi: server javobida xato ko'rinadi. */
test.use({ javaScriptEnabled: false });

test("kirish formasi JavaScript'siz: noto'g'ri parol xabari ko'rinadi", async ({ page }) => {
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill("kimdir_yoq");
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill("Kitob-daftar-7");
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_CREDENTIALS);
});

test("ro'yxatdan o'tish formasi JavaScript'siz: bo'sh forma xatolari ko'rinadi", async ({ page }) => {
  await page.goto("/uz/register");
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page.locator("form [role=alert]")).toContainText(uz.Auth.errors.INVALID_INPUT);
});
