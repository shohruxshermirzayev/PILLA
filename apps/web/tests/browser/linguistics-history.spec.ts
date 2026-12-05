import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * L-1 tahrirlar tarixi (supabase/migrations/20261208130000_linguistic_revisions.sql) — haqiqiy brauzerda: biriktirilgan
 * Expert qoralama yozadi va «ko'rib chiqdim» deydi; Admin matnni tahrirlaydi — tarixda oldingi versiyaning to'liq matni,
 * kim yozgani, ekspert ko'rgani va o'zgargan maydonlar. Talaba boshqaruvga kirmaydi. Qoralama o'chirilsa tarix ham o'chadi.
 * Kontent sun'iy sinov matni (FAQAT-SINOV).
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const f = L.form;
const H = L.history;
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/uz/login");
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

test("Expert yozadi va ko'radi, Admin tahrirlaydi — tarixda eski matn, muallif, ekspert belgisi va o'zgargan maydonlar", async ({ browser }) => {
  test.setTimeout(150_000);
  const adminName = await accounts.admin();
  const expertName = await accounts.activeUser("lh_expert");
  const studentName = await accounts.activeUser("lh_student");
  const expertId = await accounts.userId(expertName);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [expertId]);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(studentName)]);
  await accounts.query("update public.profiles set last_name = 'Karimova', first_name = 'Nodira' where id = $1", [expertId]);
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  await accounts.query("insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'linguistic_knowledge', $3)", [
    expertId,
    institution!.id,
    await accounts.userId(adminName),
  ]);

  const title = `FAQAT-SINOV: so'z turkumlari ${accounts.suffix}`;
  const firstBody = "FAQAT-SINOV birinchi matn: mustaqil so'z turkumlari.";
  const secondBody = "FAQAT-SINOV ikkinchi matn: mustaqil va yordamchi so'z turkumlari.";

  // --- Expert qoralama yozadi: tarix bo'sh; «ko'rib chiqdim» ---
  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/linguistics/manage/lectures/new");
  await expert.getByLabel(f.section, { exact: true }).selectOption("morphology");
  await expert.getByLabel(f.title, { exact: true }).fill(title);
  await expert.getByLabel(f.body, { exact: true }).fill(firstBody);
  await expert.getByRole("button", { name: f.save }).click();
  await expect(expert).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  const editorUrl = expert.url().replace(/\?created=1$/, "");
  const history = expert.getByRole("region", { name: H.title });
  await expect(history.getByText(H.empty)).toBeVisible();
  await expert.getByRole("button", { name: L.expertReview.mark }).click();
  await expect(expert.getByText(L.expertReview.doneByYou.split("{")[0]!.trim(), { exact: false })).toBeVisible();

  // --- Admin matnni tahrirlaydi ---
  const admin = await signedIn(browser, adminName);
  await admin.goto(editorUrl);
  await admin.getByLabel(f.body, { exact: true }).fill(secondBody);
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin.getByText(f.saved)).toBeVisible();
  await admin.reload();
  const adminHistory = admin.getByRole("region", { name: H.title });
  const revisions = adminHistory.getByTestId("revision");
  await expect(revisions).toHaveCount(1);
  await revisions.first().locator("summary").click();
  await expect(revisions.first()).toContainText("Karimova Nodira");
  await expect(revisions.first()).toContainText(firstBody);
  await expect(revisions.first()).not.toContainText(secondBody);
  await expect(revisions.first()).toContainText(H.changed.replace("{fields}", f.body));
  await expect(revisions.first()).toContainText(H.expertReviewed.split(":")[0]!);
  await expectNoAxeViolations(admin);

  // Telefon ekrani: uzun matn gorizontal aylantirmaydi.
  await admin.setViewportSize({ width: 360, height: 800 });
  await expectNoHorizontalScroll(admin);

  // Expert ham tarixni ko'radi; tahrirdan keyin joriy versiyada belgi o'chgan.
  await expert.goto(editorUrl);
  await expect(expert.getByRole("region", { name: H.title }).getByTestId("revision")).toHaveCount(1);
  await expect(expert.getByText(L.expertReview.notYet)).toBeVisible();

  // --- Talaba boshqaruv sahifasini ko'rmaydi ---
  const student = await signedIn(browser, studentName);
  await student.goto(editorUrl);
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await expect(student.getByText(firstBody)).toHaveCount(0);

  // --- Nashr qilinmagan qoralama o'chiriladi — tarix ham ---
  const lectureId = editorUrl.split("/").pop()!;
  await expert.getByRole("button", { name: f.delete }).click();
  await expect(expert).toHaveURL(/\/uz\/linguistics\/manage\?deleted=1$/);
  expect(await accounts.query("select 1 from public.lg_revisions where entity_id = $1", [lectureId])).toEqual([]);
});
