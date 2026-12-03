import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * I moduli — Fanlararo integratsiya (integratsiyalashgan darslar), haqiqiy brauzerda: talaba reja tuzadi va topshiradi,
 * Admin izoh bilan qaytaradi, talaba tuzatib qayta topshiradi, Admin tasdiqlaydi. Biriktirilmagan Expert ko'rib chiqish
 * bo'limini ko'rmaydi. Qulaylik (axe) va telefon ekrani (360 px, 4 til). Matnlar tarjima fayllaridan.
 */
test.describe.configure({ mode: "serial" });

const I = uz.Integration;
const f = I.form;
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

const status = (page: Page, key: keyof typeof I.status) => page.getByText(I.status[key], { exact: true }).first();

test("talaba reja tuzadi va topshiradi; Admin qaytaradi; talaba tuzatadi; Admin tasdiqlaydi", async ({ browser }) => {
  const student = await signedIn(browser, await accounts.activeUser("il_student"));
  const title = `Fasllar va sonlar ${accounts.suffix}`;

  // Hisob sahifasidagi modul kartochkasidan bo'limga.
  await student.getByRole("link", { name: I.home.open }).click();
  await expect(student).toHaveURL(/\/uz\/integration$/);
  await expect(student.getByRole("heading", { level: 1, name: I.title })).toBeVisible();
  await expect(student.getByText(I.home.empty)).toBeVisible();
  await expectNoAxeViolations(student);

  await student.getByRole("link", { name: I.home.create }).click();
  await expect(student.getByRole("heading", { level: 1, name: f.newTitle })).toBeVisible();
  await student.getByLabel(f.title, { exact: true }).fill(title);
  await student.getByLabel(f.grade, { exact: true }).selectOption("3");
  await student.getByLabel(I.subjects.mathematics, { exact: true }).check();
  // Bitta fan — integratsiya emas: xato aytiladi va fokus xabarga o'tadi.
  await student.getByRole("button", { name: f.saveAndSubmit }).click();
  await expect(student.locator("form [role=alert]")).toHaveText(I.errors.subjects);
  await expect(student.locator("form [role=alert]")).toBeFocused();
  // Xatodan keyin kiritilganlar saqlanadi (React 19 formani o'zi tozalamaydi).
  await expect(student.getByLabel(f.title, { exact: true })).toHaveValue(title);
  await expect(student.getByLabel(I.subjects.mathematics, { exact: true })).toBeChecked();

  await student.getByLabel(I.subjects.natural_science, { exact: true }).check();
  await student.getByLabel(f.objective, { exact: true }).fill("O'quvchilar fasllarni sanab, sonlarni taqqoslash orqali tabiatni kuzatadi.");
  await student.getByLabel(f.competencies, { exact: false }).fill("Kuzatish\nHisoblash");
  await student.getByRole("button", { name: f.addStage }).click();
  await student.getByLabel(f.stageTitle, { exact: true }).fill("Kirish: fasllar haqida suhbat");
  await student.getByLabel(f.stageMinutes, { exact: true }).fill("10");
  await student.getByLabel(f.stageActivities, { exact: true }).fill("Savol-javob, rasmlar bilan ishlash");
  await student.getByLabel(I.methods.brainstorming, { exact: true }).check();
  await expect(student.getByText(f.total.replace("{minutes}", "10"))).toBeVisible();
  await expectNoAxeViolations(student);
  await student.getByRole("button", { name: f.saveAndSubmit }).click();

  await expect(student).toHaveURL(/\/uz\/integration\/[0-9a-f-]{36}\?submitted=1$/);
  await expect(student.getByText(f.submitted)).toBeVisible();
  await expect(status(student, "submitted")).toBeVisible();
  await expect(student.getByText(I.view.readonly)).toBeVisible();
  await expect(student.getByRole("button", { name: f.save })).toHaveCount(0);
  const lessonUrl = student.url().replace(/\?.*$/, "").replace(/^https?:\/\/[^/]+/, "");

  // Admin: navbatda ko'rinadi; izohsiz qaytarish rad etiladi; izoh bilan qaytaradi.
  const admin = await signedIn(browser, await accounts.admin());
  await admin.goto("/uz/integration/review");
  await expect(admin.getByRole("heading", { level: 1, name: I.review.title })).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByRole("link", { name: title }).click();
  await expect(admin.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(admin.getByText(I.subjects.natural_science).first()).toBeVisible();
  await expect(admin.getByText("Kirish: fasllar haqida suhbat")).toBeVisible();
  await admin.getByLabel(I.review.return, { exact: true }).check();
  await admin.getByRole("button", { name: I.review.submit }).click();
  await expect(admin.locator("form [role=alert]")).toHaveText(I.errors.comment);
  await expectNoAxeViolations(admin);
  await admin.getByLabel(I.review.comment, { exact: true }).fill("Bosqichlarda fanlar qanday bog'lanishini aniqroq yozing.");
  await admin.getByRole("button", { name: I.review.submit }).click();
  await expect(admin).toHaveURL(/\/uz\/integration\/review\?decided=1$/);
  await expect(admin.getByText(I.review.decided)).toBeVisible();

  // Talaba: qaytarilgan, izoh ko'rinadi; material qo'shib qayta topshiradi.
  await student.goto(lessonUrl);
  await expect(status(student, "returned")).toBeVisible();
  await expect(student.getByText(f.returnedNotice)).toBeVisible();
  await expect(student.getByText("Bosqichlarda fanlar qanday bog'lanishini aniqroq yozing.")).toBeVisible();
  await student.getByRole("button", { name: f.addMaterial }).click();
  await student.getByLabel(f.materialTitle, { exact: true }).fill("Fasllar jadvali");
  await student.getByLabel(f.materialUrl, { exact: false }).fill("https://example.org/fasllar");
  await student.getByRole("button", { name: f.saveAndSubmit }).click();
  await expect(student.getByText(f.submitted)).toBeVisible();

  // Admin tasdiqlaydi; talaba tasdiqlangan rejani faqat ko'radi.
  await admin.goto("/uz/integration/review");
  await admin.getByRole("link", { name: title }).click();
  await expect(admin.getByRole("link", { name: /https:\/\/example\.org\/fasllar/ })).toBeVisible();
  await admin.getByLabel(I.review.approve, { exact: true }).check();
  await admin.getByRole("button", { name: I.review.submit }).click();
  await expect(admin.getByText(I.review.decided)).toBeVisible();

  await student.goto("/uz/integration");
  await expect(student.getByRole("link", { name: title })).toBeVisible();
  await expect(status(student, "approved")).toBeVisible();
  await student.getByRole("link", { name: title }).click();
  await expect(student.getByText(I.view.readonly)).toBeVisible();
  await expectNoAxeViolations(student);
});

test("qoralama: saqlash, tahrirlash va o'chirish; boshqa talaba ko'rmaydi", async ({ browser }) => {
  const student = await signedIn(browser, await accounts.activeUser("il_draft"));
  await student.goto("/uz/integration/new");
  await student.getByLabel(f.title, { exact: true }).fill("Qoralama reja");
  await student.getByLabel(I.subjects.music, { exact: true }).check();
  await student.getByLabel(I.subjects.mother_tongue, { exact: true }).check();
  await student.getByRole("button", { name: f.save, exact: true }).click();
  await expect(student).toHaveURL(/\/uz\/integration\/[0-9a-f-]{36}\?created=1$/);
  await expect(student.getByText(f.created)).toBeVisible();
  const url = student.url().replace(/\?.*$/, "").replace(/^https?:\/\/[^/]+/, "");

  // Tahrirlash (reviziya bilan): sahifa yangilanganda saqlangan qiymat.
  await student.getByRole("textbox", { name: `${f.topic} (${f.optional})`, exact: true }).fill("Qo'shiq va so'z");
  await student.getByRole("button", { name: f.save, exact: true }).click();
  await expect(student.getByText(f.saved)).toBeVisible();
  await student.reload();
  await expect(student.getByRole("textbox", { name: `${f.topic} (${f.optional})`, exact: true })).toHaveValue("Qo'shiq va so'z");

  const peer = await signedIn(browser, await accounts.activeUser("il_peer"));
  const response = await peer.goto(url);
  await expect(peer.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  expect(response).not.toBeNull();

  student.once("dialog", (dialog) => dialog.accept());
  await student.getByRole("button", { name: f.delete }).click();
  await expect(student).toHaveURL(/\/uz\/integration\?deleted=1$/);
  await expect(student.getByText(f.deleted)).toBeVisible();
  await expect(student.getByText(I.home.empty)).toBeVisible();
});

test("I moduliga biriktirilgan Expert o'z muassasasi talabasining rejasini ko'radi va qaytaradi", async ({ browser }) => {
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  const adminId = await accounts.userId(await accounts.admin());
  const studentName = await accounts.activeUser("il_as_st");
  await accounts.query("update public.profiles set institution_id = $2 where id = $1", [await accounts.userId(studentName), institution!.id]);
  const expertName = await accounts.activeUser("il_as_ex");
  const expertId = await accounts.userId(expertName);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [expertId]);
  await accounts.query("insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'innovative_lessons', $3)", [
    expertId,
    institution!.id,
    adminId,
  ]);

  const student = await signedIn(browser, studentName);
  const title = `Musiqa va matematika ${accounts.suffix}`;
  await student.goto("/uz/integration/new");
  await student.getByLabel(f.title, { exact: true }).fill(title);
  await student.getByLabel(I.subjects.music, { exact: true }).check();
  await student.getByLabel(I.subjects.mathematics, { exact: true }).check();
  await student.getByLabel(f.objective, { exact: true }).fill("Ritm va sanoq orqali o'quvchilar takrorlanuvchi naqshlarni topadi.");
  await student.getByRole("button", { name: f.addStage }).click();
  await student.getByLabel(f.stageTitle, { exact: true }).fill("Ritmik sanoq");
  await student.getByRole("button", { name: f.saveAndSubmit }).click();
  await expect(student.getByText(f.submitted)).toBeVisible();

  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/integration");
  await expert.getByRole("link", { name: I.nav.review }).click();
  await expect(expert.getByRole("heading", { level: 1, name: I.review.title })).toBeVisible();
  await expert.getByRole("link", { name: title }).click();
  await expert.getByLabel(I.review.return, { exact: true }).check();
  await expert.getByLabel(I.review.comment, { exact: true }).fill("Ikkinchi bosqichda matematika qismini kengaytiring.");
  await expert.getByRole("button", { name: I.review.submit }).click();
  await expect(expert.getByText(I.review.decided)).toBeVisible();

  await student.reload();
  await expect(status(student, "returned")).toBeVisible();
  await expect(student.getByText("Ikkinchi bosqichda matematika qismini kengaytiring.")).toBeVisible();
});

test("biriktirilmagan Expert ko'rib chiqish bo'limini ko'rmaydi", async ({ browser }) => {
  const username = await accounts.activeUser("il_expert");
  const id = await accounts.userId(username);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [id]);
  const expert = await signedIn(browser, username);
  await expert.goto("/uz/integration");
  await expect(expert.getByRole("link", { name: uz.Integration.nav.review })).toHaveCount(0);
  await expert.goto("/uz/integration/review");
  await expect(expert.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
});

test("telefon ekrani (360 px): ro'yxat va muharrir 4 tilda gorizontal aylanmaydi", async ({ browser }) => {
  const page = await signedIn(browser, await accounts.activeUser("il_mobile"));
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [["uz", uz], ["uz-Cyrl", uzCyrl], ["ru", ru], ["en", en]] as const) {
    await page.goto(`/${locale}/integration`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Integration.title })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await page.goto(`/${locale}/integration/new`);
    await page.getByRole("button", { name: messages.Integration.form.addStage }).click();
    await page.getByRole("button", { name: messages.Integration.form.addMaterial }).click();
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
});
