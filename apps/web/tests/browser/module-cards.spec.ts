import { expect, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Bosh sahifadagi P · I · L · L · A kartochkalari: butun to'rtburchak — bitta havola. Har bir kartochkaning matnsiz
 * burchaklari, harf belgisi va nomi bosilganda o'sha modul ochiladi; ichida boshqa bosiladigan element va «Ochish»
 * matni yo'q; Tab + Enter bilan ochiladi, fokus halqasi ko'rinadi; kartochkalar bir xil balandlikda; 360 px.
 */
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

const MODULES = [
  ["pedagogy", "/uz/observation"],
  ["integration", "/uz/integration"],
  ["linguistics", "/uz/linguistics"],
  ["projects", "/uz/projects"],
  ["practice", "/uz/practice"],
] as const;
const at = (path: string) => new RegExp(`${path}$`);

test("modul kartochkalari: butun yuza bosiladi, klaviatura, bir xil balandlik, 360 px", async ({ browser }) => {
  test.setTimeout(150_000);
  const username = await accounts.activeUser("cards_student");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(username)]);
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);

  const section = page.getByRole("region", { name: uz.Account.home.modulesTitle });
  const card = (code: (typeof MODULES)[number][0]) => section.getByRole("link", { name: uz.Home.modules[code].name, exact: true });

  // Tuzilish: 5 ta havola, har biri butun kartochka; ichida boshqa bosiladigan element yo'q; «Ochish» yo'q.
  await expect(section.getByRole("link")).toHaveCount(5);
  await expect(section.locator("a a, a button")).toHaveCount(0);
  await expect(section.getByText("Ochish")).toHaveCount(0);

  // Bir xil balandlik (bir qatorda).
  const heights = await section.locator("li > a").evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().height)));
  expect(new Set(heights).size, heights.join(",")).toBe(1);
  await expect(card("pedagogy")).toHaveCSS("cursor", "pointer");

  // Har bir kartochkaning matnsiz joylari (4 burchak va pastki o'rta), harf belgisi va nomi — hammasi o'sha modulga.
  for (const [code, path] of MODULES) {
    const url = at(path);
    const box = (await card(code).boundingBox())!;
    const spots: [string, number, number][] = [
      ["yuqori chap burchak", 6, 6],
      ["yuqori o'ng burchak", box.width - 6, 6],
      ["pastki chap burchak", 6, box.height - 6],
      ["pastki o'ng burchak", box.width - 6, box.height - 6],
      ["pastki o'rta", box.width / 2, box.height - 10],
    ];
    for (const [where, x, y] of spots) {
      // Nuqtada aynan shu havola (yoki uning ichidagi bezak) turibdi — ustida boshqa element yo'q.
      const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest("a")?.getAttribute("href") ?? null, [box.x + x, box.y + y]);
      expect(hit, `${code}: ${where}`).toBe(path);
      await card(code).click({ position: { x, y } });
      await expect(page, `${code}: ${where}`).toHaveURL(url);
      await page.goBack();
      await expect(page).toHaveURL(/\/uz\/app$/);
    }
    await card(code).getByText(uz.Home.modules[code].name).click();
    await expect(page).toHaveURL(url);
    await page.goBack();
    await card(code).locator("span[aria-hidden]").first().click();
    await expect(page).toHaveURL(url);
    await page.goBack();
    await expect(page).toHaveURL(/\/uz\/app$/);
  }

  // Klaviatura: Tab bilan fokus, halqa ko'rinadi, Enter — ochadi.
  await card("projects").focus();
  await expect(card("projects")).toBeFocused();
  await expect(card("projects")).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/uz\/projects$/);
  await page.goBack();
  await card("integration").focus();
  await page.keyboard.press("Tab");
  await expect(card("linguistics")).toBeFocused();
  await expectNoAxeViolations(page);

  // Telefon (360 px): kartochkalar to'liq kenglikda, gorizontal aylantirish yo'q, bosish ishlaydi.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.reload();
  await expectNoHorizontalScroll(page);
  for (const [code, path] of MODULES) {
    const url = at(path);
    const box = (await card(code).boundingBox())!;
    expect(box.height, code).toBeGreaterThanOrEqual(44);
    await card(code).click({ position: { x: box.width - 8, y: box.height - 8 } });
    await expect(page).toHaveURL(url);
    await page.goBack();
    await expect(page).toHaveURL(/\/uz\/app$/);
  }
});
