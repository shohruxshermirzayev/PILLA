import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Bildirishnomalar, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase): Admin arizani tasdiqlaydi (bazadagi haqiqiy
 * funksiya, Admin seansi nomidan) — talaba sarlavhadagi qo'ng'iroqda sonni ko'radi, ro'yxatni ochadi, bildirishnomani
 * bosib tegishli sahifaga o'tadi (o'qildi belgisi qo'yiladi), «Barchasini o'qilgan deb belgilash» bilan qolganlarini
 * belgilaydi. Begona foydalanuvchi boshqaning bildirishnomasini ko'rmaydi; «Ko'proq» kursor bilan sahifalaydi.
 * Qulaylik (axe) va telefon ekrani (360 px, 4 til). Next avvalgi sahifani yashirin saqlaydi — matn bo'yicha qidiruv
 * faqat ko'rinadiganlarda. Matnlar tarjima fayllaridan.
 */
test.describe.configure({ mode: "serial" });

const N = uz.Notifications;
let accounts: TestAccounts;

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

/** Admin nomidan audit yozuvi — modul funksiyasi yozadigan ko'rinishda (bildirishnoma triggeri shundan yaratadi). */
async function auditAsAdmin(action: string, entityType: string, entityId: string, metadata: Record<string, unknown>, times = 1): Promise<void> {
  const adminId = await accounts.userId(await accounts.admin());
  await accounts.query(
    "insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata) select $1, $2, $3, $4, $5::jsonb from generate_series(1, $6::int)",
    [adminId, action, entityType, entityId, JSON.stringify(metadata), times],
  );
}

test("Admin qarori → talabaga bildirishnoma: qo'ng'iroq, ro'yxat, ochish, hammasini o'qilgan deb belgilash", async ({ browser }) => {
  test.setTimeout(240_000);
  await accounts.admin();
  // Ariza kutilayotgan hisob; Admin tasdiqlaydi (review_registration — ilova bajaradigan yo'lning o'zi).
  const studentName = await accounts.activeUser("nt_student");
  await accounts.query("update public.profiles set status = 'pending' where id = $1", [await accounts.userId(studentName)]);
  await accounts.review(studentName, "approved");
  const strangerName = await accounts.activeUser("nt_other");

  // --- Talaba: qo'ng'iroqda son (nom ko'rinadigan matndan), ro'yxat ---
  const learner = await signedIn(browser, studentName);
  const bell = learner.getByRole("link", { name: new RegExp(`^${escape(N.nav)} 1 ${escape(N.unreadSr)}$`) });
  await expect(bell).toBeVisible({ timeout: 15_000 });
  await bell.click();
  await expect(learner).toHaveURL(/\/uz\/notifications$/);
  await expect(learner.getByRole("heading", { level: 1, name: N.title })).toBeVisible();
  const main = learner.getByRole("main");
  await expect(main.getByText(fill(N.unreadCount, { count: 1 })).filter({ visible: true })).toBeVisible();
  const item = main.getByRole("button", { name: N.kinds.registration_approved });
  await expect(item).toBeVisible();
  await expect(item).toContainText(N.new);
  await expectNoAxeViolations(learner);

  // Ochish: o'qilgan deb belgilanadi va havola sahifasiga o'tadi.
  await item.click();
  await expect(learner).toHaveURL(/\/uz\/app$/);
  await learner.goto("/uz/notifications");
  await expect(main.getByRole("button", { name: N.kinds.registration_approved })).not.toContainText(N.new);
  await expect(main.getByRole("button", { name: N.markAll })).toHaveCount(0);
  await expect(learner.getByRole("link", { name: N.nav, exact: true })).toBeVisible();

  // --- Yana ikkita (loyihaga taklif): son, «Barchasini o'qilgan deb belgilash» ---
  await auditAsAdmin("projects.member_invited", "project", "0190f2a0-1234-7abc-8def-0123456789ab", { user_id: await accounts.userId(studentName) }, 2);
  await learner.reload();
  await expect(main.getByText(fill(N.unreadCount, { count: 2 })).filter({ visible: true })).toBeVisible();
  await expect(main.getByRole("button", { name: N.kinds.projects_invited })).toHaveCount(2);
  await expect(learner.getByRole("link", { name: new RegExp(`^${escape(N.nav)} 2 ${escape(N.unreadSr)}$`) })).toBeVisible();
  await main.getByRole("button", { name: N.markAll }).click();
  await expect(learner).toHaveURL(/\/uz\/notifications\?read=1$/);
  await expect(main.getByRole("status").filter({ hasText: N.markedAll })).toBeVisible();
  await expect(main.getByText(N.new, { exact: true }).filter({ visible: true })).toHaveCount(0);
  // Sahifa aniq sonni qo'ng'iroqqa beradi: kesh kutilmaydi.
  await expect(learner.getByRole("link", { name: N.nav, exact: true })).toBeVisible();
  await expectNoAxeViolations(learner);

  // --- Begona foydalanuvchi: bo'sh holat; ko'p bildirishnoma — «Ko'proq» (kursor) ---
  const stranger = await signedIn(browser, strangerName);
  await stranger.goto("/uz/notifications");
  await expect(stranger.getByRole("main").getByText(N.empty).filter({ visible: true })).toBeVisible();
  await expect(stranger.getByRole("main").getByRole("button", { name: N.kinds.registration_approved })).toHaveCount(0);

  await auditAsAdmin("projects.member_invited", "project", "0190f2a0-1234-7abc-8def-0123456789ab", { user_id: await accounts.userId(strangerName) }, 31);
  await stranger.reload();
  const strangerMain = stranger.getByRole("main");
  await expect(strangerMain.getByRole("button", { name: N.kinds.projects_invited })).toHaveCount(30);
  await strangerMain.getByRole("link", { name: N.more, exact: true }).click();
  await expect(stranger).toHaveURL(/\/uz\/notifications\?before=[0-9a-f-]{36}$/);
  await expect(strangerMain.getByRole("button", { name: N.kinds.projects_invited })).toHaveCount(1);
  await expect(strangerMain.getByRole("link", { name: N.more, exact: true })).toHaveCount(0);
  await strangerMain.getByRole("link", { name: N.newest, exact: true }).click();
  await expect(stranger).toHaveURL(/\/uz\/notifications$/);

  // --- Telefon ekrani: 360 px, 4 til (qo'ng'iroq faqat belgi va son bilan) ---
  const locales = [
    ["uz", uz.Notifications],
    ["uz-Cyrl", uzCyrl.Notifications],
    ["ru", ru.Notifications],
    ["en", en.Notifications],
  ] as const;
  for (const page of [learner, stranger]) await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of locales) {
    for (const page of [learner, stranger]) {
      await page.goto(`/${locale}/notifications`);
      await expect(page.getByRole("heading", { level: 1, name: messages.title })).toBeVisible();
      await expect(page.getByRole("link", { name: new RegExp(`^${escape(messages.nav)}`) })).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  }
  await expectNoAxeViolations(stranger);
});
