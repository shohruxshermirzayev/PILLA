import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";
import { openProfileMenu, profileButton } from "./support/header";

/**
 * Shisha sarlavha (asosiy navigatsiya) va profil, haqiqiy brauzerda:
 * - kompyuterda modullar sarlavhaning o'zida, faol bo'lim `aria-current`, aylantirganda sarlavha tepada qoladi;
 * - profil: kirgan foydalanuvchining o'z ismi, bosh harflari va roli (Talaba / Ekspert / Administrator) — bazadagi
 *   qiymatlar; ikki foydalanuvchi bir vaqtda — har biri faqat o'zinikini ko'radi; sahifa yangilanganda ham;
 * - profil menyusi: Mening profilim, Shaxsiy ma'lumotlar, Hisob sozlamalari (hisob sahifasidagi haqiqiy bo'limlar),
 *   Tizimdan chiqish; klaviatura bilan ochiladi, Escape — yopiladi, fokus qaytadi;
 * - 360 va 390 px: modullar menyu panelida, gorizontal aylantirish yo'q, 4 til; 1024 px da modullar tugmalarga tegmaydi.
 */
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function person(label: string, role: string, firstName: string, lastName: string): Promise<string> {
  const username = await accounts.activeUser(label);
  const id = await accounts.userId(username);
  await accounts.query("update public.profiles set first_name = $2, last_name = $3 where id = $1", [id, firstName, lastName]);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, $2)", [id, role]);
  return username;
}

async function signedIn(browser: Browser, username: string, width = 1440): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width, height: 900 } })).newPage();
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

test("shisha sarlavha: modullar, faol bo'lim, yopishqoqlik, profil menyusi, 360/390 px × 4 til", async ({ browser }) => {
  test.setTimeout(150_000);
  const N = uz.Nav;
  const page = await signedIn(browser, await person("nav_student", "student", "Dilnoza", "Yusupova"));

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

  // Profil: ism, rol va bosh harflar bazadan; keng ekranda ism va rol ko'rinadi.
  const profile = profileButton(page);
  await expect(profile).toHaveAccessibleName(`Dilnoza Yusupova, ${uz.Account.home.roles.student}`);
  await expect(profile.getByText("Dilnoza Yusupova")).toBeVisible();
  await expect(profile.getByText(uz.Account.home.roles.student)).toBeVisible();
  await expect(profile.getByText("DY")).toBeVisible();

  // Menyu: klaviatura bilan ochiladi, Escape — yopiladi, fokus tugmaga qaytadi.
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await profile.focus();
  await page.keyboard.press("Enter");
  await expect(profile).toHaveAttribute("aria-expanded", "true");
  for (const [key, href] of [
    ["my", "/uz/app"],
    ["personal", "/uz/app#personal"],
    ["settings", "/uz/app#security"],
  ] as const) {
    await expect(banner.getByRole("link", { name: N.profile[key], exact: true })).toHaveAttribute("href", href);
  }
  await expect(banner.getByRole("button", { name: N.profile.signOut })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.keyboard.press("Escape");
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await expect(profile).toBeFocused();
  await expect(banner.getByRole("button", { name: N.profile.signOut })).toBeHidden();

  // Har bir band haqiqiy joyga olib boradi; menyu bosilgandan keyin yopiladi.
  await openProfileMenu(page);
  await banner.getByRole("link", { name: N.profile.personal, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app#personal$/);
  await expect(page.getByRole("heading", { level: 2, name: N.profile.personal })).toBeVisible();
  await expect(page.locator("#personal").getByText("Yusupova Dilnoza")).toBeVisible();
  await expect(profile).toHaveAttribute("aria-expanded", "false");
  await openProfileMenu(page);
  await banner.getByRole("link", { name: N.profile.settings, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app#security$/);
  await expect(page.getByRole("heading", { level: 2, name: N.profile.settings })).toBeInViewport();
  await openProfileMenu(page);
  await banner.getByRole("link", { name: N.profile.my, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  // Sahifa yangilanganda ham o'sha profil.
  await page.reload();
  await expect(profile.getByText("Dilnoza Yusupova")).toBeVisible();

  // Telefon (360 va 390 px): avatar, menyu panelida profil kartasi va modullar; sahifaga o'tganda panel yopiladi.
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto("/uz/linguistics");
    await expect(modules).toBeHidden();
    await expect(profile.getByText("DY")).toBeVisible();
    await openProfileMenu(page);
    const sheet = banner.getByRole("navigation", { name: N.label });
    await expect(sheet.getByRole("link")).toHaveCount(6);
    await expect(sheet.getByRole("link", { name: N.short.linguistics })).toHaveAttribute("aria-current", "page");
    await expect(banner.getByText("@").first()).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoAxeViolations(page);
    await sheet.getByRole("link", { name: N.short.projects }).click();
    await expect(page).toHaveURL(/\/uz\/projects$/);
    await expect(profile).toHaveAttribute("aria-expanded", "false");
  }

  for (const [locale, messages] of [
    ["uz", uz],
    ["uz-Cyrl", uzCyrl],
    ["ru", ru],
    ["en", en],
  ] as const) {
    await page.goto(`/${locale}/projects`);
    await expect(profileButton(page)).toHaveAccessibleName(`Dilnoza Yusupova, ${messages.Account.home.roles.student}`);
    await expect(page.getByRole("banner").getByRole("link", { name: messages.Nav.mentor })).toBeVisible();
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

test("profil: Ekspert va Administrator o'z ismi va rolini ko'radi; bir vaqtdagi ikki seans aralashmaydi", async ({ browser }) => {
  test.setTimeout(90_000);
  const roles = uz.Account.home.roles;
  const expert = await signedIn(browser, await person("nav_expert", "expert", "Bahrom", "Toshmatov"));
  const admin = await signedIn(browser, await person("nav_admin", "admin", "Malika", "Rahimova"));

  await expect(profileButton(expert)).toHaveAccessibleName(`Bahrom Toshmatov, ${roles.expert}`);
  await expect(profileButton(admin)).toHaveAccessibleName(`Malika Rahimova, ${roles.admin}`);
  await expect(profileButton(expert).getByText("BT")).toBeVisible();
  await expect(profileButton(admin).getByText("MR")).toBeVisible();

  // Ikkinchi seans ochilgandan keyin birinchisi yangilansa ham — faqat o'z ismi.
  await expert.reload();
  await expect(profileButton(expert)).toHaveAccessibleName(`Bahrom Toshmatov, ${roles.expert}`);
  await expect(expert.getByRole("banner").getByText("Malika")).toHaveCount(0);
  await admin.goto("/uz/projects");
  await expect(admin.getByRole("banner").getByText("Bahrom")).toHaveCount(0);

  // Tizimdan chiqish: kirish sahifasiga, profil yo'q.
  await openProfileMenu(admin);
  await admin.getByRole("banner").getByRole("button", { name: uz.Nav.profile.signOut }).click();
  await expect(admin).toHaveURL(/\/uz$/);
  await expect(admin.getByRole("banner").getByText("Malika")).toHaveCount(0);
});
