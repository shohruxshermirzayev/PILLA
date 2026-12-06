import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { SECTION_TITLES } from "./support/linguistics";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { moduleCardName } from "./support/modules";

/**
 * L moduli — Lingvistik bilimlarni mustahkamlash (L-1), haqiqiy brauzerda: Admin ma'ruza va mashq tayyorlab nashr
 * qiladi; talaba ma'ruzani o'qiydi, mashqqa javob beradi (izoh, to'g'ri javob), xatolar daftari va o'zlashtirish;
 * biriktirilgan Expert qoralama tayyorlaydi, lekin nashr qilmaydi; biriktirilmagan Expert va talaba boshqaruvga kirmaydi.
 * Kontent sun'iy sinov matni (FAQAT-SINOV), rasmiy savol emas.
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const f = L.form;
let accounts: TestAccounts;
let adminName = "";
let studentName = "";
const suffix = () => accounts.suffix;
const lectureTitle = () => `FAQAT-SINOV: unli tovushlar ${suffix()}`;
const prompt = () => `FAQAT-SINOV ${suffix()}: qaysi harf unli tovushni bildiradi?`;
const EXPLANATION = "FAQAT-SINOV izohi: «o» unli, havo og'iz bo'shlig'ida to'siqqa uchramaydi.";
// L-2: belgili ma'ruza, moslashtirish va «faqat sinov» mashqlari, sinovlar.
const T = L.tests;
const markupTitle = () => `FAQAT-SINOV: unlilar jadvali ${suffix()}`;
const matchPrompt = () => `FAQAT-SINOV ${suffix()}: so'zni turkumiga moslang`;
const testOnlyPrompt = () => `FAQAT-SINOV ${suffix()}: qaysi tovush jarangli?`;
// L-3: dastlabki/yakuniy sinov savollari qayta topshiriladigan sinovlar bilan umumiy bo'lmaydi (javob kaliti oqmasligi uchun).
const preOnlyPrompt = () => `FAQAT-SINOV ${suffix()}: qaysi tovush jarangsiz?`;
const MATCH_EXPLANATION = "FAQAT-SINOV izohi: kitob va daftar — ot, yugurmoq — fe'l.";
const diagTitle = () => `FAQAT-SINOV diagnostika ${suffix()}`;
const preTitle = () => `FAQAT-SINOV dastlabki sinov ${suffix()}`;
const postTitle = () => `FAQAT-SINOV yakuniy sinov ${suffix()}`;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminName = await accounts.admin();
  studentName = await accounts.activeUser("lg_student");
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

test("Admin: ma'ruza va mashq tayyorlaydi (tekshiruv xatosi maydonda, kiritilganlar saqlanadi) va nashr qiladi", async ({ browser }) => {
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/manage");
  await expect(admin.getByRole("heading", { level: 1, name: L.manage.title })).toBeVisible();
  await expect(admin.getByText(L.manage.empty)).toBeVisible();
  await expectNoAxeViolations(admin);

  // Ma'ruza.
  await admin.getByRole("link", { name: L.manage.newLecture }).click();
  await expect(admin.getByRole("heading", { level: 1, name: f.newLecture })).toBeVisible();
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await admin.getByLabel(f.title, { exact: true }).fill(lectureTitle());
  await admin.getByLabel(f.body, { exact: true }).fill("Unli tovushlar og'iz bo'shlig'ida to'siqsiz hosil bo'ladi.\n\nO'zbek tilida oltita unli bor.");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByText(f.created)).toBeVisible();
  await admin.getByRole("button", { name: f.publish }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(admin.getByText(f.readonly)).toBeVisible();

  // Mashq: avval «rasmiy ochiq material» manbasiz — xato, kiritilganlar joyida.
  await admin.goto("/uz/linguistics/manage/exercises/new");
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await admin.getByLabel(f.prompt, { exact: true }).fill(prompt());
  await admin.getByPlaceholder(f.option.replace("{number}", "1")).fill("b");
  await admin.getByPlaceholder(f.option.replace("{number}", "2")).fill("o");
  await admin.getByRole("button", { name: f.addOption }).click();
  await admin.getByPlaceholder(f.option.replace("{number}", "3")).fill("k");
  await admin.getByLabel(f.correctOption.replace("{number}", "2")).check();
  await admin.getByLabel(f.explanation, { exact: true }).fill(EXPLANATION);
  await admin.getByLabel(f.sourceType, { exact: true }).selectOption("official_open");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin.locator("form [role=alert]")).toHaveText(L.errors.source_ref);
  await expect(admin.getByLabel(f.prompt, { exact: true })).toHaveValue(prompt());
  await expect(admin.getByLabel(f.correctOption.replace("{number}", "2"))).toBeChecked();
  await admin.getByLabel(f.sourceType, { exact: true }).selectOption("expert");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/exercises\/[0-9a-f-]{36}\?created=1$/);
  // Muharrirda to'g'ri javob saqlangan (faqat tahrirlovchiga ko'rinadi). Next.js oldingi sahifani yashirin saqlaydi — faqat ko'rinayotgani.
  await expect(admin.getByLabel(f.correctOption.replace("{number}", "2")).filter({ visible: true })).toBeChecked();
  // Izoh jadvaldan emas, muharrir funksiyasi orqali o'qiladi (L-3) — qayta yuklanganda ham muharrirda.
  await admin.reload();
  await expect(admin.getByLabel(f.explanation, { exact: true })).toHaveValue(EXPLANATION);
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
});

test("talaba: ma'ruzani o'qiydi; noto'g'ri javob — to'g'ri javob va izoh, xatolar daftari; to'g'ri javobdan keyin daftar bo'sh, o'zlashtirish 1/1", async ({ browser }) => {
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics");
  await expect(student.getByRole("heading", { level: 1, name: L.title })).toBeVisible();
  const card = student.locator("main li").filter({ hasText: SECTION_TITLES.phonetics });
  await expect(card).toContainText(L.home.progress.replace("{mastered}", "0").replace("{published}", "1"));
  await expectNoAxeViolations(student);

  await student.getByRole("link", { name: L.home.open.replace("{section}", SECTION_TITLES.phonetics) }).click();
  await expect(student.getByRole("heading", { level: 1, name: SECTION_TITLES.phonetics })).toBeVisible();
  // Izoh javobdan oldin sahifada yo'q (faqat javobdan keyin serverdan keladi).
  expect(await student.content()).not.toContain("FAQAT-SINOV izohi");
  await student.getByRole("link", { name: lectureTitle() }).click();
  await expect(student.getByRole("heading", { level: 1, name: lectureTitle() })).toBeVisible();
  await expect(student.getByText("O'zbek tilida oltita unli bor.")).toBeVisible();

  await student.goBack();
  const exercise = exerciseCard(student, prompt());
  await expect(exercise).toContainText(L.exercise.sourceLabel.replace("{source}", L.exercise.sources.expert));
  await exercise.getByLabel("b", { exact: true }).check();
  await exercise.getByRole("button", { name: L.exercise.check }).click();
  await expect(exercise.getByText(L.exercise.wrong)).toBeVisible();
  await expect(exercise.getByText(L.exercise.correctAnswer.replace("{answer}", "o"))).toBeVisible();
  await expect(exercise.getByText(EXPLANATION)).toBeVisible();
  await expectNoAxeViolations(student);

  await student.goto("/uz/linguistics/mistakes");
  const mistake = student.locator("main li").filter({ hasText: prompt() });
  // «1 marta notoʻgʻri» (ICU ko'plik shakli; matn tarjima faylidan).
  await expect(mistake).toContainText(`1 ${L.mistakes.wrongCount.match(/# (.+)\}\}$/)![1]}`);
  await mistake.getByRole("link", { name: L.mistakes.retry }).click();
  await expect(student).toHaveURL(/\/uz\/linguistics\/phonetics#exercise-[0-9a-f-]{36}$/);
  const again = exerciseCard(student, prompt());
  await again.getByLabel("o", { exact: true }).check();
  await again.getByRole("button", { name: L.exercise.check }).click();
  await expect(again.getByText(L.exercise.correct)).toBeVisible();

  await student.goto("/uz/linguistics/mistakes");
  await expect(student.getByText(L.mistakes.empty)).toBeVisible();
  await student.goto("/uz/linguistics");
  await expect(student.locator("main li").filter({ hasText: SECTION_TITLES.phonetics })).toContainText(L.home.progress.replace("{mastered}", "1").replace("{published}", "1"));
  // Talaba boshqaruvga kirmaydi.
  await student.goto("/uz/linguistics/manage");
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
});

test("biriktirilgan Expert qoralama tayyorlaydi, nashr qila olmaydi; biriktirilmagan Expert boshqaruvni ko'rmaydi", async ({ browser }) => {
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  const adminId = await accounts.userId(adminName);
  const expertName = await accounts.activeUser("lg_expert");
  const outsiderName = await accounts.activeUser("lg_outsider");
  for (const name of [expertName, outsiderName]) {
    await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [await accounts.userId(name)]);
  }
  await accounts.query("insert into public.expert_assignments (expert_id, institution_id, module_code, assigned_by) values ($1, $2, 'linguistic_knowledge', $3)", [
    await accounts.userId(expertName),
    institution!.id,
    adminId,
  ]);

  const expert = await signedIn(browser, expertName);
  await expert.goto("/uz/linguistics");
  await expect(expert.getByRole("navigation", { name: L.nav.label }).getByRole("link", { name: L.nav.manage })).toBeVisible();
  await expert.goto("/uz/linguistics/manage/lectures/new");
  await expert.getByLabel(f.section, { exact: true }).selectOption("syntax");
  await expert.getByLabel(f.title, { exact: true }).fill(`FAQAT-SINOV: gap bo'laklari ${suffix()}`);
  await expert.getByLabel(f.body, { exact: true }).fill("Gapning bosh bo'laklari: ega va kesim.");
  await expert.getByRole("button", { name: f.save }).click();
  await expect(expert).toHaveURL(/\?created=1$/);
  await expect(expert.getByRole("button", { name: f.publish })).toHaveCount(0);
  await expect(expert.getByText(f.publishOnlyAdmin)).toBeVisible();
  // Qoralama talabaga ko'rinmaydi; Expert o'z qoralamasini o'chira oladi.
  await expert.getByRole("button", { name: f.delete }).click();
  await expect(expert).toHaveURL(/\/uz\/linguistics\/manage\?deleted=1$/);
  await expect(expert.getByText(L.manage.deleted)).toBeVisible();

  const outsider = await signedIn(browser, outsiderName);
  await outsider.goto("/uz/linguistics");
  await expect(outsider.getByRole("navigation", { name: L.nav.label }).getByRole("link", { name: L.nav.manage })).toHaveCount(0);
  await outsider.goto("/uz/linguistics/manage");
  await expect(outsider.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
});


test("L-2, Admin: belgili ma'ruza (jadval, algoritm, ishlangan misol), moslashtirish va «faqat sinov» mashqlari, ikki sinov", async ({ browser }) => {
  test.setTimeout(120_000);
  const admin = await signedIn(browser, adminName);
  // Ma'ruza belgilari.
  await admin.goto("/uz/linguistics/manage/lectures/new");
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await expect(admin.getByText(f.bodyHint)).toBeVisible();
  await admin.getByLabel(f.title, { exact: true }).fill(markupTitle());
  await admin
    .getByLabel(f.body, { exact: true })
    .fill(
      [
        "## Unlilar tasnifi",
        "Quyidagi jadvalda unlilar berilgan.",
        "| Unli | Til holati |",
        "|---|---|",
        "| i | old qator |",
        "| u | orqa qator |",
        "",
        "1. So'zni bo'g'inlarga ajrating.",
        "2. Har bo'g'indagi unlini toping.",
        "",
        "> «Kitob»: ki-tob — ikki bo'g'in, unlilar i va o.",
      ].join("\n"),
    );
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  await admin.getByRole("link", { name: f.preview }).filter({ visible: true }).click();
  await expect(admin.getByRole("heading", { level: 1, name: markupTitle() })).toBeVisible();
  await expect(admin.getByRole("heading", { level: 2, name: "Unlilar tasnifi" })).toBeVisible();
  const table = admin.getByRole("table");
  await expect(table.getByRole("columnheader", { name: "Til holati" })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(admin.locator("main ol > li")).toHaveText(["So'zni bo'g'inlarga ajrating.", "Har bo'g'indagi unlini toping."]);
  await expect(admin.getByRole("complementary", { name: L.lecture.example })).toContainText("ki-tob — ikki bo'g'in");
  await expectNoAxeViolations(admin);

  // Moslashtirish mashqi: juftliklar, ortiqcha javob; saqlangach muharrir juftliklarni qayta tiklaydi.
  await admin.goto("/uz/linguistics/manage/exercises/new");
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await admin.getByLabel(f.kind, { exact: true }).selectOption("matching");
  await admin.getByLabel(f.prompt, { exact: true }).fill(matchPrompt());
  const pairs: [string, string][] = [["kitob", "ot"], ["yugurmoq", "fe'l"], ["daftar", "ot"]];
  await admin.getByRole("button", { name: f.addPair }).click();
  for (const [index, [left, right]] of pairs.entries()) {
    await admin.getByPlaceholder(f.pairLeft.replace("{number}", String(index + 1)), { exact: true }).fill(left);
    await admin.getByPlaceholder(f.pairRight.replace("{number}", String(index + 1)), { exact: true }).fill(right);
  }
  await admin.getByLabel(f.distractors, { exact: true }).fill("sifat");
  await admin.getByLabel(f.explanation, { exact: true }).fill(MATCH_EXPLANATION);
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/exercises\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByPlaceholder(f.pairLeft.replace("{number}", "3"), { exact: true }).filter({ visible: true })).toHaveValue("daftar");
  await expect(admin.getByPlaceholder(f.pairRight.replace("{number}", "2"), { exact: true }).filter({ visible: true })).toHaveValue("fe'l");
  await expect(admin.getByLabel(f.distractors, { exact: true }).filter({ visible: true })).toHaveValue("sifat");
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();

  // «Faqat sinov» mashqi.
  await admin.goto("/uz/linguistics/manage/exercises/new");
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await admin.getByLabel(f.prompt, { exact: true }).fill(testOnlyPrompt());
  await admin.getByPlaceholder(f.option.replace("{number}", "1")).fill("p");
  await admin.getByPlaceholder(f.option.replace("{number}", "2")).fill("b");
  await admin.getByLabel(f.correctOption.replace("{number}", "2")).check();
  await admin.getByLabel(f.audience, { exact: true }).selectOption("test");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  // Dastlabki sinov uchun alohida «faqat sinov» mashqi.
  await admin.goto("/uz/linguistics/manage/exercises/new");
  await admin.getByLabel(f.section, { exact: true }).selectOption("phonetics");
  await admin.getByLabel(f.prompt, { exact: true }).fill(preOnlyPrompt());
  await admin.getByPlaceholder(f.option.replace("{number}", "1")).fill("p");
  await admin.getByPlaceholder(f.option.replace("{number}", "2")).fill("b");
  await admin.getByLabel(f.correctOption.replace("{number}", "1")).check();
  await admin.getByLabel(f.audience, { exact: true }).selectOption("test");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();

  // Diagnostika sinovi (10 daqiqa): avval savolsiz nashr — xato; keyin 3 savol.
  const tf = L.testForm;
  await admin.goto("/uz/linguistics/manage/tests/new");
  await expect(admin.getByRole("heading", { level: 1, name: tf.newTest })).toBeVisible();
  await admin.getByLabel(tf.title, { exact: true }).fill(diagTitle());
  await admin.getByLabel(tf.purpose, { exact: true }).selectOption("diagnostic");
  await admin.getByLabel(tf.timeLimit, { exact: true }).fill("10");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/tests\/[0-9a-f-]{36}\?created=1$/);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.errors.itemsState).filter({ visible: true })).toBeVisible();
  for (const text of [prompt(), matchPrompt(), testOnlyPrompt()]) {
    await admin.getByRole("checkbox", { name: new RegExp(escape(text)) }).filter({ visible: true }).check();
  }
  await expect(admin.getByText(tf.selected.replace("{count}", "3")).filter({ visible: true })).toBeVisible();
  await admin.getByRole("button", { name: f.save }).filter({ visible: true }).click();
  await expect(admin.getByText(f.saved).filter({ visible: true })).toBeVisible();
  await admin.reload();
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(tf.readonly).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(admin);

  // Dastlabki (pre) sinov, vaqtsiz. Diagnostikadagi savol bilan nashr qilinmaydi (L-3 qoidasi) — alohida savol bilan nashr qilinadi.
  await admin.goto("/uz/linguistics/manage/tests/new");
  await admin.getByLabel(tf.title, { exact: true }).fill(preTitle());
  await admin.getByLabel(tf.purpose, { exact: true }).selectOption("pre");
  // Bo'lim mashqi (talaba kalitini oldindan bilib olishi mumkin) kirish sinoviga qo'shilmaydi.
  await admin.getByRole("checkbox", { name: new RegExp(escape(matchPrompt())) }).check();
  await admin.getByRole("checkbox", { name: new RegExp(escape(testOnlyPrompt())) }).check();
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin.getByText(L.errors.testAudience).filter({ visible: true })).toBeVisible();
  await admin.getByRole("checkbox", { name: new RegExp(escape(matchPrompt())) }).uncheck();
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.errors.shared).filter({ visible: true })).toBeVisible();
  await admin.getByRole("checkbox", { name: new RegExp(escape(testOnlyPrompt())) }).filter({ visible: true }).uncheck();
  await admin.getByRole("checkbox", { name: new RegExp(escape(preOnlyPrompt())) }).filter({ visible: true }).check();
  await admin.getByRole("button", { name: f.save }).filter({ visible: true }).click();
  await expect(admin.getByText(f.saved).filter({ visible: true })).toBeVisible();
  await admin.reload();
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(tf.readonly).filter({ visible: true })).toBeVisible();
  await admin.goto("/uz/linguistics/manage");
  await expect(admin.locator("main li").filter({ hasText: diagTitle() })).toContainText(T.purposes.diagnostic);
  // Mashq qatori: matni oddiy matn, ochish — alohida «Tahrirlash» tugmasi (eng ichki ro'yxat elementi).
  const testOnlyRow = admin.getByRole("listitem").filter({ has: admin.getByRole("link", { name: new RegExp(escape(testOnlyPrompt())) }) }).filter({ hasNot: admin.getByRole("listitem") });
  await expect(testOnlyRow).toContainText(f.audiences.test);
  await expect(testOnlyRow.getByRole("link")).toHaveText(L.open.edit);
});

test("L-2, talaba: moslashtirish mashqi; «faqat sinov» savoli bo'limda yo'q; vaqtli sinov — avtomatik saqlash, ochiq sinovdagi mashq bloklanadi, natija va izohlar", async ({ browser }) => {
  test.setTimeout(120_000);
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics/phonetics");
  await expect(student.getByRole("heading", { level: 1, name: SECTION_TITLES.phonetics })).toBeVisible();
  expect(await student.content()).not.toContain(testOnlyPrompt());
  const matching = exerciseCard(student, matchPrompt());
  await expect(matching.getByText(L.exercise.matchHint)).toBeVisible();
  await matching.getByLabel("kitob", { exact: true }).selectOption({ label: "fe'l" });
  await matching.getByLabel("yugurmoq", { exact: true }).selectOption({ label: "fe'l" });
  await matching.getByLabel("daftar", { exact: true }).selectOption({ label: "ot" });
  await matching.getByRole("button", { name: L.exercise.check }).click();
  await expect(matching.getByText(L.exercise.wrong)).toBeVisible();
  await expect(matching.getByText(L.exercise.correctAnswer.replace("{answer}", "kitob → ot; yugurmoq → fe'l; daftar → ot"))).toBeVisible();
  await expect(matching.getByText(MATCH_EXPLANATION)).toBeVisible();
  await expectNoAxeViolations(student);

  // Sinovlar ro'yxati.
  await student.goto("/uz/linguistics/tests");
  await expect(student.getByRole("heading", { level: 1, name: T.title })).toBeVisible();
  const diag = student.locator("main li").filter({ hasText: diagTitle() });
  await expect(diag).toContainText(`${T.purposes.diagnostic} · 3 ta savol · ${T.limit.replace("{minutes}", "10")}`);
  await expectNoAxeViolations(student);
  await diag.getByRole("button", { name: T.start }).click();
  await expect(student).toHaveURL(/\/uz\/linguistics\/tests\/attempts\/[0-9a-f-]{36}$/);
  const attemptUrl = student.url();
  await expect(student.getByRole("timer")).toHaveText(/^(10:00|9:5\d)$/);
  await expect(student.getByText(T.answered.replace("{answered}", "0").replace("{total}", "3"))).toBeVisible();
  // Izoh va to'g'ri javob sinov davomida sahifada yo'q.
  expect(await student.content()).not.toContain("FAQAT-SINOV izohi");
  const first = exerciseCard(student, prompt());
  await first.getByLabel("o", { exact: true }).check();
  const match = exerciseCard(student, matchPrompt());
  await match.getByLabel("kitob", { exact: true }).selectOption({ label: "ot" });
  await match.getByLabel("yugurmoq", { exact: true }).selectOption({ label: "fe'l" });
  await match.getByLabel("daftar", { exact: true }).selectOption({ label: "ot" });
  await expect(student.getByText(T.answered.replace("{answered}", "2").replace("{total}", "3"))).toBeVisible();
  await expect(student.getByText(T.saved)).toBeVisible();
  await expectNoAxeViolations(student);
  // Avtomatik saqlangan javoblar sahifa yangilangach joyida.
  await student.reload();
  await expect(exerciseCard(student, prompt()).getByLabel("o", { exact: true })).toBeChecked();
  await expect(exerciseCard(student, matchPrompt()).getByLabel("yugurmoq", { exact: true })).toHaveValue("0");

  // Ochiq sinovdagi mashqni bo'lim sahifasida tekshirib bo'lmaydi.
  await student.goto("/uz/linguistics/phonetics");
  const practice = exerciseCard(student, prompt());
  await practice.getByLabel("o", { exact: true }).check();
  await practice.getByRole("button", { name: L.exercise.check }).click();
  await expect(practice.getByText(L.errors.inTest)).toBeVisible();

  // Davom ettirish va yakunlash (bitta savol javobsiz — tasdiq oynasi).
  await student.goto("/uz/linguistics/tests");
  await student.locator("main li").filter({ hasText: diagTitle() }).getByRole("link", { name: T.continue }).click();
  await expect(student).toHaveURL(attemptUrl);
  await student.getByRole("button", { name: T.submit }).click();
  await expect(student.getByText(T.resultTitle, { exact: true })).toBeVisible();
  await expect(student.getByText(T.score.replace("{score}", "2").replace("{total}", "3"), { exact: true }).first()).toBeVisible();
  await expect(student.getByText(T.notOfficial)).toBeVisible();
  await expect(student.getByText(EXPLANATION)).toBeVisible();
  await expect(student.getByText(MATCH_EXPLANATION)).toBeVisible();
  await expect(exerciseCard(student, testOnlyPrompt())).toContainText(T.unanswered);
  await expect(exerciseCard(student, testOnlyPrompt())).toContainText(L.exercise.correctAnswer.replace("{answer}", "b"));
  await expect(student.getByText(T.recommend.replace("{sections}", SECTION_TITLES.phonetics))).toBeVisible();
  await expectNoAxeViolations(student);

  // Dastlabki sinov — bir marta.
  await student.goto("/uz/linguistics/tests");
  await student.locator("main li").filter({ hasText: preTitle() }).getByRole("button", { name: T.start }).click();
  await exerciseCard(student, preOnlyPrompt()).getByLabel("p", { exact: true }).check();
  await expect(student.getByText(T.saved)).toBeVisible();
  await student.getByRole("button", { name: T.submit }).click();
  await expect(student.getByText(T.score.replace("{score}", "1").replace("{total}", "1"), { exact: true }).first()).toBeVisible();
  await student.goto("/uz/linguistics/tests");
  // Birinchi ro'yxat — sinovlar, «Mening natijalarim» — alohida bo'lim (unda ham sinov nomi bor).
  const preCard = student.locator("main li").filter({ hasText: preTitle() }).filter({ hasNot: student.getByRole("link", { name: preTitle() }) });
  await expect(preCard).toContainText(T.onceDone);
  await expect(preCard.getByRole("button")).toHaveCount(0);
  await expect(student.getByRole("region", { name: T.results }).getByRole("link")).toHaveCount(2);

  // Yakuniy sinov (hali qoralama) shu savolni bo'lishadi — talaba uni topshirmaguncha dastlabki sinov balli va kaliti yashirin.
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/manage/tests/new");
  await admin.getByLabel(L.testForm.title, { exact: true }).fill(postTitle());
  await admin.getByLabel(L.testForm.purpose, { exact: true }).selectOption("post");
  await admin.getByRole("checkbox", { name: new RegExp(escape(preOnlyPrompt())) }).check();
  await admin.getByRole("button", { name: L.form.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await admin.close();
  await student.goto("/uz/linguistics/tests");
  await expect(preCard).toContainText(T.resultPending);
  const history = student.getByRole("region", { name: T.results });
  await expect(history.locator("li").filter({ hasText: preTitle() })).toContainText(T.resultPending);
  await history.getByRole("link", { name: preTitle() }).click();
  await expect(student.getByText(T.resultHidden)).toBeVisible();
  await expect(student.getByText(T.score.replace("{score}", "1").replace("{total}", "1"), { exact: true })).toHaveCount(0);
  await expect(exerciseCard(student, preOnlyPrompt())).toContainText(T.yourAnswer.replace("{answer}", "p"));
  await expect(exerciseCard(student, preOnlyPrompt())).not.toContainText(L.exercise.correctAnswer.replace("{answer}", "p"));
  await expectNoAxeViolations(student);
});

test("L-2, vaqt chegarasi: taymer tugaganda sinov o'zi yakunlanadi; muddati o'tgan urinish sahifa ochilganda yakunlanadi; Admin statistikasi", async ({ browser }) => {
  test.setTimeout(120_000);
  const student = await signedIn(browser, studentName);
  const studentId = await accounts.userId(studentName);
  const [diagTest] = await accounts.query<{ id: string }>("select id::text from public.lg_tests where title = $1", [diagTitle()]);

  // Taymer brauzerda 0 ga yetadi — javoblar yuboriladi, natija sahifasi ochiladi.
  await student.goto("/uz/linguistics/tests");
  await student.locator("main li").filter({ hasText: diagTitle() }).getByRole("button", { name: T.retake }).click();
  await expect(student).toHaveURL(/\/tests\/attempts\/[0-9a-f-]{36}$/);
  const attemptId = student.url().split("/").pop()!;
  await accounts.query("update public.lg_test_attempts set deadline = now() + interval '12 seconds' where id = $1 and student_id = $2", [attemptId, studentId]);
  await student.reload();
  await exerciseCard(student, prompt()).getByLabel("o", { exact: true }).check();
  await expect(student.getByRole("timer")).toHaveText(/^0:(0\d|1[0-2])$/);
  await expect(student.getByText(T.resultTitle, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(student.getByText(T.score.replace("{score}", "1").replace("{total}", "3"), { exact: true }).first()).toBeVisible();

  // Muddati (va 15 soniyalik kechikish) o'tgan urinish — server sahifa ochilganda yakunlaydi.
  await student.goto("/uz/linguistics/tests");
  await student.locator("main li").filter({ hasText: diagTitle() }).getByRole("button", { name: T.retake }).click();
  await expect(student).toHaveURL(/\/tests\/attempts\/[0-9a-f-]{36}$/);
  const expired = student.url().split("/").pop()!;
  await accounts.query("update public.lg_test_attempts set deadline = now() - interval '1 minute' where id = $1 and student_id = $2", [expired, studentId]);
  await student.reload();
  await expect(student.getByText(T.resultTitle, { exact: true })).toBeVisible();
  await expect(student.getByText(T.score.replace("{score}", "0").replace("{total}", "3"), { exact: true }).first()).toBeVisible();

  // Admin: statistika; urinishi bor sinov qoralamaga qaytmaydi.
  const admin = await signedIn(browser, adminName);
  await admin.goto(`/uz/linguistics/manage/tests/${diagTest!.id}`);
  const stats = admin.getByRole("region", { name: L.testStats.title });
  await expect(stats.locator("dd").first()).toHaveText("3");
  await expect(stats.getByRole("row")).toHaveCount(4);
  await admin.getByRole("button", { name: f.toDraft }).click();
  await expect(admin.getByText(L.errors.attempts).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(admin);
});

// ---------------------------------------------------------------------------------------------
// L-3: mavzular (maqsad, manba, kod), tartiblash / bo'sh joy / so'z belgilash mashqlari, mavzu testi, progress, monitoring.
// ---------------------------------------------------------------------------------------------
const topicTitle = () => `FAQAT-SINOV: alifbo tartibi ${suffix()}`;
const topic2Title = () => `FAQAT-SINOV: harf va tovush ${suffix()}`;
const TOPIC_OBJECTIVE = "FAQAT-SINOV maqsadi: talaba alifbodagi harflarni tartib bilan ayta oladi.";
const ORDER_ITEMS = ["a", "b", "d", "e"];
const orderPrompt = () => `FAQAT-SINOV ${suffix()}: harflarni alifbo tartibida joylashtiring`;
const fillPrompt = () => `FAQAT-SINOV ${suffix()}: Kitob___ o'qidim, maktab___ bordim.`;
// Talabaga bo'sh joylar raqamlanib ko'rsatiladi («Kitob___ (1) …») — kartani savol boshidan topamiz.
const fillShown = () => `FAQAT-SINOV ${suffix()}: Kitob___ (1)`;
// Mashq kartasi: faqat ko'rinadigan sahifada (Next oldingi sahifani yashirin saqlaydi) va eng ichki <article>.
const exerciseCard = (page: Page, text: string) => page.locator("article").filter({ visible: true }).filter({ hasText: text }).last();
const wordsPrompt = () => `FAQAT-SINOV ${suffix()}: otlarni belgilang`;
const topicTestTitle = () => `FAQAT-SINOV mavzu testi ${suffix()}`;
const code = (tail: string) => `T${suffix().toUpperCase()}-${tail}`;

/** Tartiblash: har bo'lakni «yuqoriga» tugmasi bilan kerakli o'ringa ko'taradi (klaviatura/sensor bilan bir xil yo'l). */
async function arrange(article: ReturnType<Page["locator"]>, wanted: string[]) {
  await expect(article.locator("ol > li")).toHaveCount(wanted.length);
  for (const [target, item] of wanted.entries()) {
    for (;;) {
      const current = (await article.locator("ol > li > span.flex-1").allTextContents()).map((text) => text.trim());
      const position = current.indexOf(item);
      if (position <= target) break;
      await article.getByRole("button", { name: L.exercise.moveUp.replace("{item}", item), exact: true }).click();
    }
  }
}

test("L-3, Admin: mavzu (maqsad, manba, kod), mavzuga bog'langan tartiblash / bo'sh joy / so'z belgilash mashqlari va mavzu testi", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await signedIn(browser, adminName);
  // Ikki mavzu «Alifbo va yozuv» bo'limida: tartib raqami 1 va 2.
  for (const [title, position] of [[topicTitle(), "1"], [topic2Title(), "2"]] as const) {
    await admin.goto("/uz/linguistics/manage/lectures/new");
    await admin.getByLabel(f.section, { exact: true }).selectOption("alphabet");
    await admin.getByLabel(f.position, { exact: true }).fill(position);
    await admin.getByLabel(f.title, { exact: true }).fill(title);
    if (position === "1") {
      await admin.getByLabel(f.objective, { exact: true }).fill(TOPIC_OBJECTIVE);
      // Noto'g'ri kod — xato maydonda, kiritilganlar joyida.
      await admin.getByLabel(f.code, { exact: true }).fill("l-01");
    }
    await admin.getByLabel(f.body, { exact: true }).fill("FAQAT-SINOV matni: alifbo harflari ma'lum tartibda keladi.");
    await admin.getByLabel(f.sourceType, { exact: true }).selectOption("ai");
    await admin.getByRole("button", { name: f.save }).click();
    if (position === "1") {
      await expect(admin.locator("form [role=alert]")).toHaveText(L.errors.code);
      await expect(admin.getByLabel(f.objective, { exact: true })).toHaveValue(TOPIC_OBJECTIVE);
      await admin.getByLabel(f.code, { exact: true }).fill(code("01"));
      await admin.getByRole("button", { name: f.save }).click();
    }
    await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
    await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
    await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  }
  await admin.goto("/uz/linguistics/manage");
  const topicRow = admin.locator("main li").filter({ has: admin.getByRole("link", { name: new RegExp(escape(topicTitle())) }) });
  await expect(topicRow).toContainText(code("01"));
  await topicRow.getByRole("link", { name: new RegExp(escape(topicTitle())) }).click();
  await expect(admin.getByLabel(f.code, { exact: true }).filter({ visible: true })).toHaveValue(code("01"));

  // Tartiblash: mavzu muharriridan «Mavzuga mashq qo'shish» — bo'lim va mavzu oldindan tanlangan.
  await admin.getByRole("link", { name: f.addTopicExercise }).filter({ visible: true }).click();
  // Next.js oldingi sahifani yashirin saqlaydi (bir xil nomli maydonlar) — yangi sahifani to'g'ridan-to'g'ri ochamiz.
  await expect(admin).toHaveURL(/\/manage\/exercises\/new\?/);
  await admin.reload();
  await expect(admin.getByLabel(f.section, { exact: true })).toHaveValue("alphabet");
  await expect(admin.getByLabel(f.lecture, { exact: true }).locator("option:checked")).toHaveText(topicTitle());
  await admin.getByLabel(f.kind, { exact: true }).selectOption("ordering");
  await admin.getByLabel(f.prompt, { exact: true }).fill(orderPrompt());
  await admin.getByLabel(f.orderingItems, { exact: true }).fill(ORDER_ITEMS.join("\n"));
  await admin.getByLabel(f.explanation, { exact: true }).fill("FAQAT-SINOV izohi: a, b, d, e.");
  await admin.getByLabel(f.code, { exact: true }).fill(code("01-Q01"));
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/exercises\/[0-9a-f-]{36}\?created=1$/);
  // Muharrir to'g'ri tartibni qayta tiklaydi (talabaga aralash ko'rsatiladi).
  await expect(admin.getByLabel(f.orderingItems, { exact: true }).filter({ visible: true })).toHaveValue(ORDER_ITEMS.join("\n"));
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();

  // Bo'sh joy: kalit qatorlari soni bo'sh joylarga teng bo'lmasa — xato.
  const [topic] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [topicTitle()]);
  await admin.goto(`/uz/linguistics/manage/exercises/new?lecture=${topic!.id}`);
  await admin.getByLabel(f.kind, { exact: true }).selectOption("fill");
  await expect(admin.getByText(f.fillPromptHint)).toBeVisible();
  await admin.getByLabel(f.prompt, { exact: true }).fill(fillPrompt());
  await admin.getByLabel(f.fillKey, { exact: true }).fill("ni");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin.locator("form [role=alert]")).toHaveText(L.errors.answer);
  await admin.getByLabel(f.fillKey, { exact: true }).fill("ni\nga / ka");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await expect(admin.getByLabel(f.fillKey, { exact: true }).filter({ visible: true })).toHaveValue("ni\nga / ka");
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();

  // So'z belgilash.
  await admin.goto(`/uz/linguistics/manage/exercises/new?lecture=${topic!.id}`);
  await admin.getByLabel(f.kind, { exact: true }).selectOption("words");
  await admin.getByLabel(f.prompt, { exact: true }).fill(wordsPrompt());
  await admin.getByLabel(f.wordsText, { exact: true }).fill("Men *kitob* o'qidim va *daftar* oldim.");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\?created=1$/);
  await expect(admin.getByLabel(f.wordsText, { exact: true }).filter({ visible: true })).toHaveValue("Men *kitob* o'qidim va *daftar* oldim.");
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();

  // Mavzu testi: mavzu muharriridan — doira oldindan tanlangan.
  await admin.goto(`/uz/linguistics/manage/lectures/${topic!.id}`);
  await admin.getByRole("link", { name: f.addTopicTest }).click();
  await expect(admin).toHaveURL(/\/manage\/tests\/new\?/);
  await admin.reload();
  const tf = L.testForm;
  await expect(admin.getByLabel(tf.scope, { exact: true })).toHaveValue("alphabet");
  await expect(admin.getByLabel(f.lecture, { exact: true }).locator("option:checked")).toHaveText(topicTitle());
  await admin.getByLabel(tf.title, { exact: true }).fill(topicTestTitle());
  for (const text of [orderPrompt(), fillPrompt(), wordsPrompt()]) {
    await admin.getByRole("checkbox", { name: new RegExp(escape(text)) }).check();
  }
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/tests\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByLabel(f.lecture, { exact: true }).filter({ visible: true }).locator("option:checked")).toHaveText(topicTitle());
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(tf.readonly).filter({ visible: true })).toBeVisible();
  await admin.goto("/uz/linguistics/manage");
  await expect(admin.locator("main li").filter({ hasText: topicTestTitle() })).toContainText(T.scopes.topic);
  await expectNoAxeViolations(admin);
});

test("L-3, talaba: «Boshlash/Davom ettirish», mavzu sahifasi (maqsad, manba), uch yangi mashq turi, «O'rganildi», mavzu testi, mavzular ketma-ketligi", async ({ browser }) => {
  test.setTimeout(180_000);
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics");
  // Birinchi o'rganilmagan mavzu — o'quv tartibida birinchisi («Alifbo va yozuv» birinchi bo'lim).
  await expect(student.getByText(topicTitle())).toBeVisible();
  await expect(student.getByRole("link", { name: L.home.startTopic.replace("{title}", topicTitle()) })).toBeVisible();
  await expect(student.locator("main li").filter({ hasText: SECTION_TITLES.alphabet })).toContainText(L.home.topics.replace("{done}", "0").replace("{total}", "2"));
  await expectNoAxeViolations(student);
  await student.getByRole("link", { name: L.home.startTopic.replace("{title}", topicTitle()) }).click();

  await expect(student.getByRole("heading", { level: 1, name: topicTitle() })).toBeVisible();
  await expect(student.getByRole("region", { name: L.topic.objective })).toContainText(TOPIC_OBJECTIVE);
  await expect(student.getByText(L.topic.statusTodo, { exact: true })).toBeVisible();
  await expect(student.locator("main").getByText(L.exercise.sourceLabel.replace("{source}", L.exercise.sources.ai)).first()).toBeVisible();
  // Izohlar va kalitlar javobdan oldin sahifada yo'q.
  expect(await student.content()).not.toContain("FAQAT-SINOV izohi: a, b, d, e.");

  // Tartiblash: aralash ko'rsatiladi; to'g'ri tartibga keltirib tekshiradi.
  const ordering = exerciseCard(student, orderPrompt());
  const shown = (await ordering.locator("ol > li > span.flex-1").allTextContents()).map((text) => text.trim());
  expect(shown).not.toEqual(ORDER_ITEMS);
  expect([...shown].sort()).toEqual([...ORDER_ITEMS].sort());
  await arrange(ordering, ORDER_ITEMS);
  await ordering.getByRole("button", { name: L.exercise.check }).click();
  await expect(ordering.getByText(L.exercise.correct)).toBeVisible();
  await expect(ordering.getByText("FAQAT-SINOV izohi: a, b, d, e.")).toBeVisible();

  // Bo'sh joy: ikkinchisi xato — natija va to'g'ri javoblar.
  const fill = exerciseCard(student, fillShown());
  await expect(fill.getByRole("heading")).toContainText("___ (1)");
  await fill.getByLabel(L.exercise.blank.replace("{number}", "1"), { exact: true }).fill("ni");
  await fill.getByLabel(L.exercise.blank.replace("{number}", "2"), { exact: true }).fill("da");
  await fill.getByRole("button", { name: L.exercise.check }).click();
  await expect(fill.getByText(L.exercise.wrong)).toBeVisible();
  await expect(fill.getByText(L.exercise.correctAnswer.replace("{answer}", "(1) ni; (2) ga / ka"))).toBeVisible();
  await fill.getByRole("button", { name: L.exercise.again }).click();
  await fill.getByLabel(L.exercise.blank.replace("{number}", "1"), { exact: true }).fill(" NI ");
  await fill.getByLabel(L.exercise.blank.replace("{number}", "2"), { exact: true }).fill("ka");
  await fill.getByRole("button", { name: L.exercise.check }).click();
  await expect(fill.getByText(L.exercise.correct)).toBeVisible();

  // So'z belgilash: tugmalar `aria-pressed`.
  const words = exerciseCard(student, wordsPrompt());
  await words.getByRole("button", { name: "kitob", exact: true }).click();
  await words.getByRole("button", { name: "daftar", exact: true }).click();
  await expect(words.getByRole("button", { name: "kitob", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(words.getByText(L.exercise.wordsPicked.replace("{count}", "2"))).toBeVisible();
  await words.getByRole("button", { name: L.exercise.check }).click();
  await expect(words.getByText(L.exercise.correct)).toBeVisible();
  await expectNoAxeViolations(student);

  // «O'rganildi» belgisi.
  await student.getByRole("button", { name: L.topic.mark }).click();
  await expect(student.getByRole("button", { name: L.topic.unmark })).toBeVisible();
  await expect(student.getByText(L.topic.statusDone, { exact: true }).first()).toBeVisible();
  await expect(student.getByText(L.topic.doneNote)).toBeVisible();

  // Mavzu testi: shu sahifadan boshlanadi; uchala tur sinov ijrochisida ham ishlaydi.
  const testCard = student.locator("main li").filter({ hasText: topicTestTitle() });
  await testCard.getByRole("button", { name: T.start }).click();
  await expect(student).toHaveURL(/\/uz\/linguistics\/tests\/attempts\/[0-9a-f-]{36}$/);
  // Ijrochi chizilguncha kutiladi (aks holda oldingi, yashirilayotgan mavzu sahifasidagi karta topilishi mumkin).
  await expect(student.getByText(T.answered.replace("{answered}", "0").replace("{total}", "3"))).toBeVisible();
  await arrange(exerciseCard(student, orderPrompt()), ORDER_ITEMS);
  const runnerFill = exerciseCard(student, fillShown());
  await runnerFill.getByLabel(L.exercise.blank.replace("{number}", "1"), { exact: true }).fill("ni");
  await runnerFill.getByLabel(L.exercise.blank.replace("{number}", "2"), { exact: true }).fill("ga");
  await exerciseCard(student, wordsPrompt()).getByRole("button", { name: "kitob", exact: true }).click();
  await expect(student.getByText(T.answered.replace("{answered}", "3").replace("{total}", "3"))).toBeVisible();
  await expect(student.getByText(T.saved)).toBeVisible();
  await expectNoAxeViolations(student);
  await student.getByRole("button", { name: T.submit }).click();
  await expect(student.getByText(T.resultTitle, { exact: true })).toBeVisible();
  await expect(student.getByText(T.score.replace("{score}", "2").replace("{total}", "3"), { exact: true }).first()).toBeVisible();
  await expect(exerciseCard(student, wordsPrompt())).toContainText(L.exercise.correctAnswer.replace("{answer}", "kitob; daftar"));

  // Bosh sahifa: endi «Davom ettirish» — keyingi mavzu; bo'lim kartasida 1/2.
  await student.goto("/uz/linguistics");
  await expect(student.getByRole("link", { name: L.home.continueTopic.replace("{title}", topic2Title()) })).toBeVisible();
  await expect(student.locator("main li").filter({ hasText: SECTION_TITLES.alphabet })).toContainText(L.home.topics.replace("{done}", "1").replace("{total}", "2"));
  // Bo'lim sahifasi: mavzular holati bilan; sinovlar sahifasida mavzu testlari guruhi.
  await student.goto("/uz/linguistics/alphabet");
  const doneTopic = student.locator("main ol > li").filter({ hasText: topicTitle() });
  await expect(doneTopic).toContainText(L.topic.statusDone);
  await expect(doneTopic).toContainText(TOPIC_OBJECTIVE);
  await expect(student.locator("main ol > li").filter({ hasText: topic2Title() })).toContainText(L.topic.statusTodo);
  await expectNoAxeViolations(student);
  await student.goto("/uz/linguistics/tests");
  await expect(student.getByRole("heading", { level: 2, name: T.groups.topic })).toBeVisible();
  await expect(student.locator("main li").filter({ hasText: topicTestTitle() }).first()).toContainText(T.scopeTopic.replace("{title}", topicTitle()));

  // Ketma-ketlik: ikkinchi mavzudan oldingisiga; belgini olib tashlash.
  const [topic2] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [topic2Title()]);
  await student.goto(`/uz/linguistics/lectures/${topic2!.id}`);
  const sequence = student.getByRole("navigation", { name: L.topic.sequence });
  await expect(sequence).toContainText(topicTitle());
  await sequence.getByRole("link", { name: new RegExp(escape(topicTitle())) }).click();
  await expect(student.getByRole("heading", { level: 1, name: topicTitle() })).toBeVisible();
  await student.getByRole("button", { name: L.topic.unmark }).click();
  await expect(student.getByRole("button", { name: L.topic.mark })).toBeVisible();
  await student.getByRole("button", { name: L.topic.mark }).click();
  await expect(student.getByRole("button", { name: L.topic.unmark })).toBeVisible();
});

test("L-3, monitoring: Admin talaba natijalarini ko'radi; Expert va talabaga yopiq", async ({ browser }) => {
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/manage");
  await admin.getByRole("link", { name: L.monitor.link }).click();
  await expect(admin.getByRole("heading", { level: 1, name: L.monitor.title })).toBeVisible();
  const sections = admin.getByRole("region", { name: L.monitor.sectionsTitle });
  await expect(sections.getByRole("row")).toHaveCount(12);
  const row = admin.getByRole("row").filter({ hasText: studentName });
  // O'rganilgan mavzu 1; ishlangan mashqlar (L-1, L-2, L-3) va topshirilgan testlar bor.
  await expect(row.getByRole("cell").first()).toHaveText("1");
  await expectNoAxeViolations(admin);
  const expert = await signedIn(browser, `br_lg_expert_${accounts.suffix}`);
  await expert.goto("/uz/linguistics/manage");
  await expect(expert.getByRole("link", { name: L.monitor.link })).toHaveCount(0);
  await expert.goto("/uz/linguistics/manage/progress");
  await expect(expert.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics/manage/progress");
  await expect(student.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
});

test("telefon (360 px) 4 tilda: bo'limlar, bo'lim va xatolar daftari gorizontal aylanmaydi; hisob sahifasida L havolasi", async ({ browser }) => {
  const page = await signedIn(browser, studentName);
  await expect(page.getByRole("link", { name: moduleCardName(uz.Home.modules.linguistics.name) })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [["uz", uz], ["uz-Cyrl", uzCyrl], ["ru", ru], ["en", en]] as const) {
    for (const path of ["/linguistics", "/linguistics/phonetics", "/linguistics/alphabet", "/linguistics/mistakes", "/linguistics/tests"]) {
      await page.goto(`/${locale}${path}`);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    await page.goto(`/${locale}/linguistics`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Linguistics.title })).toBeVisible();
  }
  await expectNoAxeViolations(page);
  // Jadvalli ma'ruza va sinov natijasi: keng jadval o'z ichida suriladi, sahifa emas.
  const [lecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [markupTitle()]);
  const [attempt] = await accounts.query<{ id: string }>(
    "select a.id::text from public.lg_test_attempts a join public.lg_tests t on t.id = a.test_id where t.title = $1 and a.status = 'submitted' order by a.submitted_at limit 1",
    [diagTitle()],
  );
  const [topic] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [topicTitle()]);
  for (const path of [`/uz/linguistics/lectures/${lecture!.id}`, `/uz/linguistics/tests/attempts/${attempt!.id}`, `/uz/linguistics/lectures/${topic!.id}`]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
});

/** Sahifa holati: sarlavha, «topilmadi», mazmun, brauzer xatolari va asosiy qismdagi ichki havolalar. */
async function auditPage(page: Page, url: string) {
  const errors: string[] = [];
  const onError = (error: Error) => errors.push(`pageerror: ${error.message}`);
  const onConsole = (message: { type(): string; text(): string }) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  try {
    await page.goto(url);
    await page.locator("main h1").filter({ visible: true }).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
    const main = page.locator("main").filter({ visible: true }).first();
    const h1 = ((await page.locator("main h1").filter({ visible: true }).first().textContent().catch(() => "")) ?? "").trim();
    const links = await main.locator("a[href^='/']").evaluateAll((items) => items.map((item) => item.getAttribute("href") ?? ""));
    const text = ((await main.innerText()) ?? "").replace(/\s+/g, " ").trim();
    return { h1, notFound: h1 === uz.NotFound.title, text, errors, links: [...new Set(links)].filter((href) => !href.startsWith("/api/auth/")) };
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
  }
}

test("audit: har bir L sahifasi har bir rol uchun — xato, bo'sh sahifa, singan havola yo'q; ruxsatlar matritsasi", async ({ browser }) => {
  test.setTimeout(420_000);
  const [lecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [lectureTitle()]);
  const [exercise] = await accounts.query<{ id: string }>("select id::text from public.lg_exercises where prompt = $1", [prompt()]);
  const [markup] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [markupTitle()]);
  const [diagTest] = await accounts.query<{ id: string }>("select id::text from public.lg_tests where title = $1", [diagTitle()]);
  const [topic] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [topicTitle()]);
  const [attempt] = await accounts.query<{ id: string }>(
    "select a.id::text from public.lg_test_attempts a join public.lg_tests t on t.id = a.test_id where t.title = $1 order by a.started_at limit 1",
    [diagTitle()],
  );
  const urls = {
    home: "/uz/linguistics",
    section: "/uz/linguistics/phonetics",
    lecture: `/uz/linguistics/lectures/${lecture!.id}`,
    mistakes: "/uz/linguistics/mistakes",
    manage: "/uz/linguistics/manage",
    newLecture: "/uz/linguistics/manage/lectures/new",
    editLecture: `/uz/linguistics/manage/lectures/${lecture!.id}`,
    editExercise: `/uz/linguistics/manage/exercises/${exercise!.id}`,
    markupLecture: `/uz/linguistics/lectures/${markup!.id}`,
    tests: "/uz/linguistics/tests",
    attempt: `/uz/linguistics/tests/attempts/${attempt!.id}`,
    newTest: "/uz/linguistics/manage/tests/new",
    editTest: `/uz/linguistics/manage/tests/${diagTest!.id}`,
    topic: `/uz/linguistics/lectures/${topic!.id}`,
    alphabet: "/uz/linguistics/alphabet",
    monitor: "/uz/linguistics/manage/progress",
  };
  const expertName = `br_lg_expert_${accounts.suffix}`;
  const outsiderName = `br_lg_outsider_${accounts.suffix}`;
  const roles = {
    admin: await signedIn(browser, adminName),
    student: await signedIn(browser, studentName),
    expert: await signedIn(browser, expertName),
    outsider: await signedIn(browser, outsiderName),
  };
  const open: Record<keyof typeof roles, (keyof typeof urls)[]> = {
    // Sinov urinishi faqat egasiga (talabaga) ochiladi — Admin ham boshqaning urinishini ko'rmaydi (statistika — alohida).
    // Monitoring (talabalar natijalari) — faqat Admin.
    admin: ["home", "section", "lecture", "mistakes", "manage", "newLecture", "editLecture", "editExercise", "markupLecture", "tests", "newTest", "editTest", "topic", "alphabet", "monitor"],
    student: ["home", "section", "lecture", "mistakes", "markupLecture", "tests", "attempt", "topic", "alphabet"],
    expert: ["home", "section", "lecture", "mistakes", "manage", "newLecture", "editLecture", "editExercise", "markupLecture", "tests", "newTest", "editTest", "topic", "alphabet"],
    outsider: ["home", "section", "lecture", "mistakes", "markupLecture", "tests", "topic", "alphabet"],
  };
  const links = new Map<string, string>();
  for (const [role, page] of Object.entries(roles) as [keyof typeof roles, Page][]) {
    for (const [name, url] of Object.entries(urls) as [keyof typeof urls, string][]) {
      const result = await auditPage(page, url);
      expect(result.errors, `${role} ${name}`).toEqual([]);
      expect(result.h1, `${role} ${name}: sarlavha`).not.toBe("");
      expect(result.text.length, `${role} ${name}: bo'sh sahifa`).toBeGreaterThan(40);
      const expected = open[role].includes(name);
      expect(result.notFound, `${role} ${name}: ${expected ? "ochilishi kerak" : "yopiq bo'lishi kerak"}`).toBe(!expected);
      for (const link of result.links) links.set(`${role} ${link.split("#")[0]}`, `${role}:${name}`);
    }
  }
  for (const [key, source] of links) {
    const [role, href] = key.split(" ") as [keyof typeof roles, string];
    const result = await auditPage(roles[role], href);
    expect(result.notFound, `${key} (${source}): topilmadi`).toBe(false);
    expect(result.errors, `${key} (${source})`).toEqual([]);
  }
});

test("kontent paketi: importer qoralama yaratadi (idempotent, nashr qilmaydi), Admin nashr qiladi, talaba mavzuni o'qiydi va mashqni bajaradi", async ({ browser }) => {
  test.setTimeout(180_000);
  const web = path.join(__dirname, "../..");
  const pack = JSON.parse(readFileSync(path.join(web, "../../content/linguistics/L-01.json"), "utf8")) as {
    topics: { code: string; title: string; objective: string; exercises: { code: string; prompt: string; items?: string[] }[]; test: { code: string; title: string } }[];
  };
  const topic = pack.topics[0]!;
  const runImport = () =>
    execFileSync(process.execPath, ["scripts/linguistics-import.mts", "--only", "L-01"], {
      cwd: web,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_API_URL ?? "",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
        LG_IMPORT_USERNAME: adminName,
        LG_IMPORT_PASSWORD: accounts.password,
      },
    });
  // Paketdagi yozuvlar: har mavzu — ma'ruza, mashqlar va test (sonlar kontent faylidan, paket kengaysa test o'zgarmaydi).
  const records = pack.topics.reduce((sum, item) => sum + item.exercises.length + 2, 0);
  expect(runImport()).toContain(`Natija: yangi ${records}, yangilangan 0`);
  // Qayta ishga tushirish dublikat yaratmaydi; hech narsa nashr qilinmaydi.
  expect(runImport()).toContain(`Natija: yangi 0, yangilangan ${records}`);
  const statuses = await accounts.query<{ status: string }>(
    "select status from public.lg_lectures where code = $1 union all select status from public.lg_exercises where code like $2 union all select status from public.lg_tests where code = $3",
    [topic.code, `${topic.code}-Q%`, topic.test.code],
  );
  expect(statuses.map((row) => row.status)).toEqual(Array(6).fill("draft"));

  // Admin ekspert tekshiruvidan keyin nashr qiladi (UI orqali).
  const admin = await signedIn(browser, adminName);
  const [lecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where code = $1", [topic.code]);
  await admin.goto(`/uz/linguistics/manage/lectures/${lecture!.id}`);
  await expect(admin.getByLabel(f.sourceType, { exact: true })).toHaveValue("ai");
  await admin.getByRole("button", { name: f.publish }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  for (const exercise of topic.exercises) {
    const [row] = await accounts.query<{ id: string }>("select id::text from public.lg_exercises where code = $1", [exercise.code]);
    await admin.goto(`/uz/linguistics/manage/exercises/${row!.id}`);
    await admin.getByRole("button", { name: f.publish }).click();
    await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
  }
  // Mashqlar nashr qilingach import mavzu testiga savollarni qo'shadi; nashr qilingan kontentga tegmaydi.
  // Faqat birinchi mavzu nashr qilindi: qolgan mavzular testlari mashqlari nashr qilinguncha savolsiz qoladi.
  expect(runImport()).toContain(`tegilmagan (nashr/arxiv) ${topic.exercises.length + 1}; savollari keyin qo'shiladigan testlar ${pack.topics.length - 1}`);
  const [topicTest] = await accounts.query<{ id: string; items: number }>(
    "select t.id::text, (select count(*)::int from public.lg_test_items i where i.test_id = t.id) as items from public.lg_tests t where t.code = $1",
    [topic.test.code],
  );
  expect(topicTest!.items).toBe(topic.exercises.length);
  // Import Admin'ning ochiq brauzer seansini bekor qilmaydi (importer faqat o'z seansidan chiqadi).
  await admin.goto(`/uz/linguistics/manage/tests/${topicTest!.id}`);
  await admin.getByRole("button", { name: f.publish }).click();
  await expect(admin.getByText(L.testForm.readonly).filter({ visible: true })).toBeVisible();

  // Talaba: mavzu sahifasi — maqsad, jadval, AI manba belgisi; tartiblash mashqi.
  const student = await signedIn(browser, studentName);
  await student.goto(`/uz/linguistics/lectures/${lecture!.id}`);
  await expect(student.getByRole("heading", { level: 1, name: topic.title })).toBeVisible();
  await expect(student.getByRole("region", { name: L.topic.objective })).toContainText(topic.objective);
  await expect(student.getByRole("table")).toBeVisible();
  await expect(student.getByText(L.exercise.sourceLabel.replace("{source}", L.exercise.sources.ai)).first()).toBeVisible();
  const ordering = topic.exercises.find((exercise) => exercise.items)!;
  const orderingCard = exerciseCard(student, ordering.prompt);
  await arrange(orderingCard, ordering.items!);
  await orderingCard.getByRole("button", { name: L.exercise.check }).click();
  await expect(orderingCard.getByText(L.exercise.correct)).toBeVisible();
  await expect(student.locator("main li").filter({ hasText: topic.test.title })).toBeVisible();
  await expectNoAxeViolations(student);
  await student.setViewportSize({ width: 360, height: 780 });
  await expectNoHorizontalScroll(student);
});

/** Bosilgandan keyin sahifa o'zgarmaganini tekshiradi (mijoz tomonidagi o'tish ham sekin bo'lishi mumkin — biroz kutiladi). */
async function expectStays(page: Page, url: RegExp) {
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(url);
}

/** Element ichidagi nuqtani (chetidan `inset` px) bosadi va o'sha nuqtada havola yo'qligini tasdiqlaydi. */
async function clickBlank(page: Page, target: ReturnType<Page["locator"]>, at: "top-left" | "top-right" | "right-middle", inset = 14) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const x = at === "top-left" ? box.x + inset : box.x + box.width - inset;
  const y = at === "right-middle" ? box.y + box.height / 2 : box.y + inset;
  const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest("a, button")?.outerHTML ?? null, [x, y]);
  expect(hit, `${at}: bu nuqtada havola yoki tugma bo'lmasligi kerak`).toBeNull();
  await page.mouse.click(x, y);
}

test("L navigatsiyasi: bo'lim va mavzu nomi, matn va bo'sh joy bosilganda sahifa ochilmaydi — faqat chegarali tugma (Tab/Enter, 1920–360 px)", async ({ browser }) => {
  test.setTimeout(240_000);
  const pack = JSON.parse(readFileSync(path.join(__dirname, "../../../../content/linguistics/L-01.json"), "utf8")) as { topics: { code: string; title: string; objective: string }[] };
  const topic = pack.topics[0]!;
  const [lecture] = await accounts.query<{ id: string; section: string }>("select id::text, section from public.lg_lectures where code = $1", [topic.code]);
  expect(lecture!.section).toBe("alphabet");
  const student = await signedIn(browser, studentName);
  const home = /\/uz\/linguistics$/;
  const sectionUrl = /\/uz\/linguistics\/alphabet$/;

  // 1) Bosh sahifa: barcha 11 bo'lim — nom oddiy sarlavha, kartochkada bitta havola: «Bo'limni ochish» tugmasi.
  await student.goto("/uz/linguistics");
  const cards = student.locator("main ul > li.card");
  await expect(cards).toHaveCount(Object.keys(SECTION_TITLES).length);
  for (const [index, section] of (Object.keys(SECTION_TITLES) as (keyof typeof SECTION_TITLES)[]).entries()) {
    const card = cards.nth(index);
    const name = SECTION_TITLES[section];
    await expect(card.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
    await expect(card.getByRole("heading").getByRole("link")).toHaveCount(0);
    await expect(card.getByRole("link")).toHaveCount(1);
    await expect(card.getByRole("link")).toHaveAccessibleName(L.home.open.replace("{section}", name));
    await expect(card.getByRole("link")).toHaveText(L.open.section);
  }
  const alphabet = cards.filter({ has: student.getByRole("heading", { name: SECTION_TITLES.alphabet, exact: true }) });
  await alphabet.getByRole("heading").click();
  await expectStays(student, home);
  await alphabet.getByText(L.home.topics.split(":")[0]!).click();
  await expectStays(student, home);
  for (const at of ["top-left", "top-right", "right-middle"] as const) {
    await clickBlank(student, alphabet, at);
    await expectStays(student, home);
  }
  // Tugma: chegarasi ko'rinadi, kursor — ko'rsatkich, balandligi ≥ 44 px.
  const sectionButton = alphabet.getByRole("link");
  const style = await sectionButton.evaluate((element) => {
    const css = getComputedStyle(element);
    return { border: css.borderTopStyle, width: parseFloat(css.borderTopWidth), cursor: css.cursor, height: element.getBoundingClientRect().height };
  });
  expect(style).toMatchObject({ border: "solid", cursor: "pointer" });
  expect(style.width).toBeGreaterThanOrEqual(1);
  expect(style.height).toBeGreaterThanOrEqual(44);
  await expectNoAxeViolations(student);
  await sectionButton.click();
  await expect(student).toHaveURL(sectionUrl);

  // 2) «Alifbo va yozuv» bo'limi: mavzu nomi, maqsadi, holati va bo'sh joy — sahifa ochilmaydi; faqat «Mavzuni ochish».
  await expect(student.getByRole("heading", { level: 1, name: SECTION_TITLES.alphabet })).toBeVisible();
  const topicCard = student.locator("main ol > li").filter({ hasText: topic.title });
  await expect(topicCard.getByRole("heading", { level: 3, name: topic.title })).toBeVisible();
  await expect(topicCard.getByRole("link")).toHaveCount(1);
  const topicButton = topicCard.getByRole("link", { name: L.open.topicNamed.replace("{title}", topic.title) });
  await expect(topicButton).toHaveText(L.open.topic);
  await topicCard.getByRole("heading").click();
  await expectStays(student, sectionUrl);
  await topicCard.getByText(topic.objective).click();
  await expectStays(student, sectionUrl);
  await topicCard.getByText(new RegExp(`^(${escape(L.topic.statusTodo)}|${escape(L.topic.statusDone)})$`)).click();
  await expectStays(student, sectionUrl);
  for (const at of ["top-left", "top-right"] as const) {
    await clickBlank(student, topicCard, at);
    await expectStays(student, sectionUrl);
  }
  await expectNoAxeViolations(student);

  // 3) Klaviatura: «Bo'limlar» tugmasidan Tab bilan «Mavzuni ochish»ga yetiladi (nom va matn fokuslanmaydi), fokus halqasi
  // ko'rinadi, Enter mavzuni ochadi.
  // «Bo'limlar» nomli havola bo'lim menyusida ham bor — bu yerda sahifadagi chegarali «orqaga» tugmasi.
  const back = student.getByRole("main").locator('a.btn[href="/uz/linguistics"]');
  await expect(back).toHaveAccessibleName(L.section.back);
  await back.focus();
  const focusable: string[] = [];
  for (let step = 0; step < 6; step += 1) {
    await student.keyboard.press("Tab");
    const label = await student.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? "");
    focusable.push(label);
    if (label === L.open.topicNamed.replace("{title}", topic.title)) break;
  }
  expect(focusable.at(-1)).toBe(L.open.topicNamed.replace("{title}", topic.title));
  expect(focusable).not.toContain(topic.title);
  expect(await topicButton.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe("none");
  await student.keyboard.press("Enter");
  await expect(student).toHaveURL(new RegExp(`/uz/linguistics/lectures/${lecture!.id}$`));
  await expect(student.getByRole("heading", { level: 1, name: topic.title })).toBeVisible();
  // Mavzu sahifasidan bo'limga — chegarali «orqaga» tugmasi.
  await student.getByRole("link", { name: SECTION_TITLES.alphabet, exact: true }).click();
  await expect(student).toHaveURL(sectionUrl);

  // 4) Ekran kengliklari: gorizontal aylantirish yo'q, tugmalar ko'rinadi va ekranga sig'adi; tugma bosilganda ochiladi.
  for (const width of [1920, 1440, 1024, 768, 390, 360]) {
    await student.setViewportSize({ width, height: 900 });
    await student.goto("/uz/linguistics");
    await expectNoHorizontalScroll(student);
    const button = alphabet.getByRole("link");
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.x, `${width}px`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(width);
    expect(box.height, `${width}px`).toBeGreaterThanOrEqual(44);
    await alphabet.getByRole("heading").click();
    await expectStays(student, home);
    await button.click();
    await expect(student).toHaveURL(sectionUrl);
    await expectNoHorizontalScroll(student);
    await topicCard.getByRole("heading").click();
    await expectStays(student, sectionUrl);
    const open = (await topicButton.boundingBox())!;
    expect(open.x + open.width, `${width}px`).toBeLessThanOrEqual(width);
    expect(open.height, `${width}px`).toBeGreaterThanOrEqual(44);
  }
  await topicButton.click();
  await expect(student).toHaveURL(new RegExp(`/uz/linguistics/lectures/${lecture!.id}$`));

  // 5) Kontent boshqaruvi (Admin): mavzu nomi oddiy matn, ochish — «Tahrirlash» tugmasi.
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/manage");
  const row = admin.getByRole("listitem").filter({ has: admin.getByRole("link", { name: L.open.editNamed.replace("{title}", topic.title) }) }).first();
  await row.getByText(topic.title).click();
  await expectStays(admin, /\/uz\/linguistics\/manage$/);
  await row.getByRole("link", { name: L.open.editNamed.replace("{title}", topic.title) }).click();
  await expect(admin).toHaveURL(new RegExp(`/uz/linguistics/manage/lectures/${lecture!.id}$`));
});
