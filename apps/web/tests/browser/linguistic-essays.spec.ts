import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * L-1 yozma javob (insho), haqiqiy brauzerda: biriktirilgan Expert topshiriq qoralamasini tayyorlaydi (nashr qila
 * olmaydi), Admin nashr qiladi; talaba so'z hisoblagichi bilan javob yozadi; Expert izoh bilan qaytaradi (talabaga
 * bildirishnoma), talaba qayta yozadi, Admin qabul qiladi — yakuniy. Ball yo'q, AI baholamaydi. Begona talaba va
 * biriktirilmagan foydalanuvchi navbatni ko'rmaydi. Matnlar sun'iy sinov matni (FAQAT-SINOV).
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const E = L.essays;
let accounts: TestAccounts;
let adminName = "";
let expertName = "";
let studentName = "";
let strangerName = "";
const taskTitle = () => `FAQAT-SINOV: ona tilim ${accounts.suffix}`;
const words = (count: number, word = "soʻz") => Array.from({ length: count }, (_, index) => `${word}${index + 1}`).join(" ");
const FEEDBACK = "FAQAT-SINOV izohi: xulosa yetishmaydi — oxirgi fikrni kengaytiring.";

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminName = await accounts.admin();
  expertName = await accounts.activeUser("es_expert");
  studentName = await accounts.activeUser("es_student");
  strangerName = await accounts.activeUser("es_stranger");
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  await accounts.query("update public.profiles set institution_id = $2 where id = $1", [await accounts.userId(studentName), institution!.id]);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [await accounts.userId(expertName)]);
  await accounts.query("insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'linguistic_knowledge', $3)", [
    await accounts.userId(expertName),
    institution!.id,
    await accounts.userId(adminName),
  ]);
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

const taskId = async () => (await accounts.query<{ id: string }>("select id::text from public.lg_essay_tasks where title = $1", [taskTitle()]))[0]!.id;

test("Expert topshiriq qoralamasini tayyorlaydi (xato maydonda, kiritilgan saqlanadi), nashr qila olmaydi; Admin nashr qiladi", async ({ browser }) => {
  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/linguistics/manage");
  await expect(expert.getByRole("heading", { level: 2, name: E.manage.title })).toBeVisible();
  await expert.getByRole("link", { name: E.manage.new }).click();
  await expect(expert.getByRole("heading", { level: 1, name: E.form.new })).toBeVisible();
  await expert.getByLabel(L.form.section, { exact: true }).selectOption("text");
  await expert.getByLabel(L.form.title, { exact: true }).fill(taskTitle());
  await expert.getByLabel(E.form.prompt, { exact: true }).fill("Ona tilining boyligi haqida qisqa insho yozing.\nKamida bitta misol keltiring.");
  await expert.getByLabel(E.form.criteria, { exact: true }).fill("Fikr izchilligi, imlo, misollar.");
  // Eng kami eng koʻpidan katta — xato, kiritilganlar joyida.
  await expert.getByLabel(E.form.minWords, { exact: true }).fill("40");
  await expert.getByLabel(E.form.maxWords, { exact: true }).fill("30");
  await expert.getByRole("button", { name: L.form.save }).click();
  await expect(expert.locator("main form [role=alert]")).toHaveText(E.errors.words);
  await expect(expert.getByLabel(L.form.title, { exact: true })).toHaveValue(taskTitle());
  await expect(expert.getByLabel(E.form.minWords, { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expert.getByLabel(E.form.minWords, { exact: true }).fill("5");
  await expert.getByLabel(E.form.maxWords, { exact: true }).fill("40");
  await expert.getByRole("button", { name: L.form.save }).click();
  await expect(expert).toHaveURL(/\/uz\/linguistics\/manage\/essays\/[0-9a-f-]{36}\?created=1$/);
  await expect(expert.getByText(L.form.created).filter({ visible: true })).toBeVisible();
  await expect(expert.getByRole("button", { name: L.form.publish })).toHaveCount(0);
  await expect(expert.getByText(L.form.publishOnlyAdmin).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(expert);

  // Qoralama talabaga ko'rinmaydi.
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics/essays");
  await expect(student.getByText(E.empty)).toBeVisible();
  await student.goto(`/uz/linguistics/essays/${await taskId()}`);
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();

  const admin = await signedIn(browser, adminName);
  await admin.goto(`/uz/linguistics/manage/essays/${await taskId()}`);
  await admin.getByRole("button", { name: L.form.publish }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(admin.getByText(E.form.readonly).filter({ visible: true })).toBeVisible();
});

test("talaba: so'z hisoblagichi, chegaradan tashqari javob yuborilmaydi; javob ekspertga ketadi, ikkinchisi kutadi", async ({ browser }) => {
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics/essays");
  await expect(student.getByRole("heading", { level: 1, name: E.title })).toBeVisible();
  const row = student.locator("main li").filter({ hasText: taskTitle() });
  await expect(row).toContainText(E.notStarted);
  await expect(row).toContainText(E.words.replace("{min}", "5").replace("{max}", "40"));
  await expectNoAxeViolations(student);

  await row.getByRole("link", { name: taskTitle() }).click();
  await expect(student.getByRole("heading", { level: 1, name: taskTitle() })).toBeVisible();
  await expect(student.getByText(E.criteria)).toBeVisible();
  const body = student.getByLabel(E.compose.label, { exact: true });
  await body.fill(words(3));
  await expect(student.getByText(E.compose.count.replace("{count}", "3").replace("{min}", "5").replace("{max}", "40"))).toHaveClass(/text-danger/);
  await student.getByRole("button", { name: E.compose.submit }).click();
  await expect(student.locator("main form [role=alert]")).toHaveText(E.errors.words);
  await expect(body).toHaveValue(words(3));
  await body.fill(words(12));
  await expect(student.getByText(E.compose.count.replace("{count}", "12").replace("{min}", "5").replace("{max}", "40"))).not.toHaveClass(/text-danger/);
  await expectNoAxeViolations(student);
  await student.getByRole("button", { name: E.compose.submit }).click();
  await expect(student.getByText(E.pending).filter({ visible: true })).toBeVisible();
  await expect(student.getByRole("button", { name: E.compose.submit })).toHaveCount(0);
  await expect(student.locator("main ol li").filter({ visible: true })).toHaveCount(1);
  await expect(student.locator("main ol li").filter({ visible: true })).toContainText(E.status.submitted);
});

test("Expert navbatda faqat o'z talabasini ko'radi, izoh bilan qaytaradi; talaba bildirishnoma oladi va qayta yozadi; Admin qabul qiladi — yakuniy", async ({ browser }) => {
  // Begona talaba ham javob yozadi — biriktirilgan Expert navbatida u ko'rinmaydi (boshqa muassasa).
  const stranger = await signedIn(browser, strangerName);
  await stranger.goto(`/uz/linguistics/essays/${await taskId()}`);
  await stranger.getByLabel(E.compose.label, { exact: true }).fill(words(8, "begona"));
  await stranger.getByRole("button", { name: E.compose.submit }).click();
  await expect(stranger.getByText(E.pending).filter({ visible: true })).toBeVisible();
  // Talaba ko'rib chiqish navbatiga kira olmaydi.
  await stranger.goto("/uz/linguistics/review");
  await expect(stranger.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();

  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/linguistics");
  await expert.getByRole("navigation", { name: L.nav.label }).getByRole("link", { name: L.nav.review }).click();
  await expect(expert.getByRole("heading", { level: 1, name: E.queue.title })).toBeVisible();
  const items = expert.locator("main ul li").filter({ hasText: taskTitle() });
  await expect(items).toHaveCount(1);
  await expect(items).toContainText("Karimova Aziza");
  await expectNoAxeViolations(expert);
  await items.getByRole("link").click();
  await expect(expert.getByText(words(12))).toBeVisible();
  await expect(expert.getByText(E.review.humanOnly)).toBeVisible();
  await expectNoAxeViolations(expert);
  await expert.getByLabel(E.review.decisions.returned).check();
  await expert.getByLabel(E.review.feedback, { exact: true }).fill(FEEDBACK);
  await expert.getByRole("button", { name: E.review.submit }).click();
  await expect(expert).toHaveURL(/\/uz\/linguistics\/review\?reviewed=returned$/);
  await expect(expert.getByText(E.queue.done.returned).filter({ visible: true })).toBeVisible();
  await expect(expert.getByText(E.queue.empty.submitted).filter({ visible: true })).toBeVisible();
  await expert.getByRole("link", { name: E.queue.tabs.returned }).click();
  await expect(expert.locator("main ul li").filter({ hasText: taskTitle() }).filter({ visible: true })).toHaveCount(1);

  const student = await signedIn(browser, studentName);
  await student.goto("/uz/notifications");
  const note = student.getByRole("main").getByRole("button", { name: uz.Notifications.kinds.linguistics_essay_returned });
  await expect(note).toBeVisible();
  await note.click();
  await expect(student).toHaveURL(new RegExp(`/uz/linguistics/essays/${await taskId()}$`));
  await expect(student.getByText(FEEDBACK)).toBeVisible();
  await expect(student.getByRole("heading", { level: 2, name: E.rewrite })).toBeVisible();
  await student.getByLabel(E.compose.labelAgain.replace("{attempt}", "2"), { exact: true }).fill(words(20));
  await student.getByRole("button", { name: E.compose.submit }).click();
  await expect(student.getByText(E.pending).filter({ visible: true })).toBeVisible();

  // Admin hammasini ko'radi (ikkala talaba), ikkinchi urinishni qabul qiladi; oldingi urinish izohi bilan ko'rinadi.
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/review");
  await expect(admin.locator("main ul li").filter({ hasText: taskTitle() })).toHaveCount(2);
  await admin.locator("main ul li").filter({ hasText: "Karimova Aziza" }).filter({ hasText: E.attempt.replace("{attempt}", "2") }).first().getByRole("link").click();
  await expect(admin.getByRole("heading", { level: 2, name: E.review.history })).toBeVisible();
  await expect(admin.getByText(FEEDBACK)).toBeVisible();
  await admin.getByLabel(E.review.decisions.accepted).check();
  await admin.getByLabel(E.review.feedback, { exact: true }).fill("FAQAT-SINOV: fikr izchil, misol oʻrinli.");
  await admin.getByRole("button", { name: E.review.submit }).click();
  await expect(admin.getByText(E.queue.done.accepted).filter({ visible: true })).toBeVisible();

  await student.goto(`/uz/linguistics/essays/${await taskId()}`);
  await expect(student.getByText(E.acceptedFinal)).toBeVisible();
  await expect(student.getByRole("button", { name: E.compose.submit })).toHaveCount(0);
  await expect(student.locator("main ol li")).toHaveCount(2);
  await student.goto("/uz/linguistics/essays");
  await expect(student.locator("main li").filter({ hasText: taskTitle() })).toContainText(E.status.accepted);
  // Javobi bor topshiriq qoralamaga qaytmaydi.
  await admin.goto(`/uz/linguistics/manage/essays/${await taskId()}`);
  await admin.getByRole("button", { name: L.form.toDraft }).click();
  await expect(admin.locator("main [role=alert]").filter({ visible: true })).toHaveText(E.errors.hasAnswers);
});

test("ekspert ko'rigi belgisi: biriktirilgan Expert belgilaydi, tahrirdan keyin belgi o'chadi; Admin belgini ko'radi, qo'ya olmaydi", async ({ browser }) => {
  const R = L.expertReview;
  const draftTitle = `FAQAT-SINOV: ekspert ko'rigi ${accounts.suffix}`;
  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/linguistics/manage/essays/new");
  await expert.getByLabel(L.form.title, { exact: true }).fill(draftTitle);
  await expert.getByLabel(E.form.prompt, { exact: true }).fill("Sevimli kitobingiz haqida qisqa yozing.");
  await expert.getByRole("button", { name: L.form.save }).click();
  await expect(expert).toHaveURL(/\?created=1$/);
  const panel = expert.getByRole("region", { name: R.title }).filter({ visible: true });
  await expect(panel).toContainText(R.notYet);
  await panel.getByRole("button", { name: R.mark }).click();
  await expect(panel).toContainText(R.doneByYou.split(":")[0]!);
  await expect(panel.getByRole("button", { name: R.remove })).toBeVisible();
  await expectNoAxeViolations(expert);
  // Ro'yxatda belgi.
  await expert.goto("/uz/linguistics/manage");
  await expect(expert.locator("main li").filter({ hasText: draftTitle })).toContainText(R.short);

  // Admin: belgini ko'radi, tugma yo'q; boshqa qoralamada eslatma.
  const admin = await signedIn(browser, adminName);
  const [draft] = await accounts.query<{ id: string }>("select id::text from public.lg_essay_tasks where title = $1", [draftTitle]);
  await admin.goto(`/uz/linguistics/manage/essays/${draft!.id}`);
  const adminPanel = admin.getByRole("region", { name: R.title });
  await expect(adminPanel).toContainText(R.done.split(":")[0]!);
  await expect(adminPanel.getByRole("button")).toHaveCount(0);

  // Expert matnni tahrirlaydi — belgi o'chadi (ko'rilmagan matn «ko'rilgan» bo'lib qolmaydi).
  await expert.goto(`/uz/linguistics/manage/essays/${draft!.id}`);
  await expert.getByLabel(E.form.prompt, { exact: true }).fill("Sevimli kitobingiz haqida qisqa yozing. Muallifini ham ayting.");
  await expert.getByRole("button", { name: L.form.save }).click();
  await expect(expert.getByText(L.form.saved).filter({ visible: true })).toBeVisible();
  await expect(expert.getByRole("region", { name: R.title }).filter({ visible: true })).toContainText(R.notYet);
  await admin.reload();
  await expect(admin.getByRole("region", { name: R.title })).toContainText(R.notYet);
  await expect(admin.getByRole("region", { name: R.title })).toContainText(R.adminHint);
});

test("telefon (360 px) 4 tilda: yozma ishlar, topshiriq, navbat va muharrir gorizontal aylanmaydi", async ({ browser }) => {
  const id = await taskId();
  const [essay] = await accounts.query<{ id: string }>("select e.id::text from public.lg_essays e where e.task_id = $1 order by e.submitted_at limit 1", [id]);
  const student = await signedIn(browser, studentName);
  const admin = await signedIn(browser, adminName);
  for (const page of [student, admin]) await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [["uz", uz], ["uz-Cyrl", uzCyrl], ["ru", ru], ["en", en]] as const) {
    for (const path of ["/linguistics/essays", `/linguistics/essays/${id}`]) {
      await student.goto(`/${locale}${path}`);
      await expect(student.locator("main h1").first()).toBeVisible();
      await expectNoHorizontalScroll(student);
    }
    for (const path of ["/linguistics/review?status=accepted", `/linguistics/review/${essay!.id}`, `/linguistics/manage/essays/${id}`, "/linguistics/manage/essays/new"]) {
      await admin.goto(`/${locale}${path}`);
      await expect(admin.locator("main h1").first()).toBeVisible();
      await expectNoHorizontalScroll(admin);
    }
    await student.goto(`/${locale}/linguistics/essays`);
    await expect(student.getByRole("heading", { level: 1, name: messages.Linguistics.essays.title })).toBeVisible();
  }
  await expectNoAxeViolations(student);
  await expectNoAxeViolations(admin);
});
