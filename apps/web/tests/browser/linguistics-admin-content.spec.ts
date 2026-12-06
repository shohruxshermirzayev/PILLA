import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * L-1 kontentini Admin boshqaradi (supabase/migrations/20261210100000_linguistic_admin_content.sql, D-76) — haqiqiy
 * brauzerda: Admin bo'lim qo'shadi (talabaga nashr qilingan mavzu bilan ko'rinadi), ota va kichik mavzu (talaba sahifasida
 * ichma-ich), mashqlar tartibi (talabadagi tartib o'zgaradi), «ekspert ko'rigida» (talabaga ko'rinmaydi) va nashr,
 * qoralamani ikki marta tahrirlab birinchi versiyani tiklash, yozma topshiriq qoralamasini o'chirish, chop etilgan
 * kontentni qoralamaga qaytarib bo'limni arxivlash (talabaga «topilmadi»). Talaba bo'limlar sahifasini ochmaydi.
 * Kontent sun'iy sinov matni (FAQAT-SINOV).
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const f = L.form;
const S = L.sectionsAdmin;
const H = L.history;
const fill = (template: string, values: Record<string, string | number>) => Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, String(value)), template);
// Ko'rinishni tekshirish uchun suratlar (ixtiyoriy): L1_SCREENSHOTS_DIR berilsa, shu papkaga yoziladi.
const shots = process.env.L1_SCREENSHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

let accounts: TestAccounts;
let code = "";

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  code = `br_sec_${accounts.suffix}`;
});
test.afterAll(async () => {
  // Test yaratgan kontent va bo'lim (nashr qilingan mavzuni ilova o'chirmaydi — to'g'ridan-to'g'ri SQL bilan).
  if (code) {
    await accounts?.query("delete from public.lg_exercises where section = $1", [code]);
    await accounts?.query("delete from public.lg_essay_tasks where section = $1", [code]);
    await accounts?.query("delete from public.lg_lectures where section = $1 and parent_id is not null", [code]);
    await accounts?.query("delete from public.lg_lectures where section = $1", [code]);
    await accounts?.query("delete from public.lg_sections where code = $1", [code]);
  }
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

const idOf = (page: Page) => new URL(page.url()).pathname.split("/").pop()!;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const status = (page: Page, value: keyof typeof L.manage.status) => page.getByText(L.manage.status[value], { exact: true }).filter({ visible: true });

/** Holatni o'zgartirish tugmasi (muharrir sahifasida) va natija belgisi. */
async function setStatus(page: Page, url: string, action: string, expected: keyof typeof L.manage.status) {
  await page.goto(url);
  await button(page, action).click();
  await expect(status(page, expected).first()).toBeVisible();
}

async function newLecture(page: Page, query: string, title: string, body: string): Promise<string> {
  await page.goto(`/uz/linguistics/manage/lectures/new?${query}`);
  await expect(page.getByLabel(f.section, { exact: true }).filter({ visible: true })).toHaveValue(code);
  await page.getByLabel(f.title, { exact: true }).filter({ visible: true }).fill(title);
  await page.getByLabel(f.body, { exact: true }).filter({ visible: true }).fill(body);
  await button(page, f.save).click();
  await expect(page).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  return idOf(page);
}

async function newExercise(page: Page, lectureId: string, prompt: string): Promise<string> {
  await page.goto(`/uz/linguistics/manage/exercises/new?lecture=${lectureId}`);
  await expect(page.getByRole("combobox", { name: f.lecture, exact: true })).toHaveValue(lectureId);
  await page.getByLabel(f.prompt, { exact: true }).filter({ visible: true }).fill(prompt);
  await page.getByPlaceholder(fill(f.option, { number: 1 })).filter({ visible: true }).fill("b");
  await page.getByPlaceholder(fill(f.option, { number: 2 })).filter({ visible: true }).fill("o");
  await page.getByLabel(fill(f.correctOption, { number: 2 })).filter({ visible: true }).check();
  await page.getByLabel(f.sourceType, { exact: true }).filter({ visible: true }).selectOption("expert");
  await button(page, f.save).click();
  await expect(page).toHaveURL(/\/uz\/linguistics\/manage\/exercises\/[0-9a-f-]{36}\?created=1$/);
  return idOf(page);
}

test("Admin: bo'lim, kichik mavzu, tartib, ko'rik va nashr, tarixdan tiklash, yozma topshiriqni o'chirish, arxiv", async ({ browser }) => {
  test.setTimeout(300_000);
  const adminName = await accounts.admin();
  const studentName = await accounts.activeUser("lac_student");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(studentName)]);
  const sectionName = `FAQAT-SINOV bo'limi ${accounts.suffix}`;
  const parentTitle = `FAQAT-SINOV ota mavzu ${accounts.suffix}`;
  const childTitle = `FAQAT-SINOV kichik mavzu ${accounts.suffix}`;
  const promptA = `FAQAT-SINOV birinchi savol ${accounts.suffix}`;
  const promptB = `FAQAT-SINOV ikkinchi savol ${accounts.suffix}`;

  const admin = await signedIn(browser, adminName);
  const student = await signedIn(browser, studentName);

  // --- Talaba bo'limlar sahifasini ochmaydi ---
  await student.goto("/uz/linguistics/manage/sections");
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();

  // --- Admin bo'lim qo'shadi ---
  await admin.goto("/uz/linguistics/manage");
  await admin.getByRole("link", { name: S.link, exact: true }).click();
  await expect(admin.getByRole("heading", { level: 1, name: S.title })).toBeVisible();
  await admin.getByRole("link", { name: S.new }).click();
  await expect(admin.getByRole("heading", { level: 1, name: S.new })).toBeVisible();
  await admin.getByLabel(S.form.code, { exact: true }).filter({ visible: true }).fill(code);
  await admin.getByLabel(`${S.languages.uz} (${S.form.required})`).filter({ visible: true }).fill(sectionName);
  await admin.getByLabel(S.languages.ru, { exact: true }).filter({ visible: true }).first().fill(`FAQAT-SINOV раздел ${accounts.suffix}`);
  await admin.locator('textarea[name="description_uz"]').fill("FAQAT-SINOV: bo'lim tavsifi.");
  await button(admin, S.form.create).click();
  await expect(admin).toHaveURL(new RegExp(`/uz/linguistics/manage/sections\\?saved=${code}$`));
  await expect(admin.getByText(S.saved).filter({ visible: true })).toBeVisible();
  const row = admin.getByRole("listitem").filter({ has: admin.getByRole("heading", { name: sectionName }) });
  await expect(row).toContainText(code);
  await expect(row).toContainText(S.status.active);
  // Bo'sh bo'lim: o'chirish tugmasi bor; oxirgi bo'lim — pastga surib bo'lmaydi.
  await expect(row.getByRole("button", { name: fill(S.deleteNamed, { title: sectionName }) })).toBeVisible();
  await expect(row.getByRole("button", { name: fill(L.reorder.down, { title: sectionName }) })).toBeDisabled();
  await expectNoAxeViolations(admin);

  // Takroriy kod — tushunarli xato.
  await admin.goto("/uz/linguistics/manage/sections/new");
  await admin.getByLabel(S.form.code, { exact: true }).filter({ visible: true }).fill(code);
  await admin.getByLabel(`${S.languages.uz} (${S.form.required})`).filter({ visible: true }).fill(sectionName);
  await button(admin, S.form.create).click();
  await expect(admin.getByText(S.errors.codeTaken).filter({ visible: true })).toBeVisible();

  // --- Ota va kichik mavzu (yangi bo'limda) ---
  const parentId = await newLecture(admin, `section=${code}`, parentTitle, "FAQAT-SINOV ota mavzu matni.");
  await admin.goto(`/uz/linguistics/manage/lectures/${parentId}`);
  await admin.getByRole("link", { name: f.addSubtopic }).click();
  await expect(admin.getByLabel(f.parent, { exact: true }).filter({ visible: true })).toHaveValue(parentId);
  await admin.getByLabel(f.title, { exact: true }).filter({ visible: true }).fill(childTitle);
  await admin.getByLabel(f.body, { exact: true }).filter({ visible: true }).fill("FAQAT-SINOV kichik mavzu matni.");
  await button(admin, f.save).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  const childId = idOf(admin);
  // Ota mavzuda: kichik mavzusi bor — o'zi kichik mavzu bo'la olmaydi.
  await admin.goto(`/uz/linguistics/manage/lectures/${parentId}`);
  await expect(admin.getByLabel(f.parent, { exact: true }).filter({ visible: true })).toBeDisabled();
  await expect(admin.getByText(f.parentHasChildren).filter({ visible: true })).toBeVisible();

  // --- Mavzu mashqlari ---
  const exerciseA = await newExercise(admin, parentId, promptA);
  const exerciseB = await newExercise(admin, parentId, promptB);

  // --- Ko'rik: kichik mavzu ekspertga yuboriladi — tahrirlanmaydi, talabaga ko'rinmaydi; Admin ko'rikdan nashr qiladi ---
  const childUrl = `/uz/linguistics/manage/lectures/${childId}`;
  await setStatus(admin, childUrl, f.toReview, "review");
  await expect(admin.getByText(f.reviewNote).filter({ visible: true })).toBeVisible();
  await expect(admin.getByLabel(f.title, { exact: true }).filter({ visible: true })).toBeDisabled();
  await expect(button(admin, f.toDraft)).toBeVisible();
  await expectNoAxeViolations(admin);
  await student.goto(`/uz/linguistics/lectures/${childId}`);
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await setStatus(admin, childUrl, f.publish, "published");
  for (const url of [`/uz/linguistics/manage/lectures/${parentId}`, `/uz/linguistics/manage/exercises/${exerciseA}`, `/uz/linguistics/manage/exercises/${exerciseB}`]) {
    await setStatus(admin, url, f.publish, "published");
  }

  // --- Talaba: bo'lim bosh sahifada, kichik mavzu ota mavzu ichida ---
  await student.goto("/uz/linguistics");
  await expect(student.getByRole("link", { name: fill(L.home.open, { section: sectionName }) })).toBeVisible();
  await student.goto(`/uz/linguistics/${code}`);
  await expect(student.getByRole("heading", { level: 1, name: sectionName })).toBeVisible();
  await expect(student.getByText("FAQAT-SINOV: bo'lim tavsifi.").filter({ visible: true })).toBeVisible();
  const nested = student.getByRole("list", { name: fill(L.topic.subtopics, { title: parentTitle }) });
  // Nom — oddiy sarlavha; mavzu faqat «Mavzuni ochish» tugmasi bilan ochiladi (feat/linguistics-click-targets).
  await expect(nested.getByRole("heading", { level: 4, name: childTitle })).toBeVisible();
  await expect(nested.getByRole("link", { name: fill(L.open.topicNamed, { title: childTitle }) })).toBeVisible();
  await expect(student.getByRole("heading", { level: 3, name: parentTitle })).toBeVisible();
  await expect(student.getByRole("link", { name: fill(L.open.topicNamed, { title: parentTitle }) })).toBeVisible();
  await expectNoAxeViolations(student);
  await shot(student, "student-section-desktop");
  await student.setViewportSize({ width: 360, height: 800 });
  await expectNoHorizontalScroll(student);
  await shot(student, "student-section-360");
  await student.setViewportSize({ width: 1280, height: 800 });

  // Mashqlar tartibi: avval yaratilgani birinchi.
  const exercisesRegion = student.getByRole("region", { name: L.topic.exercisesTitle });
  const order = async () => {
    const text = await exercisesRegion.innerText();
    return text.indexOf(promptA) < text.indexOf(promptB) ? "AB" : "BA";
  };
  await student.goto(`/uz/linguistics/lectures/${parentId}`);
  await expect(exercisesRegion).toContainText(promptB);
  expect(await order()).toBe("AB");

  // --- Admin mashqlar tartibini o'zgartiradi (tugma nomi — mashq matni bilan) ---
  await admin.goto("/uz/linguistics/manage");
  await admin.getByRole("button", { name: fill(L.reorder.down, { title: promptA }) }).click();
  await expect(admin.getByRole("button", { name: fill(L.reorder.up, { title: promptA }) })).toBeEnabled();
  await expect(admin.getByRole("button", { name: fill(L.reorder.down, { title: promptA }) })).toBeDisabled();
  await student.goto(`/uz/linguistics/lectures/${parentId}`);
  await expect(exercisesRegion).toContainText(promptA);
  expect(await order()).toBe("BA");

  // --- Qoralamani ikki marta tahrirlab, birinchi versiyani tiklash ---
  const v1 = "FAQAT-SINOV birinchi versiya.";
  const draftId = await newLecture(admin, `section=${code}`, `FAQAT-SINOV qoralama ${accounts.suffix}`, v1);
  const draftUrl = `/uz/linguistics/manage/lectures/${draftId}`;
  for (const body of ["FAQAT-SINOV ikkinchi versiya.", "FAQAT-SINOV uchinchi versiya."]) {
    await admin.goto(draftUrl);
    await expect(admin.getByRole("region", { name: H.title })).toBeVisible();
    await admin.getByLabel(f.body, { exact: true }).filter({ visible: true }).fill(body);
    await expect(admin.getByLabel(f.body, { exact: true }).filter({ visible: true })).toHaveValue(body);
    await button(admin, f.save).click();
    await expect(admin.getByText(f.saved).filter({ visible: true })).toBeVisible();
  }
  await admin.goto(draftUrl);
  const revisions = admin.getByRole("region", { name: H.title }).getByTestId("revision");
  await expect(revisions).toHaveCount(2);
  const first = revisions.last();
  await first.locator("summary").click();
  await expect(first).toContainText(v1);
  await first.getByRole("button", { name: H.restore }).click();
  await expect(first.getByRole("group")).toBeVisible();
  await expectNoAxeViolations(admin);
  await first.getByRole("button", { name: H.restoreYes }).click();
  await expect(admin).toHaveURL(/\?restored=\d+$/);
  await expect(admin.getByText(H.restored).filter({ visible: true })).toBeVisible();
  await expect(admin.getByLabel(f.body, { exact: true }).filter({ visible: true })).toHaveValue(v1);
  await expect(admin.getByRole("region", { name: H.title }).getByTestId("revision").filter({ visible: true })).toHaveCount(3);
  // Nashr qilinmagan qoralama o'chiriladi.
  await button(admin, f.delete).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\?deleted=1$/);

  // --- Yozma topshiriq qoralamasini o'chirish ---
  await admin.goto(`/uz/linguistics/manage/essays/new?section=${code}`);
  await expect(admin.getByLabel(f.section, { exact: true }).filter({ visible: true })).toHaveValue(code);
  await admin.getByLabel(f.title, { exact: true }).filter({ visible: true }).fill(`FAQAT-SINOV yozma ${accounts.suffix}`);
  await admin.getByLabel(L.essays.form.prompt, { exact: true }).filter({ visible: true }).fill("FAQAT-SINOV: maktabingiz haqida yozing.");
  await button(admin, f.save).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/essays\/[0-9a-f-]{36}\?created=1$/);
  const essayId = idOf(admin);
  await button(admin, f.delete).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\?deleted=1$/);
  expect(await accounts.query("select 1 from public.lg_essay_tasks where id = $1", [essayId])).toEqual([]);

  // --- Arxiv: nashr qilingan kontent bor — arxivlanmaydi (sababi ko'rinadi); avval qoralamaga, keyin arxiv ---
  await admin.goto("/uz/linguistics/manage/sections");
  const sectionRow = admin.getByRole("listitem").filter({ has: admin.getByRole("heading", { name: sectionName }) });
  await expect(sectionRow.getByRole("button", { name: fill(S.archiveNamed, { title: sectionName }) })).toBeDisabled();
  await expect(sectionRow).toContainText(fill(S.archiveBlocked, { count: 4 }));
  await expect(sectionRow).toContainText(S.deleteBlocked);
  await shot(admin, "admin-sections-desktop");
  await admin.setViewportSize({ width: 360, height: 800 });
  await expectNoHorizontalScroll(admin);
  await shot(admin, "admin-sections-360");
  await admin.setViewportSize({ width: 1280, height: 800 });
  for (const url of [`/uz/linguistics/manage/exercises/${exerciseA}`, `/uz/linguistics/manage/exercises/${exerciseB}`, childUrl, `/uz/linguistics/manage/lectures/${parentId}`]) {
    await setStatus(admin, url, f.toDraft, "draft");
  }
  await admin.goto("/uz/linguistics/manage/sections");
  await sectionRow.getByRole("button", { name: fill(S.archiveNamed, { title: sectionName }) }).click();
  await expect(sectionRow).toContainText(S.status.archived);
  await expect(sectionRow.getByRole("button", { name: fill(S.activateNamed, { title: sectionName }) })).toBeVisible();
  // Arxivdagi bo'limda nashr qilib bo'lmaydi — tushunarli sabab.
  await admin.goto(`/uz/linguistics/manage/lectures/${parentId}`);
  await button(admin, f.publish).click();
  await expect(admin.getByText(L.errors.sectionArchived).filter({ visible: true })).toBeVisible();
  // Muharrir arxivdagi bo'limni ko'radi (eslatma bilan), talaba — yo'q.
  await admin.goto(`/uz/linguistics/${code}`);
  await expect(admin.getByText(L.section.archivedNote).filter({ visible: true })).toBeVisible();
  await student.goto(`/uz/linguistics/${code}`);
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await student.goto("/uz/linguistics");
  await expect(student.getByRole("heading", { level: 1, name: L.title })).toBeVisible();
  await expect(student.getByText(sectionName).filter({ visible: true })).toHaveCount(0);
});
