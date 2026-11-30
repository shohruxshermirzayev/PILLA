import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";

/**
 * Qulaylik (docs/LOCALIZATION_AND_ACCESSIBILITY.md §4): axe tekshiruvi WCAG 2.2 A va AA qoidalari bo'yicha,
 * yorug' va qorong'i mavzuda. Topilgan har bir buzilish testni yiqitadi.
 */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function audit(page: import("@playwright/test").Page) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = result.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    targets: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
  }));
  expect(summary).toEqual([]);
}

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme === "light" ? "yorug'" : "qorong'i"} mavzu`, () => {
    test.use({ colorScheme: scheme });

    test("ro'yxatdan o'tish sahifasi — bo'sh va xatolar ko'rsatilgan holatda", async ({ page }) => {
      await page.goto("/uz/register");
      await audit(page);
      await page.getByRole("button", { name: uz.Auth.register.submit }).click();
      await expect(page.locator("form [role=alert]")).toBeVisible();
      await audit(page);
    });

    test("kirish sahifasi — xato xabari bilan", async ({ page }) => {
      await page.goto("/uz/login");
      await audit(page);
      await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill("kimdir_yoq");
      await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill("Kitob-daftar-7");
      await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
      await expect(page.locator("form [role=alert]")).toBeVisible();
      await audit(page);
    });

    test("bosh sahifa", async ({ page }) => {
      await page.goto("/uz");
      await audit(page);
    });
  });
}

test("hisob sahifasi — ariza ko'rib chiqilmoqda", async ({ page }) => {
  const username = accounts.username("a11y");
  await page.goto("/uz/register");
  const f = uz.Auth.fields;
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByLabel(f.passwordConfirm.label, { exact: true }).fill(accounts.password);
  await page.getByLabel(f.lastName.label, { exact: true }).fill("Karimova");
  await page.getByLabel(f.firstName.label, { exact: true }).fill("Aziza");
  await page.getByLabel(f.patronymic.label, { exact: true }).fill("Anvar qizi");
  await page.getByLabel(f.phone.label, { exact: true }).fill(accounts.phone());
  await page.getByLabel(f.institution.label, { exact: true }).selectOption({ label: "Namangan davlat universiteti" });
  await page.getByLabel(f.facultyName.label, { exact: true }).fill("Pedagogika fakulteti");
  await page.getByLabel(f.specializationName.label, { exact: true }).fill("Boshlangʻich taʼlim");
  await page.getByLabel(f.courseYear.label, { exact: true }).selectOption("3");
  await page.getByLabel(f.groupName.label, { exact: true }).fill("BT-31");
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  await audit(page);
});
