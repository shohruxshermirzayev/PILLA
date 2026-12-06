import { expect, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Shisha sarlavha (asosiy navigatsiya), haqiqiy brauzerda: kompyuterda modullar sarlavhaning o'zida, faol bo'lim
 * `aria-current`, sarlavha aylantirganda ekran tepasida qoladi; profil menyusi klaviatura bilan ochiladi va Escape bilan
 * yopiladi (fokus tugmaga qaytadi); 360 px da «Menyu» paneli, gorizontal aylantirish yo'q, 4 til. Qulaylik (axe).
 */
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

test("shisha sarlavha: modullar, faol bo'lim, yopishqoqlik, profil menyusi, 360 px × 4 til", async ({ browser }) => {
  test.setTimeout(120_000);
  const N = uz.Nav;
  const username = await accounts.activeUser("nav_student");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(username)]);
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  const banner = page.getByRole("banner");
  const modules = banner.getByRole("navigation", { name: N.modulesLabel });
  await expect(modules.getByRole("link")).toHaveCount(6);
  await expect(modules.getByRole("link", { name: N.home })).toHaveAttribute("aria-current", "page");

  // Modul sahifasiga o'tish: faol belgi ko'chadi; bitta faol bo'lim.
  await modules.getByRole("link", { name: N.short.linguistics }).click();
  await expect(page).toHaveURL(/\/uz\/linguistics$/);
  await expect(modules.getByRole("link", { name: N.short.linguistics })).toHaveAttribute("aria-current", "page");
  await expect(modules.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(banner.getByRole("link", { name: N.mentor })).toBeVisible();

  // Yopishqoq: aylantirgandan keyin ham sarlavha ekran tepasida.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(async () => (await banner.boundingBox())?.y).toBe(0);
  await page.evaluate(() => window.scrollTo(0, 0));

  // Profil menyusi: klaviatura bilan ochiladi, Escape — yopiladi, fokus tugmaga qaytadi.
  const profile = banner.getByRole("button", { name: N.account, exact: true });
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await profile.focus();
  await page.keyboard.press("Enter");
  await expect(profile).toHaveAttribute("aria-expanded", "true");
  await expect(banner.getByRole("button", { name: uz.Account.signOut })).toBeVisible();
  await expect(banner.getByRole("navigation", { name: uz.Locale.label })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await expect(profile).toBeFocused();
  await expect(banner.getByRole("button", { name: uz.Account.signOut })).toBeHidden();
  await expectNoAxeViolations(page);

  // Telefon: modullar «Menyu» panelida; sahifaga o'tganda panel yopiladi.
  await page.setViewportSize({ width: 360, height: 780 });
  await expect(modules).toBeHidden();
  const menu = banner.getByRole("button", { name: N.menu, exact: true });
  await menu.click();
  const sheet = banner.getByRole("navigation", { name: N.label });
  await expect(sheet.getByRole("link")).toHaveCount(6);
  await expect(sheet.getByRole("link", { name: N.short.linguistics })).toHaveAttribute("aria-current", "page");
  await expectNoAxeViolations(page);
  await sheet.getByRole("link", { name: N.short.projects }).click();
  await expect(page).toHaveURL(/\/uz\/projects$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");

  for (const [locale, messages] of [
    ["uz", uz.Nav],
    ["uz-Cyrl", uzCyrl.Nav],
    ["ru", ru.Nav],
    ["en", en.Nav],
  ] as const) {
    await page.goto(`/${locale}/projects`);
    await expect(page.getByRole("banner").getByRole("button", { name: messages.menu, exact: true })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: messages.mentor })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }

  // Eng tor kompyuter kengligida (1024 px) eng uzun nomli tillarda ham modullar o'ng tomondagi tugmalarga tegmaydi.
  await page.setViewportSize({ width: 1024, height: 800 });
  for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
    await page.goto(`/${locale}/projects`);
    const gap = await page.evaluate(() => {
      const items = [...document.querySelectorAll("header nav li")].filter((item) => (item as HTMLElement).offsetParent);
      const lastRight = items.at(-1)!.getBoundingClientRect().right;
      return document.querySelector("header .ml-auto")!.getBoundingClientRect().left - lastRight;
    });
    expect(gap, locale).toBeGreaterThanOrEqual(16);
  }
});
