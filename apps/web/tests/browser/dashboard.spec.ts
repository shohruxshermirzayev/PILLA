import { expect, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import cyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * Bosh sahifa: «Keyingi qadamlar» (faqat `my_progress()` sonlaridan) va «So'nggi faollik» (eng yangi bildirishnomalar,
 * o'qilmaganlar soni) — haqiqiy brauzerda, 4 tilda, 360 px va axe bilan.
 */
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signIn(page: import("@playwright/test").Page, username: string) {
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

test("bildirishnomalar va keyingi qadamlar haqiqiy ma'lumotdan; bo'sh holat; 4 til, 360 px, axe", async ({ page }) => {
  const username = await accounts.activeUser("dash");
  const id = await accounts.userId(username);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);

  // Bildirishnomasiz: bo'sh holat matni.
  await signIn(page, username);
  const activity = page.getByRole("region", { name: uz.Account.home.today.activity.title });
  await expect(activity.getByText(uz.Account.home.today.activity.empty)).toBeVisible();
  await expect(page.getByRole("region", { name: uz.Account.home.today.steps.title })).toBeVisible();

  // Ikki bildirishnoma: biri o'qilgan, biri yangi (eng yangisi birinchi).
  await accounts.query(
    `insert into public.notifications (recipient_id, kind, metadata, created_at, read_at)
     values ($1, 'registration.approved', '{}', now() - interval '1 hour', now()),
            ($1, 'practice.accepted', '{"item": "entry"}', now(), null)`,
    [id],
  );
  await page.reload();
  const accepted = uz.Notifications.kinds.practice_accepted.replace("{item}", uz.Notifications.items.entry);
  const items = activity.getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText(accepted);
  await expect(items.nth(1)).toContainText(uz.Notifications.kinds.registration_approved);
  await expect(activity.getByText(uz.Notifications.unreadCount.replace("{count}", "1"))).toBeVisible();
  await expectNoAxeViolations(page);

  // Keyingi qadam havolasi modulga olib boradi (talaba uchun loyiha yo'q — «loyiha boshlang»).
  const steps = page.getByRole("region", { name: uz.Account.home.today.steps.title });
  await expect(steps.getByRole("link", { name: uz.Account.home.today.steps.projectsStart })).toHaveAttribute("href", "/uz/projects");

  await page.setViewportSize({ width: 360, height: 800 });
  await expectNoHorizontalScroll(page);

  for (const [locale, messages] of [
    ["uz-Cyrl", cyrl],
    ["ru", ru],
    ["en", en],
  ] as const) {
    await page.goto(`/${locale}/app`);
    await expect(page.getByRole("heading", { level: 2, name: messages.Account.home.today.activity.title })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: messages.Account.home.today.steps.title })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
});
