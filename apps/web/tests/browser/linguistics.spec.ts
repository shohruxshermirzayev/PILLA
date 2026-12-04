import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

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
  await admin.getByLabel(f.title, { exact: true }).fill(lectureTitle());
  await admin.getByLabel(f.body, { exact: true }).fill("Unli tovushlar og'iz bo'shlig'ida to'siqsiz hosil bo'ladi.\n\nO'zbek tilida oltita unli bor.");
  await admin.getByRole("button", { name: f.save }).click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByText(f.created)).toBeVisible();
  await admin.getByRole("button", { name: f.publish }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true })).toBeVisible();
  await expect(admin.getByText(f.readonly)).toBeVisible();

  // Mashq: avval «rasmiy ochiq material» manbasiz — xato, kiritilganlar joyida.
  await admin.goto("/uz/linguistics/manage/exercises/new");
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
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: f.publish }).filter({ visible: true }).click();
  await expect(admin.getByText(L.manage.status.published, { exact: true }).filter({ visible: true })).toBeVisible();
});

test("talaba: ma'ruzani o'qiydi; noto'g'ri javob — to'g'ri javob va izoh, xatolar daftari; to'g'ri javobdan keyin daftar bo'sh, o'zlashtirish 1/1", async ({ browser }) => {
  const student = await signedIn(browser, studentName);
  await student.goto("/uz/linguistics");
  await expect(student.getByRole("heading", { level: 1, name: L.title })).toBeVisible();
  const card = student.locator("main li").filter({ hasText: L.sections.phonetics });
  await expect(card).toContainText(L.home.progress.replace("{mastered}", "0").replace("{published}", "1"));
  await expectNoAxeViolations(student);

  await student.getByRole("link", { name: L.home.open.replace("{section}", L.sections.phonetics) }).click();
  await expect(student.getByRole("heading", { level: 1, name: L.sections.phonetics })).toBeVisible();
  // Izoh javobdan oldin sahifada yo'q (faqat javobdan keyin serverdan keladi).
  expect(await student.content()).not.toContain("FAQAT-SINOV izohi");
  await student.getByRole("link", { name: lectureTitle() }).click();
  await expect(student.getByRole("heading", { level: 1, name: lectureTitle() })).toBeVisible();
  await expect(student.getByText("O'zbek tilida oltita unli bor.")).toBeVisible();

  await student.goBack();
  const exercise = student.locator("article").filter({ hasText: prompt() });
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
  const again = student.locator("article").filter({ hasText: prompt() });
  await again.getByLabel("o", { exact: true }).check();
  await again.getByRole("button", { name: L.exercise.check }).click();
  await expect(again.getByText(L.exercise.correct)).toBeVisible();

  await student.goto("/uz/linguistics/mistakes");
  await expect(student.getByText(L.mistakes.empty)).toBeVisible();
  await student.goto("/uz/linguistics");
  await expect(student.locator("main li").filter({ hasText: L.sections.phonetics })).toContainText(L.home.progress.replace("{mastered}", "1").replace("{published}", "1"));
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

test("telefon (360 px) 4 tilda: bo'limlar, bo'lim va xatolar daftari gorizontal aylanmaydi; hisob sahifasida L havolasi", async ({ browser }) => {
  const page = await signedIn(browser, studentName);
  await expect(page.getByRole("link", { name: `${uz.Account.home.openModule}: ${uz.Home.modules.linguistics.name}` })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [["uz", uz], ["uz-Cyrl", uzCyrl], ["ru", ru], ["en", en]] as const) {
    for (const path of ["/linguistics", "/linguistics/phonetics", "/linguistics/mistakes"]) {
      await page.goto(`/${locale}${path}`);
      await expect(page.locator("main h1").first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    await page.goto(`/${locale}/linguistics`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Linguistics.title })).toBeVisible();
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
  test.setTimeout(240_000);
  const [lecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where title = $1", [lectureTitle()]);
  const [exercise] = await accounts.query<{ id: string }>("select id::text from public.lg_exercises where prompt = $1", [prompt()]);
  const urls = {
    home: "/uz/linguistics",
    section: "/uz/linguistics/phonetics",
    lecture: `/uz/linguistics/lectures/${lecture!.id}`,
    mistakes: "/uz/linguistics/mistakes",
    manage: "/uz/linguistics/manage",
    newLecture: "/uz/linguistics/manage/lectures/new",
    editLecture: `/uz/linguistics/manage/lectures/${lecture!.id}`,
    editExercise: `/uz/linguistics/manage/exercises/${exercise!.id}`,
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
    admin: ["home", "section", "lecture", "mistakes", "manage", "newLecture", "editLecture", "editExercise"],
    student: ["home", "section", "lecture", "mistakes"],
    expert: ["home", "section", "lecture", "mistakes", "manage", "newLecture", "editLecture", "editExercise"],
    outsider: ["home", "section", "lecture", "mistakes"],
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
