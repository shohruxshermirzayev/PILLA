import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Statistika va analitika markazi (D-75), haqiqiy brauzerda va haqiqiy bazada. Shu test yaratgan talabalar faqat ularga
 * xos fakultet nomi bilan ajratiladi, shuning uchun sahifadagi raqamlar SQL bilan aniq solishtiriladi: jami, davrda
 * qo'shilgan, kurs bo'yicha taqsimot. Admin bitta hisobni «sinov» deb belgilaydi — u statistikadan chiqadi, audit
 * jurnaliga yoziladi. Filtrlar formasi, taqdimot rejimi, chop etish hisoboti, CSV va Excel eksporti shu tanlovni saqlaydi.
 * Talaba bo'limni ham, eksportni ham ocha olmaydi (404). Qulaylik (axe) va 360 px ekran.
 */
test.describe.configure({ mode: "serial" });

const A = uz.Admin;
const T = A.analytics;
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
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

/** Katta raqam (jami foydalanuvchilar) — faqat raqamning o'zi. */
const totalValue = (page: Page) => page.getByTestId("kpi-total").filter({ visible: true }).locator("p").nth(1);
/** KPI plitkasi qiymati yorlig'i bo'yicha. */
const tile = (page: Page, label: string) =>
  page.locator("dl > div").filter({ visible: true }).filter({ has: page.getByText(label, { exact: true }) }).locator("dd").first();

test("Admin: analitika markazi — haqiqiy raqamlar, sinov hisobi, filtrlar, taqdimot, hisobot va eksport", async ({ browser }) => {
  test.setTimeout(240_000);
  const faculty = `Analitika fakulteti ${accounts.suffix}`;
  const adminName = await accounts.admin();
  const names = [await accounts.activeUser("an_a"), await accounts.activeUser("an_b"), await accounts.activeUser("an_c")];
  const ids: string[] = [];
  for (const name of names) ids.push(await accounts.userId(name));
  // Ikki talaba 2-kursda, bittasi 3-kursda; hammasi kunduzgi, bitta (faqat shu testga xos) fakultetda.
  await accounts.query(
    "update public.profiles set faculty_name = $2, specialization_name = 'Ona tili va adabiyoti', study_form = 'full_time', course_year = case when id = $3 then 3 else 2 end where id = any($1::uuid[])",
    [ids, faculty, ids[2]],
  );
  await accounts.query("insert into public.user_roles (user_id, role_code) select unnest($1::uuid[]), 'student'", [ids]);

  const admin = await signedIn(browser, adminName);
  const scoped = `/uz/admin/overview?period=7d&faculty=${encodeURIComponent(faculty)}`;

  // --- Raqamlar bazadagi bilan bir xil ---
  await admin.goto(scoped);
  await expect(admin.getByRole("heading", { level: 1, name: A.overview.title })).toBeVisible();
  const [expected] = await accounts.query<{ total: string; today: string }>(
    `select count(*)::text as total,
            count(*) filter (where (created_at at time zone 'Asia/Tashkent')::date = (now() at time zone 'Asia/Tashkent')::date)::text as today
       from public.profiles where faculty_name = $1 and not is_test_account and deleted_at is null and status not in ('rejected', 'deleted')`,
    [faculty],
  );
  expect(expected).toEqual({ total: "3", today: "3" });
  await expect(totalValue(admin)).toHaveText("3");
  await expect(tile(admin, T.kpi.newInPeriod)).toHaveText("3");
  await expect(tile(admin, T.kpi.newToday)).toHaveText("3");
  // Faol + nofaol = jami (bitta hisob ikki marta sanalmaydi).
  const active = Number(await tile(admin, T.kpi.activeInPeriod).textContent());
  const inactive = Number(await tile(admin, T.kpi.inactiveInPeriod).textContent());
  expect(active + inactive).toBe(3);
  // Kurs bo'yicha taqsimot (jadval ko'rinishida aniq sonlar).
  const distribution = admin.getByRole("region", { name: T.charts.distribution, exact: true });
  await expect(distribution.getByText(T.distribution.courseLabel.replace("{course}", "2"), { exact: true }).first()).toBeVisible();
  await expect(distribution).not.toContainText(/br_an_|Karimova|Aziza/); // shaxsiy ma'lumot chiqmaydi
  await expect(admin.getByTestId("analytics-period")).toContainText(T.buckets.day);
  await expectNoAxeViolations(admin);

  // --- Sinov hisobi: Admin belgilaydi, statistika va audit ---
  await admin.goto(`/uz/admin/users?q=${names[0]}`);
  const row = admin.getByRole("listitem").filter({ hasText: names[0]! });
  await row.getByRole("button", { name: new RegExp(`^${A.users.markTest}`) }).click();
  await expect(row.getByTestId("test-account-badge")).toHaveText(A.users.testBadge);
  await expect(row.getByRole("button", { name: new RegExp(`^${A.users.unmarkTest}`) })).toBeVisible();
  const [mark] = await accounts.query<{ test: boolean; audited: string }>(
    "select p.is_test_account as test, (select count(*)::text from public.audit_logs a where a.action = 'users.marked_test' and a.entity_id = p.id::text) as audited from public.profiles p where p.id = $1",
    [ids[0]],
  );
  expect(mark).toEqual({ test: true, audited: "1" });

  await admin.goto(scoped);
  await expect(totalValue(admin)).toHaveText("2");
  const [excluded] = await accounts.query<{ n: string }>("select count(*)::text as n from public.profiles where is_test_account and deleted_at is null");
  await expect(admin.getByTestId("analytics-source")).toContainText(T.sourceLine.split("{excluded}")[0]!);
  // «…(chiqarilgan sinov hisoblari: N)» — bazadagi sinov hisoblari soni bilan bir xil.
  await expect(admin.getByTestId("analytics-source")).toContainText(`${T.sourceLine.split("{excluded}")[0]!.slice(-30)}${excluded!.n})`);

  // --- Filtrlar formasi: fakultet ro'yxatdan (bazadagi qiymatlar), kurs va ta'lim shakli ---
  await admin.goto("/uz/admin/overview?period=30d");
  const form = admin.getByRole("search", { name: T.filters.label });
  await form.getByLabel(T.filters.faculty, { exact: true }).selectOption({ label: faculty });
  await form.getByLabel(T.filters.course, { exact: true }).selectOption("3");
  await form.getByLabel(T.filters.studyForm, { exact: true }).selectOption("full_time");
  await form.getByRole("button", { name: T.filters.apply }).click();
  await expect(admin).toHaveURL(/course=3/);
  await expect(totalValue(admin)).toHaveText("1");
  await expect(admin.getByTestId("analytics-period")).toBeVisible();

  // Noto'g'ri davr (boshlanish tugashdan keyin) jim 30 kunga qaytadi — sahifa ochiladi.
  await admin.goto(`/uz/admin/overview?period=custom&from=2026-05-01&to=2026-01-01&faculty=${encodeURIComponent(faculty)}`);
  await expect(admin.getByLabel(T.filters.period, { exact: true })).toHaveValue("30d");
  await expect(totalValue(admin)).toHaveText("2");

  // --- Taqdimot rejimi: shu tanlov, katta raqamlar, manba ---
  await admin.goto(scoped);
  await admin.getByRole("link", { name: T.actions.present }).click();
  const dialog = admin.getByRole("dialog", { name: T.present.heading });
  await expect(dialog).toBeVisible();
  await expect(totalValue(admin)).toHaveText("2");
  await expect(admin.getByTestId("present-period")).toContainText(T.buckets.day);
  await expect(admin.getByTestId("present-source")).toContainText(faculty);
  await expectNoAxeViolations(admin);
  await dialog.getByRole("link", { name: T.present.exit }).click();
  await expect(admin).toHaveURL(/\/uz\/admin\/overview\?period=7d&faculty=/);

  // --- Chop etish hisoboti: hosil qilingan sana, davr, filtrlar, ko'rsatkichlar jadvali ---
  await admin.getByRole("link", { name: T.actions.report }).click();
  await expect(admin.getByRole("heading", { level: 1, name: T.report.heading })).toBeVisible();
  await expect(admin.getByTestId("report-generated")).not.toBeEmpty();
  await expect(admin.getByTestId("report-period")).not.toBeEmpty();
  await expect(admin.getByRole("row", { name: new RegExp(`^${T.kpi.total}\\s+2$`) })).toBeVisible();
  await expect(admin.locator("article[data-print-root]")).toContainText(faculty);
  await expect(admin.getByRole("button", { name: T.report.print })).toBeVisible();
  await expectNoAxeViolations(admin);

  // --- Eksport: CSV va Excel (Admin seansi bilan) ---
  const search = `period=7d&faculty=${encodeURIComponent(faculty)}`;
  const csv = await admin.request.get(`/api/admin/analytics/export?format=csv&locale=uz&${search}`);
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(csv.headers()["content-disposition"]).toMatch(/^attachment; filename="pilla-analitika-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv"$/);
  const text = await csv.text();
  expect(text).toContain(`"${T.kpi.total}","2"`);
  expect(text).toContain(faculty);
  expect(text).not.toMatch(/br_an_|Karimova/);
  const xlsx = await admin.request.get(`/api/admin/analytics/export?format=xlsx&locale=uz&${search}`);
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-type"]).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const body = await xlsx.body();
  expect(body.subarray(0, 2).toString()).toBe("PK");
  expect(body.includes(Buffer.from("xl/worksheets/sheet5.xml"))).toBe(true);
  expect((await admin.request.get(`/api/admin/analytics/export?format=pdf&${search}`)).status()).toBe(400);

  // --- Telefon ekrani ---
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.goto(scoped);
  await expect(totalValue(admin)).toHaveText("2");
  await expectNoHorizontalScroll(admin);

  // --- Talaba: bo'lim ham, eksport ham yo'q ---
  const student = await signedIn(browser, names[1]!);
  for (const path of ["/uz/admin/overview", "/uz/admin/overview/present", "/uz/admin/overview/report"]) {
    await student.goto(path);
    await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  }
  expect((await student.request.get(`/api/admin/analytics/export?format=csv&${search}`)).status()).toBe(404);
  // Kirmagan foydalanuvchi.
  expect((await (await browser.newContext()).request.get(`${new URL(admin.url()).origin}/api/admin/analytics/export?format=csv`)).status()).toBe(401);
});
