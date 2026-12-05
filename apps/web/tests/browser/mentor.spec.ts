import { expect, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * AI mentor sahifasi, haqiqiy brauzerda. Sinov muhitida AI xizmati ulanmagan (AI_SERVICE_URL berilmagan): sahifa buni
 * ochiq aytadi, savol formasi ko'rsatilmaydi va hech narsa «tayyor» deb ko'rsatilmaydi; rasmiy baho emasligi haqidagi
 * izoh har doim bor. Bosh sahifadan havola, kirmagan foydalanuvchi — kirish sahifasiga. Qulaylik (axe), 360 px, 4 til.
 * Javob ko'rinishi (sinov rejimi belgisi, inson ko'rigi) — `tests/unit/ai-mentor.test.ts` va lokal jonli tekshiruv.
 */
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

test("AI mentor: ulanmagan holat ochiq aytiladi, izoh bor, 360 px × 4 til", async ({ browser, page }) => {
  test.setTimeout(120_000);
  const M = uz.Mentor;

  await page.goto("/uz/mentor");
  await expect(page).toHaveURL(/\/uz\/login/);

  const username = await accounts.activeUser("mentor_student");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(username)]);
  const learner = await (await browser.newContext()).newPage();
  await learner.goto("/uz/login");
  await learner.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await learner.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await learner.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(learner).toHaveURL(/\/uz\/app$/);

  await learner.getByRole("link", { name: M.dashboard.link, exact: true }).click();
  await expect(learner).toHaveURL(/\/uz\/mentor$/);
  await expect(learner.getByRole("heading", { level: 1, name: M.title })).toBeVisible();
  await expect(learner.getByText(M.disclaimer).filter({ visible: true })).toBeVisible();
  await expect(learner.getByRole("heading", { level: 2, name: M.notConfigured.title })).toBeVisible();
  await expect(learner.getByRole("button", { name: M.submit })).toHaveCount(0);
  await expectNoAxeViolations(learner);

  await learner.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [
    ["uz", uz.Mentor],
    ["uz-Cyrl", uzCyrl.Mentor],
    ["ru", ru.Mentor],
    ["en", en.Mentor],
  ] as const) {
    await learner.goto(`/${locale}/mentor`);
    await expect(learner.getByRole("heading", { level: 1, name: messages.title })).toBeVisible();
    await expect(learner.getByRole("heading", { level: 2, name: messages.notConfigured.title })).toBeVisible();
    await expectNoHorizontalScroll(learner);
  }
  await expectNoAxeViolations(learner);
});
