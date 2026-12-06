import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";
import { moduleCardName } from "./support/modules";

/**
 * A — Amaliyot moduli, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase), to'liq yo'l:
 * Admin mezonlar to'plamining yangi versiyasini yaratib ekspert xulosasi bilan tasdiqlaydi, davr ochadi, topshiriq qo'shadi,
 * talabani rahbar bilan biriktiradi va davrni ochadi. Talaba kundalik, dars, topshiriq javobi, fayl (noto'g'ri ichli fayl
 * rad etiladi), portfolio va yakuniy hisobotni yuboradi. Rahbar sababsiz qaytara olmaydi, sabab bilan qaytaradi, qolganini
 * tasdiqlaydi va 9 mezon bo'yicha baholab tasdiqqa yuboradi. Talaba bahoni tasdiqlanmaguncha ko'rmaydi, qaytarilgan
 * yozuvni tuzatib qayta yuboradi. Admin bahoni tasdiqlaydi — amaliyot yakunlanadi, talaba natijani ko'radi.
 * Begona talaba va rahbar ruxsatsiz sahifalarni ocha olmaydi (sahifa «topilmadi»), begona fayl — 404.
 * Qulaylik (axe) va telefon ekrani (360 px, 4 til). Matnlar tarjima fayllaridan.
 */
test.describe.configure({ mode: "serial" });

const P = uz.Practice;
let accounts: TestAccounts;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const startsWith = (text: string) => new RegExp(`^${escape(text)}`);
/** Toshkent sanasi bo'yicha (baza «bugun»ni Toshkent bo'yicha oladi — private.tashkent_today). */
const day = (offset: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + offset * 86_400_000));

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
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

/** Ochiq `<details>` ichidagi forma (yopiq bo'lsa, sarlavhasini bosib ochadi). */
async function disclosure(scope: Page | Locator, summary: string): Promise<Locator> {
  const page = "page" in scope ? scope.page() : scope;
  const details = scope.locator("details").filter({ has: page.locator(`summary:text-is(${JSON.stringify(summary)})`) }).first();
  if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) await details.locator("summary").first().click();
  return details;
}

const region = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const section = (page: Page) => page.locator("section[aria-labelledby=pp-section-title]");

test("Admin → talaba → rahbar → Admin: amaliyot to'liq yo'li, baho faqat inson tasdig'i bilan", async ({ browser }) => {
  test.setTimeout(360_000);
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  const group = `pp-${accounts.suffix}`;
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);

  const studentName = await accounts.activeUser("pp_student");
  const studentId = await accounts.userId(studentName);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [studentId]);
  await accounts.query("update public.profiles set institution_id = $2, course_year = 4, group_name = $3, first_name = 'Dilnoza', last_name = 'Rahimova' where id = $1", [
    studentId,
    institution!.id,
    group,
  ]);
  const supervisorName = await accounts.activeUser("pp_super");
  const supervisorId = await accounts.userId(supervisorName);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [supervisorId]);
  await accounts.query("update public.profiles set first_name = 'Bahodir', last_name = 'Tursunov' where id = $1", [supervisorId]);
  await accounts.query("insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'practice_portfolio', $3)", [
    supervisorId,
    institution!.id,
    adminId,
  ]);

  // --- Admin: mezonlar to'plami (yangi versiya → ekspert xulosasi bilan tasdiqlash), davr, topshiriq, biriktirish ---
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/practice/manage");
  await expect(admin.getByRole("heading", { level: 1, name: P.manage.title })).toBeVisible();
  const rubricTitle = `Sinov mezonlari ${accounts.suffix}`;
  const rubricForm = await disclosure(region(admin, P.manage.rubrics), P.manage.newRubric);
  await rubricForm.getByLabel(P.manage.rubricCode, { exact: true }).fill(`pp-test-${accounts.suffix}`);
  await rubricForm.getByLabel(P.manage.rubricTitle, { exact: true }).fill(rubricTitle);
  await rubricForm.getByRole("button", { name: P.manage.saveRubric }).click();
  await expect(rubricForm.getByText(P.manage.rubricSaved)).toBeVisible();
  const rubricItem = region(admin, P.manage.rubrics).locator("li").filter({ hasText: rubricTitle }).first();
  const approve = await disclosure(rubricItem, P.manage.approve);
  // Qisqa xulosa rad etiladi (kamida 40 belgi).
  await approve.getByLabel(P.manage.expertReview, { exact: true }).fill("Ko'rib chiqildi.");
  await approve.getByRole("button", { name: P.manage.approveSubmit }).click();
  await expect(approve.locator("[role=alert]")).toBeVisible();
  await approve.getByLabel(P.manage.expertReview, { exact: true }).fill("Kafedra yig'ilishida 2026-yil dekabrda ko'rib chiqildi: mezonlar va vaznlar amaliyot dasturiga mos.");
  await approve.getByRole("button", { name: P.manage.approveSubmit }).click();
  await expect(rubricItem.getByText(P.manage.rubricStatus.approved)).toBeVisible();
  const [rubric] = await accounts.query<{ codes: string[] }>(
    "select array(select c->>'code' from jsonb_array_elements(criteria) c) as codes from public.pp_rubrics where created_by = $1 and status = 'approved'",
    [adminId],
  );
  expect(rubric!.codes).toHaveLength(9);
  await expectNoAxeViolations(admin);

  const periodTitle = `Pedagogik amaliyot ${accounts.suffix}`;
  const periodForm = await disclosure(region(admin, P.manage.periods), P.manage.newPeriod);
  await periodForm.getByLabel(P.manage.periodTitle, { exact: true }).fill(periodTitle);
  await periodForm.getByLabel(P.manage.startsOn, { exact: true }).fill(day(-7));
  await periodForm.getByLabel(P.manage.endsOn, { exact: true }).fill(day(30));
  await periodForm.getByLabel(P.manage.institution, { exact: true }).selectOption(institution!.id);
  await periodForm.getByLabel(P.manage.minDiary, { exact: true }).fill("1");
  await periodForm.getByRole("button", { name: P.manage.createPeriod }).click();
  await expect(admin).toHaveURL(/\/uz\/practice\/manage\/periods\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByText(P.manage.periodCreated)).toBeVisible();
  const periodPage = admin.url().replace(/\?.*$/, "");

  const taskTitle = `Dars tahlili ${accounts.suffix}`;
  const taskForm = await disclosure(region(admin, P.manage.tasks), P.manage.newTask);
  await taskForm.getByLabel(P.manage.taskTitle, { exact: true }).fill(taskTitle);
  await taskForm.getByLabel(P.manage.taskDescription, { exact: true }).fill("Kuzatilgan bir darsni metodik jihatdan tahlil qiling.");
  await taskForm.getByRole("button", { name: P.manage.addTask }).click();
  await expect(region(admin, P.manage.tasks).locator("summary").filter({ hasText: taskTitle })).toBeVisible();

  const enroll = await disclosure(region(admin, P.manage.enrollTitle), P.manage.enrollOne);
  await enroll.getByLabel(P.manage.username, { exact: true }).fill(studentName);
  await enroll.getByLabel(P.manage.placeOther, { exact: true }).fill("Namangan shahar 12-maktab");
  await enroll.getByLabel(P.manage.classLabel, { exact: true }).fill("5-A");
  await enroll.getByLabel(P.manage.mentorName, { exact: true }).fill("Gulnora Aliyeva");
  await enroll.getByLabel(P.manage.supervisor, { exact: true }).selectOption({ label: "Tursunov Bahodir" });
  await enroll.getByRole("button", { name: P.manage.enroll, exact: true }).click();
  await expect(enroll.getByText(P.manage.enrolled)).toBeVisible();
  await expect(region(admin, fill(P.manage.enrollments, { count: 1 })).getByRole("link", { name: "Rahimova Dilnoza" })).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: P.manage.transition.open }).click();
  await expect(admin.getByRole("button", { name: P.manage.transition.closed })).toBeVisible();
  const [enrollment] = await accounts.query<{ id: string }>("select id::text from public.pp_enrollments where student_id = $1", [studentId]);
  const workspace = `/uz/practice/${enrollment!.id}`;

  // --- Talaba: kundalik, dars, topshiriq, fayl, portfolio, hisobot ---
  const student = await signedIn(browser, studentName);
  await student.getByRole("link", { name: moduleCardName(uz.Home.modules.practice.name) }).click();
  await expect(student).toHaveURL(/\/uz\/practice$/);
  await expect(student.getByRole("heading", { level: 1, name: P.title })).toBeVisible();
  await expectNoAxeViolations(student);
  await student.getByRole("link", { name: fill(P.home.open, { title: periodTitle }) }).click();
  await expect(student.getByRole("heading", { level: 1, name: periodTitle })).toBeVisible();
  await expect(region(student, P.overview.info)).toContainText("Tursunov Bahodir");
  await expect(region(student, P.overview.info)).toContainText("Namangan shahar 12-maktab");
  await expectNoAxeViolations(student);

  await student.goto(`${workspace}?tab=diary`);
  const diary = await disclosure(section(student), P.diary.new);
  await diary.getByLabel(P.diary.activities, { exact: true }).fill("Qisqa");
  await diary.getByRole("button", { name: P.workspace.saveAndSubmit }).click();
  await expect(diary.locator("[role=alert]")).toContainText(P.fields.activities);
  await diary.getByLabel(P.diary.activities, { exact: true }).fill("5-A sinfda ona tili darsini kuzatdim, o'qituvchi bilan dars rejasini muhokama qildim.");
  await diary.getByLabel(P.diary.reflection, { exact: true }).fill("Guruhda ishlash usuli o'quvchilarni faollashtirdi.");
  await expectNoAxeViolations(student);
  await diary.getByRole("button", { name: P.workspace.saveAndSubmit }).click();
  await expect(section(student).getByText(P.status.submitted).first()).toBeVisible();

  await student.goto(`${workspace}?tab=lessons`);
  const lesson = await disclosure(section(student), P.lessons.new);
  await lesson.getByLabel(P.lessons.subject, { exact: true }).fill("Ona tili");
  await lesson.getByLabel(P.lessons.topic, { exact: true }).fill("Otlarning kelishiklar bilan turlanishi");
  await lesson.getByLabel(P.lessons.notes, { exact: true }).fill("Dars savol-javob bilan boshlandi, so'ng juftlikda mashq bajarildi.");
  await lesson.getByRole("button", { name: P.workspace.saveDraft }).click();
  await expect(section(student).getByRole("heading", { name: "Otlarning kelishiklar bilan turlanishi" })).toBeVisible();
  await section(student).getByRole("button", { name: P.workspace.submit, exact: true }).click();
  await expect(section(student).getByText(P.status.submitted).first()).toBeVisible();

  await student.goto(`${workspace}?tab=tasks`);
  const answer = await disclosure(section(student), P.tasks.answer);
  await answer.getByLabel(P.tasks.body, { exact: true }).fill("Dars maqsadi aniq qo'yilgan, ammo yakuniy baholash bosqichi qisqa bo'ldi.");
  await answer.getByRole("button", { name: P.workspace.saveDraft }).click();
  await expect(section(student).getByText(fill(P.tasks.attempt, { number: 1 }))).toBeVisible();
  await section(student).getByRole("button", { name: P.workspace.submit, exact: true }).click();
  await expect(section(student).getByText(P.status.submitted).first()).toBeVisible();

  // Fayl: ichi kengaytmasiga mos kelmasa server rad etadi (Storage'da qolmaydi); to'g'ri PDF qabul qilinadi.
  await student.goto(`${workspace}?tab=files`);
  const fileInput = section(student).locator("input[type=file]");
  // Fayl tanlash tugmasi gidratatsiyadan keyin yoqiladi.
  await expect(section(student).getByRole("button", { name: P.files.choose, exact: true })).toBeEnabled();
  await fileInput.setInputFiles({ name: "rasm.png", mimeType: "image/png", buffer: PDF });
  await expect(section(student).getByText(P.files.errors.type)).toBeVisible();
  await section(student).getByLabel(P.files.minorsCleared).check();
  await fileInput.setInputFiles({ name: "dars-rejasi.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(section(student).getByText(P.files.uploaded)).toBeVisible();
  await expect(section(student).getByRole("link", { name: "dars-rejasi.pdf", exact: true })).toBeVisible();
  const stored = await accounts.query<{ n: number }>("select count(*)::int as n from storage.objects where bucket_id = 'practice-files' and name like $1", [`${enrollment!.id}/%`]);
  expect(stored[0]!.n).toBe(1);
  const [file] = await accounts.query<{ id: string }>("select id::text from public.pp_files where enrollment_id = $1", [enrollment!.id]);
  const fileUrl = `/api/practice/files/${file!.id}`;
  expect((await student.request.get(fileUrl)).status()).toBe(200);
  await expectNoAxeViolations(student);

  await student.goto(`${workspace}?tab=portfolio`);
  const portfolio = await disclosure(section(student), P.portfolio.add);
  await portfolio.getByLabel(P.portfolio.source, { exact: true }).selectOption({ label: `${P.portfolio.fromFile}: dars-rejasi.pdf` });
  await portfolio.getByLabel(P.portfolio.title, { exact: true }).fill("Ona tili darsi rejasi");
  await portfolio.getByRole("button", { name: P.portfolio.addSubmit }).click();
  await expect(section(student).getByRole("heading", { name: "Ona tili darsi rejasi" })).toBeVisible();
  await section(student).getByRole("button", { name: P.workspace.submit, exact: true }).click();
  await expect(section(student).getByText(P.status.submitted).first()).toBeVisible();

  await student.goto(`${workspace}?tab=report`);
  const report = region(student, P.report.edit);
  await report.getByLabel(P.reportSections.summary, { exact: true }).fill("Amaliyot Namangan shahar 12-maktabda, 5-A sinfda o'tdi.");
  await report.getByLabel(P.reportSections.activities, { exact: true }).fill("Darslarni kuzatdim, bitta dars o'tdim, kundalik yuritdim va dars tahlilini yozdim.");
  await report.getByLabel(P.reportSections.conclusions, { exact: true }).fill("Darsni rejalashtirish va sinfni boshqarish ko'nikmalarim oshdi.");
  await report.getByRole("button", { name: P.workspace.save, exact: true }).click();
  await expect(report.getByText(P.workspace.saved)).toBeVisible();
  await expectNoAxeViolations(student);
  await report.getByRole("button", { name: P.report.submit, exact: true }).click();
  await expect(section(student).getByText(P.report.waiting)).toBeVisible();

  // --- Rahbar: navbat; sababsiz qaytarib bo'lmaydi; kundalik qaytariladi, qolganlari tasdiqlanadi; 9 mezon bo'yicha baho ---
  const supervisor = await signedIn(browser, supervisorName);
  await supervisor.goto("/uz/practice/review");
  await expect(supervisor.getByRole("heading", { level: 1, name: P.review.title })).toBeVisible();
  await expect(supervisor.getByRole("link", { name: `Rahimova Dilnoza · ${group}` }).first()).toBeVisible();
  await expectNoAxeViolations(supervisor);
  // Rahbar Admin sahifalarini ocha olmaydi.
  await supervisor.goto("/uz/practice/manage");
  await expect(supervisor.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();

  await supervisor.goto(`${workspace}?tab=diary`);
  await expect(supervisor.getByRole("heading", { level: 1, name: "Rahimova Dilnoza" })).toBeVisible();
  let box = await disclosure(section(supervisor), P.review.open);
  await box.getByRole("radio", { name: startsWith(P.review.return) }).check();
  await box.getByRole("button", { name: P.review.submit }).click();
  await expect(box.locator("[role=alert]")).toBeVisible();
  const returnNote = "Kuzatilgan darsdagi o'quvchilar faolligini ham yozing.";
  await box.getByLabel(P.review.note, { exact: true }).fill(returnNote);
  await expectNoAxeViolations(supervisor);
  await box.getByRole("button", { name: P.review.submit }).click();
  await expect(section(supervisor).getByText(P.status.returned).first()).toBeVisible();

  for (const tab of ["lessons", "tasks", "portfolio", "report"]) {
    await supervisor.goto(`${workspace}?tab=${tab}`);
    box = await disclosure(section(supervisor), P.review.open);
    await box.getByRole("radio", { name: P.review.accept, exact: true }).check();
    await box.getByRole("button", { name: P.review.submit }).click();
    await expect(section(supervisor).getByText(P.status.accepted).first()).toBeVisible();
  }

  await supervisor.goto(`${workspace}?tab=assessment`);
  const assess = region(supervisor, P.assessment.form);
  for (const code of rubric!.codes) await assess.locator(`input[name="score:${code}"][value="3"]`).check();
  await assess.getByLabel(P.assessment.summary, { exact: true }).fill("Talaba darslarga puxta tayyorlandi, kundalikni muntazam yuritdi.");
  await expectNoAxeViolations(supervisor);
  await assess.getByRole("button", { name: P.assessment.saveAndSubmit }).click();
  await expect(section(supervisor).getByText(P.assessmentStatus.submitted)).toBeVisible();
  await expect(section(supervisor).getByText(fill(P.assessment.percent, { value: 75 })).first()).toBeVisible();

  // --- Talaba: baho tasdiqlanmaguncha ko'rinmaydi; qaytarilgan kundalikni tuzatib qayta yuboradi ---
  await student.goto(`${workspace}?tab=assessment`);
  await expect(section(student).getByText(P.assessment.notYet)).toBeVisible();
  await expect(section(student).getByText(fill(P.assessment.percent, { value: 75 }))).toHaveCount(0);
  await student.goto(`${workspace}?tab=diary`);
  await expect(section(student).getByText(returnNote).first()).toBeVisible();
  const edit = await disclosure(section(student), P.workspace.edit);
  await edit.getByLabel(P.diary.observations, { exact: true }).fill("O'quvchilarning aksariyati savollarga faol javob berdi.");
  await edit.getByRole("button", { name: P.workspace.save, exact: true }).click();
  await expect(edit.getByText(P.workspace.saved)).toBeVisible();
  await section(student).getByRole("button", { name: P.workspace.resubmit }).click();
  await expect(section(student).getByText(P.status.submitted).first()).toBeVisible();

  // --- Admin: bahoni tasdiqlaydi; amaliyot yakunlanadi ---
  await admin.goto(`${workspace}?tab=assessment`);
  const confirm = region(admin, P.assessment.confirmTitle);
  await confirm.getByRole("radio", { name: startsWith(P.assessment.confirm) }).check();
  await expectNoAxeViolations(admin);
  await confirm.getByRole("button", { name: P.assessment.decide }).click();
  await expect(admin.getByText(P.workspace.completed)).toBeVisible();
  await expect(section(admin).getByText(P.assessmentStatus.confirmed)).toBeVisible();

  // --- Talaba: natija va tarix ---
  await student.goto(`${workspace}?tab=assessment`);
  await expect(student.getByText(P.workspace.completed)).toBeVisible();
  await expect(region(student, P.assessment.result).getByText(fill(P.assessment.percent, { value: 75 }))).toBeVisible();
  await expectNoAxeViolations(student);
  await student.goto(`${workspace}?tab=history`);
  await expect(section(student).getByText(P.events.assessment_confirmed, { exact: false }).first()).toBeVisible();
  await student.goto(`/uz/practice/${enrollment!.id}/print`);
  await expect(student.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(student.getByText(fill(P.assessment.percent, { value: 75 })).first()).toBeVisible();

  // --- Begona talaba: ish maydoni, boshqaruv, navbat — «topilmadi»; fayl — 404 ---
  const strangerName = await accounts.activeUser("pp_stranger");
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(strangerName)]);
  const stranger = await signedIn(browser, strangerName);
  for (const href of [workspace, `${workspace}/print`, "/uz/practice/manage", periodPage.replace(/^https?:\/\/[^/]+/, ""), "/uz/practice/review", "/uz/practice/stats"]) {
    await stranger.goto(href);
    await expect(stranger.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  }
  await expect(stranger.getByText(returnNote)).toHaveCount(0);
  expect((await stranger.request.get(fileUrl)).status()).toBe(404);
  expect((await stranger.request.get(`/api/practice/stats/${periodPage.split("/").pop()}`)).status()).toBe(404);

  // --- Statistika (Admin) va CSV ---
  await admin.goto(`/uz/practice/stats?period=${periodPage.split("/").pop()}`);
  await expect(admin.getByRole("heading", { level: 1, name: P.stats.title })).toBeVisible();
  await expect(admin.getByText("Rahimova Dilnoza").first()).toBeVisible();
  await expectNoAxeViolations(admin);
  const csv = await admin.request.get(`/api/practice/stats/${periodPage.split("/").pop()}`);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Rahimova Dilnoza");

  // --- Telefon ekrani: 360 px, 4 til — gorizontal aylanish yo'q ---
  const locales = [
    ["uz", uz.Practice],
    ["uz-Cyrl", uzCyrl.Practice],
    ["ru", ru.Practice],
    ["en", en.Practice],
  ] as const;
  for (const page of [student, supervisor, admin]) await page.setViewportSize({ width: 360, height: 780 });
  const local = (locale: string, href: string) => `/${locale}${href.replace(/^https?:\/\/[^/]+/, "").replace(/^\/uz/, "")}`;
  for (const [locale, messages] of locales) {
    for (const tab of ["overview", "diary", "tasks", "files", "report", "assessment"]) {
      await student.goto(local(locale, `${workspace}?tab=${tab}`));
      await expect(student.getByRole("heading", { level: 2, name: messages.tabs[tab as keyof typeof messages.tabs] })).toBeVisible();
      await expectNoHorizontalScroll(student);
    }
    await supervisor.goto(local(locale, "/uz/practice/review"));
    await expect(supervisor.getByRole("heading", { level: 1, name: messages.review.title })).toBeVisible();
    await expectNoHorizontalScroll(supervisor);
    await supervisor.goto(local(locale, `${workspace}?tab=assessment`));
    await expectNoHorizontalScroll(supervisor);
    await admin.goto(local(locale, "/uz/practice/manage"));
    await expect(admin.getByRole("heading", { level: 1, name: messages.manage.title })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(local(locale, periodPage));
    await expect(admin.getByRole("heading", { level: 1, name: periodTitle })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(local(locale, "/uz/practice/stats"));
    await expect(admin.getByRole("heading", { level: 1, name: messages.stats.title })).toBeVisible();
    await expectNoHorizontalScroll(admin);
  }
  await expectNoAxeViolations(student);
});
