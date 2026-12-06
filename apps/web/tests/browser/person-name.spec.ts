import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoHorizontalScroll } from "./support/axe";
import { openProfileMenu, profileButton } from "./support/header";

/**
 * «Mahliyo» ismining interfeys tiliga mos ko'rinishi (faqat ko'rsatish): uz — Mahliyo, ru — Махлиё, en — Makhliyo
 * (uz-Cyrl — Маҳлиё). Sarlavha profili, hisob sahifasi (salomlashuv, shaxsiy ma'lumotlar), Admin foydalanuvchilar
 * ro'yxati, murojaatlar (chat) ro'yxati va suhbat, loyiha boshqaruvchisi sahifasi. Bazadagi ism va login o'zgarmaydi.
 */
test.describe.configure({ mode: "serial" });

const LOCALES = [
  { path: "uz", messages: uz, name: "Mahliyo" },
  { path: "ru", messages: ru, name: "Махлиё" },
  { path: "en", messages: en, name: "Makhliyo" },
  { path: "uz-Cyrl", messages: uzCyrl, name: "Маҳлиё" },
] as const;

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

test("Mahliyo: uz / ru / en (va uz-Cyrl) — sarlavha, hisob, Admin ro'yxati, murojaatlar; bazadagi ism va login o'zgarmaydi", async ({ browser }) => {
  test.setTimeout(240_000);
  const studentName = await person("pn_student", "student", "Mahliyo", "Testova");
  const adminName = await person("pn_admin", "admin", "Mahliyo", "Djaknarova");
  const subject = `Ism tekshiruvi ${accounts.suffix}`;

  // Talaba murojaat yuboradi (uz).
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/messages");
  await student.getByLabel(uz.Chat.fields.subject, { exact: true }).filter({ visible: true }).fill(subject);
  await student.getByLabel(uz.Chat.fields.body, { exact: true }).filter({ visible: true }).fill("Salom! Ism ko'rinishini tekshiryapmiz.");
  await student.getByRole("button", { name: uz.Chat.start }).click();
  await expect(student).toHaveURL(/\/uz\/messages\/[0-9a-f-]{36}$/);
  const threadPath = new URL(student.url()).pathname.replace(/^\/uz/, "");

  const admin = await signedIn(browser, adminName);
  for (const { path, messages, name } of LOCALES) {
    // Talaba: sarlavha (tugma nomi va menyu kartasi), salomlashuv, shaxsiy ma'lumotlar.
    await student.goto(`/${path}/app`);
    await expect(profileButton(student)).toHaveAccessibleName(`${name} Testova, ${messages.Account.home.roles.student}`);
    await expect(student.getByRole("main").getByText(messages.Account.home.greeting.replace("{name}", name))).toBeVisible();
    await expect(student.locator("#personal")).toContainText(`Testova ${name}`);
    await expect(student.locator("#personal")).toContainText(studentName);
    await openProfileMenu(student);
    const card = student.locator(`#${await profileButton(student).getAttribute("aria-controls")}`);
    await expect(card).toContainText(`${name} Testova`);
    await expect(card).toContainText(`@${studentName}`);

    // Admin: sarlavha, foydalanuvchilar ro'yxati (ism tilda, login o'zgarmaydi), murojaatlar ro'yxati va suhbat.
    await admin.goto(`/${path}/app`);
    await expect(profileButton(admin)).toHaveAccessibleName(`${name} Djaknarova, ${messages.Account.home.roles.admin}`);
    await admin.goto(`/${path}/admin/users?q=${adminName}`);
    await expect(admin.getByRole("heading", { level: 2, name: `Djaknarova ${name}`, exact: true })).toBeVisible();
    await expect(admin.getByRole("main").getByText(adminName, { exact: true })).toBeVisible();
    await admin.goto(`/${path}/messages`);
    await expect(admin.getByRole("main").locator("li").filter({ hasText: subject })).toContainText(`Testova ${name}`);
    await admin.goto(`/${path}${threadPath}`);
    await expect(admin.getByRole("main")).toContainText(`Testova ${name}`);

    // Loyiha boshqaruvchisi sahifasi (ochiq).
    await student.goto(`/${path}/portfolio`);
    await expect(student.getByRole("heading", { level: 1 })).toContainText(name);
  }

  // Telefon (390 px): ism menyu kartasida, gorizontal aylantirish yo'q.
  const phone = await signedIn(browser, studentName, 390);
  for (const { path, messages, name } of LOCALES.slice(0, 3)) {
    await phone.goto(`/${path}/app`);
    await expect(profileButton(phone)).toHaveAccessibleName(`${name} Testova, ${messages.Account.home.roles.student}`);
    await expect(phone.getByRole("main").getByText(messages.Account.home.greeting.replace("{name}", name))).toBeVisible();
    await openProfileMenu(phone);
    await expect(phone.locator(`#${await profileButton(phone).getAttribute("aria-controls")}`)).toContainText(`${name} Testova`);
    await expectNoHorizontalScroll(phone);
  }

  // Bazada hech narsa o'zgarmagan: ism va login avvalgidek.
  const rows = await accounts.query<{ username: string; first_name: string }>(
    "select username, first_name from public.profiles where username = any($1) order by username",
    [[adminName, studentName]],
  );
  expect(rows.map((row) => row.first_name)).toEqual(["Mahliyo", "Mahliyo"]);
  expect(rows.map((row) => row.username).sort()).toEqual([adminName, studentName].sort());
});
