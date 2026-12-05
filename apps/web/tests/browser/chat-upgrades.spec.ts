import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * Chat: o'qilganlik belgisi, qidiruv va aloqa uzilishi (supabase/migrations/20261208120000_chat_receipts_search.sql) —
 * haqiqiy brauzerda. Talaba yozadi → «Yuborildi»; Admin suhbatni ochadi → talabaning ochiq sahifasi o'zi «O'qildi» ga
 * o'tadi (qayta yuklamasdan). Qidiruv mavzu va xabar matnidan topadi; begona talaba boshqaning suhbatini qidiruvda ham
 * ko'rmaydi. Aloqa uzilsa ko'rinadigan holat chiqadi, qaytganda yo'qoladi va yozilgan matn saqlanib qoladi.
 */
test.describe.configure({ mode: "serial" });

const C = uz.Chat;
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

async function student(label: string): Promise<string> {
  const username = await accounts.activeUser(label);
  const id = await accounts.userId(username);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);
  return username;
}

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

test("o'qildi belgisi, qidiruv (mavzu va matn), begona qidiruvda ko'rmaydi, aloqa uzilishi va tiklanishi", async ({ browser }) => {
  test.setTimeout(180_000);
  const studentName = await student("cu_student");
  const strangerName = await student("cu_other");
  const adminName = await accounts.admin();
  const subject = `Kundalik shakli ${accounts.suffix}`;
  // Faqat xabar matnida bo'ladigan noyob so'z (mavzuda yo'q).
  const bodyWord = `zarafshon${accounts.suffix.replace(/[^a-z0-9]/gi, "").toLowerCase()}`;

  // --- Talaba suhbat ochadi: oxirgi o'z xabari ostida «Yuborildi» ---
  const learner = await signedIn(browser, studentName);
  await learner.goto("/uz/messages");
  await learner.getByLabel(C.fields.subject, { exact: true }).filter({ visible: true }).fill(subject);
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill(`Amaliyot ${bodyWord} maktabida o'tadi. Kundalikni qanday topshiraman?`);
  await learner.getByRole("button", { name: C.start }).click();
  await expect(learner).toHaveURL(/\/uz\/messages\/[0-9a-f-]{36}$/);
  const threadUrl = learner.url();
  await expect(learner.getByTestId("delivery")).toHaveText(C.delivery.sent);
  await expect(learner.getByTestId("delivery")).toHaveCount(1);

  // --- Admin suhbatni ochadi; talabaning ochiq sahifasi o'zi «O'qildi» ga o'tadi ---
  const admin = await signedIn(browser, adminName);
  await admin.goto(threadUrl);
  await expect(admin.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  // Admin hali javob yozmagan: uning sahifasida o'z xabari yo'q — belgi ham yo'q.
  await expect(admin.getByTestId("delivery")).toHaveCount(0);
  await expect(learner.getByTestId("delivery")).toHaveText(C.delivery.read, { timeout: 20_000 });

  // Talaba yana yozadi — yangi xabar hali o'qilmagan: «Yuborildi», belgi faqat oxirgisida.
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Yana bir savol: muhr kerakmi?");
  await learner.getByRole("button", { name: C.send, exact: true }).click();
  await expect(learner.getByText("Yana bir savol: muhr kerakmi?").filter({ visible: true })).toBeVisible();
  await expect(learner.getByTestId("delivery")).toHaveCount(1);
  await expect(learner.getByTestId("delivery")).toHaveText(C.delivery.sent);
  // Adminning ochiq sahifasi yangi xabarni oladi va o'qilgan deb belgilaydi → talabada yana «O'qildi».
  await expect(admin.getByText("Yana bir savol: muhr kerakmi?").filter({ visible: true })).toBeVisible({ timeout: 20_000 });
  await expect(learner.getByTestId("delivery")).toHaveText(C.delivery.read, { timeout: 20_000 });

  // --- Qidiruv: xabar matnidagi so'z ham, mavzu ham topadi; noma'lum so'z — bo'sh holat ---
  const search = async (page: Page, query: string) => {
    await page.goto("/uz/messages");
    await page.getByLabel(C.search, { exact: true }).filter({ visible: true }).fill(query);
    await page.getByRole("button", { name: C.searchSubmit, exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(query);
  };
  await search(admin, bodyWord);
  await expect(admin.getByRole("status").filter({ hasText: fill(C.searchResults, { query: bodyWord, count: 1 }) })).toBeVisible();
  await expect(admin.getByRole("link").filter({ hasText: subject }).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(admin);

  await search(learner, `Kundalik shakli ${accounts.suffix}`);
  await expect(learner.getByRole("link").filter({ hasText: subject }).filter({ visible: true })).toBeVisible();
  await search(learner, "mavjudbolmaganso'z");
  await expect(learner.getByText(C.searchEmpty).filter({ visible: true })).toBeVisible();
  await learner.getByRole("link", { name: C.searchClear }).click();
  await expect(learner).toHaveURL(/\/uz\/messages$/);
  await expect(learner.getByRole("link").filter({ hasText: subject }).filter({ visible: true })).toBeVisible();

  // Begona talaba boshqaning suhbatini qidiruvda ham topmaydi.
  const stranger = await signedIn(browser, strangerName);
  await search(stranger, bodyWord);
  await expect(stranger.getByText(C.searchEmpty).filter({ visible: true })).toBeVisible();
  await expect(stranger.getByText(subject).filter({ visible: true })).toHaveCount(0);

  // Telefon ekrani: qidiruv formasi gorizontal aylantirishsiz.
  await learner.setViewportSize({ width: 360, height: 800 });
  await learner.goto("/uz/messages");
  await expectNoHorizontalScroll(learner);

  // --- Aloqa uziladi: ko'rinadigan holat, yozilgan matn saqlanadi; aloqa qaytsa holat yo'qoladi ---
  await learner.goto(threadUrl);
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Bu matn aloqa uzilganda ham saqlanadi.");
  await learner.context().setOffline(true);
  const offline = learner.getByRole("status").filter({ hasText: C.offline });
  await expect(offline).toBeVisible({ timeout: 15_000 });
  await expectNoHorizontalScroll(learner);
  await learner.context().setOffline(false);
  await expect(offline).toHaveCount(0, { timeout: 15_000 });
  await expect(learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true })).toHaveValue("Bu matn aloqa uzilganda ham saqlanadi.");
});
