import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Admin konsoli, haqiqiy brauzerda: statistika markazi (sonlar, grafiklar va jadval ko'rinishi), muassasalar ma'lumotnomasi (qo'shish,
 * takroriy nom rad etiladi, tahrirlash, arxivlash va qaytarish) va audit jurnali (shu amallar filtr bilan ko'rinadi).
 * Talaba Admin sahifalarini ocha olmaydi. Qulaylik (axe) va telefon ekrani (360 px, 4 til).
 */
test.describe.configure({ mode: "serial" });

const A = uz.Admin;
let accounts: TestAccounts;
const created: string[] = [];

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  // Sinov muassasalari: ma'lumotnomada o'chirish funksiyasi yo'q — sinov bazasidan to'g'ridan-to'g'ri olib tashlanadi.
  if (created.length > 0) await accounts?.query("delete from public.institutions where name->>'uz' = any($1)", [created]);
  await accounts?.cleanup();
});

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

test("Admin: umumiy ko'rinish, muassasalar va audit jurnali", async ({ browser }) => {
  test.setTimeout(180_000);
  const adminName = await accounts.admin();
  const studentName = await accounts.activeUser("ac_student");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(studentName)]);
  const name = `Sinov universiteti ${accounts.suffix}`;
  const renamed = `${name} (yangi nom)`;
  created.push(name, renamed);

  const admin = await signedIn(browser, adminName);

  // --- Umumiy ko'rinish ---
  await admin.goto("/uz/admin/overview");
  await expect(admin.getByRole("heading", { level: 1, name: A.overview.title })).toBeVisible();
  // Statistika markazi: jami foydalanuvchilar raqami, davr va manba qatori (sinov hisoblari hisobga olinmaydi).
  await expect(admin.getByTestId("kpi-total")).toContainText(A.analytics.kpi.total);
  await expect(admin.getByTestId("kpi-total")).toContainText(/\d/);
  await expect(admin.getByTestId("analytics-source")).toContainText(A.analytics.sourceLine.split("{excluded}")[0]!);
  await expect(admin.getByRole("heading", { level: 3, name: A.overview.modules.practice })).toBeVisible();
  await expect(admin.getByRole("heading", { level: 3, name: A.overview.modules.chat })).toBeVisible();
  // AI xizmati holati: sinov muhitida ulanmagan — buni ochiq aytadi.
  await expect(admin.getByRole("heading", { level: 2, name: A.overview.ai.title })).toBeVisible();
  await expect(admin.getByText(A.overview.ai.states.not_configured)).toBeVisible();
  const registrations = admin.getByRole("region", { name: A.analytics.charts.registrations, exact: true });
  await registrations.getByText(A.analytics.table, { exact: true }).click();
  await expect(registrations.getByRole("columnheader", { name: A.analytics.series.new })).toBeVisible();
  await expect(admin.getByRole("navigation", { name: A.nav.label }).getByRole("link", { name: A.nav.overview })).toHaveAttribute("aria-current", "page");
  await expectNoAxeViolations(admin);

  // --- Muassasalar: qo'shish, takroriy nom, tahrirlash, arxivlash, qaytarish ---
  await admin.getByRole("navigation", { name: A.nav.label }).getByRole("link", { name: A.nav.institutions }).click();
  await expect(admin.getByRole("heading", { level: 1, name: A.institutions.title })).toBeVisible();
  const createForm = admin.getByRole("form", { name: A.institutions.new });
  await createForm.getByLabel(A.institutions.fields.uz, { exact: true }).fill(name);
  await createForm.getByLabel(A.institutions.fields.ru, { exact: true }).fill(`Тестовый университет ${accounts.suffix}`);
  await createForm.getByRole("button", { name: A.institutions.create }).click();
  await expect(createForm.getByRole("status")).toHaveText(A.institutions.created);
  const row = admin.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();

  await createForm.getByLabel(A.institutions.fields.uz, { exact: true }).fill(name);
  await createForm.getByRole("button", { name: A.institutions.create }).click();
  await expect(createForm.getByRole("alert")).toHaveText(A.institutions.errors.taken);

  await row.getByText(A.institutions.edit, { exact: true }).click();
  const editForm = admin.getByRole("form", { name: `${A.institutions.edit}: ${name}` });
  await editForm.getByLabel(A.institutions.fields.uz, { exact: true }).fill(renamed);
  await editForm.getByRole("button", { name: A.institutions.save }).click();
  const renamedRow = admin.getByRole("listitem").filter({ hasText: renamed });
  await expect(renamedRow).toBeVisible();

  await renamedRow.getByRole("button", { name: `${A.institutions.archive}: ${renamed}` }).click();
  await expect(renamedRow.getByText(A.institutions.archived, { exact: true })).toBeVisible();
  // Arxivdagi muassasa ro'yxatdan o'tish formasida ko'rinmaydi.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/uz/register");
  await expect(visitor.getByRole("option", { name: renamed })).toHaveCount(0);
  await renamedRow.getByRole("button", { name: `${A.institutions.restore}: ${renamed}` }).click();
  await expect(renamedRow.getByText(A.institutions.archived, { exact: true })).toHaveCount(0);
  await expectNoAxeViolations(admin);

  // --- Audit jurnali: shu amallar filtr bilan ---
  await admin.goto("/uz/admin/audit?action=institutions.");
  await expect(admin.getByRole("heading", { level: 1, name: A.audit.title })).toBeVisible();
  const entries = admin.getByRole("listitem");
  await expect(entries.filter({ hasText: "institutions.created" }).first()).toContainText(`(${adminName})`);
  await expect(entries.filter({ hasText: "institutions.updated" }).first()).toBeVisible();
  await expect(entries.filter({ hasText: "institutions.archived" }).first()).toBeVisible();
  await admin.getByLabel(A.audit.filter, { exact: true }).fill("bunday.amal.yoq");
  await admin.getByRole("button", { name: A.audit.apply }).click();
  await expect(admin.getByText(A.audit.empty)).toBeVisible();
  await expectNoAxeViolations(admin);

  // --- Talaba Admin sahifalarini ocha olmaydi ---
  const student = await signedIn(browser, studentName);
  for (const path of ["/uz/admin/overview", "/uz/admin/institutions", "/uz/admin/audit"]) {
    await student.goto(path);
    await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  }

  // --- Telefon ekrani: 360 px, 4 til ---
  await admin.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [
    ["uz", uz.Admin],
    ["uz-Cyrl", uzCyrl.Admin],
    ["ru", ru.Admin],
    ["en", en.Admin],
  ] as const) {
    for (const [path, title] of [
      ["/admin/overview", messages.overview.title],
      ["/admin/institutions", messages.institutions.title],
      ["/admin/audit", messages.audit.title],
    ] as const) {
      await admin.goto(`/${locale}${path}`);
      await expect(admin.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expectNoHorizontalScroll(admin);
    }
  }
});

test("Admin foydalanuvchilar: kurs, ta'lim shakli va guruh bo'yicha filtr; sahifalash filtrni saqlaydi", async ({ browser }) => {
  test.setTimeout(120_000);
  const adminName = await accounts.admin();
  const group = `F-${accounts.suffix}`.slice(0, 20);
  const first = await accounts.activeUser("ac_filter_a");
  const second = await accounts.activeUser("ac_filter_b");
  await accounts.query("update public.profiles set course_year = 2, study_form = 'evening', group_name = $2 where id = $1", [await accounts.userId(first), group]);
  await accounts.query("update public.profiles set course_year = 3, study_form = 'full_time', group_name = $2 where id = $1", [await accounts.userId(second), group]);

  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/admin/users");
  await admin.getByLabel(A.users.group, { exact: true }).fill(group.toLowerCase());
  await admin.getByRole("button", { name: A.users.apply }).click();
  await expect(admin).toHaveURL(/group=/);
  const list = admin.getByRole("main").getByRole("listitem").filter({ has: admin.getByRole("heading", { level: 2 }) });
  await expect(list).toHaveCount(2);

  await admin.getByLabel(A.users.course, { exact: true }).selectOption("2");
  await admin.getByRole("button", { name: A.users.apply }).click();
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText(first);
  await expect(admin.getByLabel(A.users.course, { exact: true })).toHaveValue("2");

  await admin.getByLabel(A.users.course, { exact: true }).selectOption("");
  await admin.getByLabel(A.users.studyForm, { exact: true }).selectOption("full_time");
  await admin.getByRole("button", { name: A.users.apply }).click();
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText(second);
  await expectNoAxeViolations(admin);

  await admin.setViewportSize({ width: 360, height: 780 });
  await expectNoHorizontalScroll(admin);
});
