import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";
import { moduleCardName } from "./support/modules";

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
  await student.getByRole("link", { name: moduleCardName(uz.Home.modules.integration.name) }).click();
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
  await expect(admin.getByText("Kirish: fasllar haqida suhbat").first()).toBeVisible();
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
  await expect(student.getByText("Bosqichlarda fanlar qanday bog'lanishini aniqroq yozing.").first()).toBeVisible();
  await student.getByRole("button", { name: f.addMaterial }).click();
  await student.getByLabel(f.materialTitle, { exact: true }).fill("Fasllar jadvali");
  await student.getByLabel(f.materialUrl, { exact: false }).fill("https://example.org/fasllar");
  await student.getByRole("button", { name: f.saveAndSubmit }).click();
  await expect(student.getByText(f.submitted)).toBeVisible();

  // Admin tasdiqlaydi; talaba tasdiqlangan rejani faqat ko'radi.
  await admin.goto("/uz/integration/review");
  await admin.getByRole("link", { name: title }).click();
  await expect(admin.getByRole("link", { name: /https:\/\/example\.org\/fasllar/ })).toBeVisible();
  // Ko'rib chiquvchi oldingi versiyani va o'z izohini ko'radi (versiyalar tarixi).
  const history = (page: Page) => page.getByRole("region", { name: I.view.versionsTitle });
  const versionItem = (page: Page, version: number) => history(page).getByRole("listitem").filter({ hasText: I.view.version.replace("{version}", String(version)) });
  await expect(versionItem(admin, 2)).toContainText(I.status.submitted);
  await expect(versionItem(admin, 1)).toContainText(I.status.returned);
  await admin.getByLabel(I.review.approve, { exact: true }).check();
  await admin.getByRole("button", { name: I.review.submit }).click();
  await expect(admin.getByText(I.review.decided)).toBeVisible();

  await student.goto("/uz/integration");
  await expect(student.getByRole("link", { name: title })).toBeVisible();
  await expect(status(student, "approved")).toBeVisible();
  await student.getByRole("link", { name: title }).click();
  await expect(student.getByText(I.view.readonly)).toBeVisible();

  // Versiyalar tarixi: har topshirish saqlangan, qaror shu versiyada; eski versiya mazmuni o'zgarmagan.
  await expect(history(student).getByRole("listitem")).toHaveCount(2);
  await expect(versionItem(student, 2)).toContainText(I.status.approved);
  // Izohsiz tasdiqlash — bo'sh oyna emas, aniq matn (joriy holatda ham, 2-versiyada ham).
  await expect(student.getByText(I.view.noComment).filter({ visible: true }).first()).toBeVisible();
  await expect(versionItem(student, 1)).toContainText(I.status.returned);
  await versionItem(student, 1).locator("summary").click();
  await expect(versionItem(student, 1).getByText("Bosqichlarda fanlar qanday bog'lanishini aniqroq yozing.")).toBeVisible();
  await expect(versionItem(student, 1).getByText("Fasllar jadvali")).toHaveCount(0);
  await versionItem(student, 2).locator("summary").click();
  await expect(versionItem(student, 2).getByRole("link", { name: /https:\/\/example\.org\/fasllar/ })).toBeVisible();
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
  await expect(student.getByText("Ikkinchi bosqichda matematika qismini kengaytiring.").first()).toBeVisible();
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

/** Foydalanuvchi nomidan (aal1) baza funksiyasi; birinchi qatorning `value` ustuni qaytadi. */
async function asUser<T>(userId: string, sql: string, params: unknown[]): Promise<T> {
  await accounts.query("begin");
  try {
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal1" })]);
    await accounts.query("set local role authenticated");
    const rows = await accounts.query<{ value: T }>(sql, params);
    await accounts.query("commit");
    return rows[0]!.value;
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

interface PageAudit {
  h1: string;
  notFound: boolean;
  mainText: number;
  text: string;
  errors: string[];
  links: string[];
}

/** Sahifa holati: sarlavha, «topilmadi», mazmun, brauzer xatolari va asosiy qismdagi ichki havolalar. */
async function auditPage(page: Page, url: string): Promise<PageAudit> {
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
    return { h1, notFound: h1 === uz.NotFound.title, mainText: text.length, text, errors, links: [...new Set(links)].filter((href) => !href.startsWith("/api/auth/")) };
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
  }
}

test("audit: har bir I sahifasi har bir rol uchun — xato, bo'sh sahifa, singan havola yo'q; ruxsatlar matritsasi", async ({ browser }) => {
  test.setTimeout(240_000);
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);
  const authorName = await accounts.activeUser("il_au_a");
  const authorId = await accounts.userId(authorName);
  await accounts.query("update public.profiles set institution_id = $2, group_name = 'BT-21', first_name = 'Dilnoza', last_name = 'Rasulova' where id = $1", [authorId, institution!.id]);
  const otherName = await accounts.activeUser("il_au_b");
  const expertName = await accounts.activeUser("il_au_e");
  const outsiderName = await accounts.activeUser("il_au_o");
  for (const name of [expertName, outsiderName]) {
    await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [await accounts.userId(name)]);
  }
  await accounts.query(
    "insert into public.expert_assignments (expert_id, institution_id, group_name, module_code, assigned_by) values ($1, $2, 'bt-21', 'innovative_lessons', $3)",
    [await accounts.userId(expertName), institution!.id, adminId],
  );

  // Muallifning ikki rejasi: biri topshirilgan, biri qoralama (baza funksiyalari orqali — muharrir oqimi boshqa testlarda).
  const stages = [{ title: "Ritmik sanoq", minutes: 15, activities: "Qarsak bilan sanash", methods: [] }];
  const save = (title: string) =>
    asUser<string>(
      authorId,
      "select (public.il_save_lesson(null, 0, $1, 3, array['music','mathematics'], 'Naqshlar', 'Ritm va sanoq orqali takrorlanuvchi naqshlarni topish.', array['Mantiqiy fikrlash'], $2::jsonb, '[]'::jsonb)).id::text as value",
      [title, JSON.stringify(stages)],
    );
  const submittedTitle = `Musiqa va matematika ${accounts.suffix}`;
  const submittedId = await save(submittedTitle);
  const [{ revision }] = await accounts.query<{ revision: number }>("select revision from public.il_lessons where id = $1", [submittedId]);
  await asUser(authorId, "select public.il_submit_lesson($1::uuid, $2) as value", [submittedId, revision]);
  const draftId = await save(`Qoralama reja ${accounts.suffix}`);

  const urls = {
    home: "/uz/integration",
    new: "/uz/integration/new",
    draft: `/uz/integration/${draftId}`,
    submitted: `/uz/integration/${submittedId}`,
    review: "/uz/integration/review",
    reviewItem: `/uz/integration/review/${submittedId}`,
    reviewDraft: `/uz/integration/review/${draftId}`,
  };
  const roles = {
    admin: await signedIn(browser, adminName),
    author: await signedIn(browser, authorName),
    other: await signedIn(browser, otherName),
    expert: await signedIn(browser, expertName),
    outsider: await signedIn(browser, outsiderName),
  };
  const open: Record<keyof typeof roles, (keyof typeof urls)[]> = {
    // Ko'rib chiquvchi topshirilgan rejani muallif sahifasida ham faqat ko'radi (tahrirlash yo'q); qoralama hech kimga ochiq emas.
    admin: ["home", "new", "submitted", "review", "reviewItem"],
    author: ["home", "new", "draft", "submitted"],
    other: ["home", "new"],
    expert: ["home", "new", "submitted", "review", "reviewItem"],
    outsider: ["home", "new"],
  };
  const texts: Record<string, string> = {};
  const links = new Map<string, string>();
  for (const [role, page] of Object.entries(roles) as [keyof typeof roles, Page][]) {
    for (const [name, url] of Object.entries(urls) as [keyof typeof urls, string][]) {
      const result = await auditPage(page, url);
      texts[`${role}:${name}`] = result.text;
      expect(result.errors, `${role} ${name}`).toEqual([]);
      expect(result.h1, `${role} ${name}: sarlavha`).not.toBe("");
      expect(result.mainText, `${role} ${name}: bo'sh sahifa`).toBeGreaterThan(40);
      const expected = open[role].includes(name);
      expect(result.notFound, `${role} ${name}: ${expected ? "ochilishi kerak" : "yopiq bo'lishi kerak"}`).toBe(!expected);
      for (const link of result.links) links.set(`${role} ${link}`, `${role}:${name}`);
    }
  }
  const out = process.env.INTEGRATION_AUDIT_OUT;
  if (out) (await import("node:fs")).writeFileSync(out, JSON.stringify({ texts, links: Object.fromEntries(links) }, null, 2));

  // Mazmun: navbatda topshirilgan reja bor, qoralama yo'q; boshqalar muallif rejalarini ko'rmaydi.
  for (const role of ["admin", "expert"] as const) {
    expect(texts[`${role}:review`]).toContain(submittedTitle);
    // Navbatda talabaning ismi va guruhi (Expert guruh bo'yicha biriktiriladi).
    expect(texts[`${role}:review`]).toContain("Rasulova Dilnoza · BT-21");
    // Reja sahifasida muallif: Expert profillar jadvalini emas, biriktirilgan talabalar ko'rinishini o'qiydi.
    expect(texts[`${role}:reviewItem`]).toContain("Rasulova Dilnoza, BT-21");
    expect(texts[`${role}:review`]).not.toContain("Qoralama reja");
  }
  expect(texts["author:home"]).toContain(submittedTitle);
  expect(texts["other:home"]).not.toContain(submittedTitle);
  // Ko'rib chiquvchining ko'rinishida tahrirlash va o'chirish tugmalari yo'q.
  for (const role of ["admin", "expert"] as const) {
    await roles[role].goto(urls.submitted);
    await expect(roles[role].getByRole("button", { name: f.save })).toHaveCount(0);
    await expect(roles[role].getByRole("button", { name: f.saveAndSubmit })).toHaveCount(0);
  }

  // Har bir ichki havola o'sha rol seansi bilan brauzerda ochiladi: «topilmadi» emas, xato yo'q.
  for (const [key, source] of links) {
    const [role, href] = key.split(" ") as [keyof typeof roles, string];
    const result = await auditPage(roles[role], href);
    expect(result.notFound, `${key} (${source}): topilmadi`).toBe(false);
    expect(result.errors, `${key} (${source})`).toEqual([]);
  }
});

test("Admin boshqaruvi: qarorlar holat bo'yicha saralanadi va sahifalanadi — har bir qaror topiladi, sonlar bazaga mos", async ({ browser }) => {
  test.setTimeout(180_000);
  const r = I.review;
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);
  const authorId = await accounts.userId(await accounts.activeUser("il_pg_a"));
  const stages = JSON.stringify([{ title: "Kirish", minutes: 10, activities: "", methods: [] }]);
  // 23 ta qaror: 21 tasdiqlangan, 2 qaytarilgan (baza funksiyalari orqali — muharrir va qaror oqimi boshqa testlarda).
  for (let index = 0; index < 23; index += 1) {
    const id = await asUser<string>(
      authorId,
      "select (public.il_save_lesson(null, 0, $1, 2, array['reading','fine_arts'], '', 'Rasm va matn orqali hikoya tuzish.', array[]::text[], $2::jsonb, '[]'::jsonb)).id::text as value",
      [`Sahifa rejasi ${String(index).padStart(2, "0")} ${accounts.suffix}`, stages],
    );
    const [{ revision }] = await accounts.query<{ revision: number }>("select revision from public.il_lessons where id = $1", [id]);
    await asUser(authorId, "select public.il_submit_lesson($1::uuid, $2) as value", [id, revision]);
    const decision = index < 2 ? "returned" : "approved";
    await asUserAal2(adminId, "select public.il_review_lesson($1::uuid, $2, $3) as value", [id, decision, decision === "returned" ? "Bosqichlarni aniqlashtiring." : null]);
  }
  const counted = async (statuses: string[]) =>
    (await accounts.query<{ n: number }>("select count(*)::int as n from public.il_lessons where status = any($1) and author_id <> $2", [statuses, adminId]))[0]!.n;
  const total = await counted(["approved", "returned"]);
  const returnedTotal = await counted(["returned"]);

  const page = await signedIn(browser, adminName);
  await page.goto("/uz/integration/review");
  const filters = page.getByRole("navigation", { name: r.filterLabel });
  await expect(filters.getByRole("link", { name: r.filter.all.replace("{count}", String(total)) })).toHaveAttribute("aria-current", "page");
  await expect(filters.getByRole("link", { name: r.filter.returned.replace("{count}", String(returnedTotal)) })).toBeVisible();
  await expectNoAxeViolations(page);

  // Hammasi: sahifalar bo'ylab har bir qaror bir martadan.
  const decidedTitles = () => page.locator("section[aria-labelledby=il-done] li h3").allInnerTexts();
  const pages = Math.ceil(total / 20);
  const seen: string[] = [];
  for (let current = 1; current <= pages; current += 1) {
    await expect(page.getByText(r.pageInfo.replace("{page}", String(current)).replace("{pages}", String(pages)), { exact: true })).toBeVisible();
    seen.push(...(await decidedTitles()));
    if (current < pages) {
      await page.getByRole("link", { name: r.next, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`page=${current + 1}$`));
    }
  }
  expect(seen).toHaveLength(total);
  expect(new Set(seen).size).toBe(total);
  for (let index = 0; index < 23; index += 1) expect(seen).toContain(`Sahifa rejasi ${String(index).padStart(2, "0")} ${accounts.suffix}`);
  await expect(page.getByRole("link", { name: r.next, exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: r.prev, exact: true }).click();
  await expect(page).toHaveURL(pages > 2 ? new RegExp(`page=${pages - 1}$`) : /\/uz\/integration\/review$/);

  // Faqat qaytarilganlar.
  await page.goto("/uz/integration/review");
  await page.getByRole("navigation", { name: r.filterLabel }).getByRole("link", { name: r.filter.returned.replace("{count}", String(returnedTotal)) }).click();
  await expect(page).toHaveURL(/decided=returned$/);
  const done = page.locator("section[aria-labelledby=il-done]");
  await expect(done.getByText(I.status.returned, { exact: true })).toHaveCount(Math.min(returnedTotal, 20));
  await expect(done.getByText(I.status.approved, { exact: true })).toHaveCount(0);

  // Mavjud bo'lmagan sahifa — tushuntirish (bo'sh ro'yxat emas).
  await page.goto("/uz/integration/review?page=999");
  await expect(page.getByText(r.pageEmpty)).toBeVisible();

  // Telefon (360 px), 4 tilda: filtr va sahifalash gorizontal aylanmaydi.
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of [["uz", uz], ["uz-Cyrl", uzCyrl], ["ru", ru], ["en", en]] as const) {
    await page.goto(`/${locale}/integration/review?page=2`);
    await expect(page.getByRole("navigation", { name: messages.Integration.review.filterLabel })).toBeVisible();
    await expect(page.getByRole("navigation", { name: messages.Integration.review.pagerLabel })).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  await expectNoAxeViolations(page);
});

/** Admin nomidan (aal2) baza funksiyasi. */
async function asUserAal2(userId: string, sql: string, params: unknown[]): Promise<void> {
  await accounts.query("begin");
  try {
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal2" })]);
    await accounts.query("set local role authenticated");
    await accounts.query(sql, params);
    await accounts.query("commit");
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

test("saqlanmagan o'zgarishlar: havola bosilsa tasdiq so'raladi (bekor qilinsa matn joyida), tab yopilsa ogohlantirish; saqlash ogohlantirmaydi", async ({ browser }) => {
  const page = await signedIn(browser, await accounts.activeUser("il_leave"));
  const dialogs: { type: string; message: string }[] = [];
  let accept = false;
  page.on("dialog", (dialog) => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    void (accept ? dialog.accept() : dialog.dismiss());
  });
  const title = `Saqlanmagan reja ${accounts.suffix}`;
  const mine = page.getByRole("navigation", { name: I.nav.label }).filter({ visible: true }).getByRole("link", { name: I.nav.mine });
  // Next.js oldingi sahifani yashirin saqlaydi (Activity): faqat ko'rinib turgan maydon.
  const visible = (label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

  // O'zgarishsiz sahifadan chiqish — so'rovsiz.
  await page.goto("/uz/integration/new");
  await mine.click();
  await expect(page).toHaveURL(/\/uz\/integration$/);
  expect(dialogs).toEqual([]);

  // O'zgarish bor: bekor qilinsa sahifada qoladi va matn saqlanadi; tasdiqlansa chiqadi.
  await page.goto("/uz/integration/new");
  await visible(f.title).fill(title);
  await mine.click();
  await expect.poll(() => dialogs.length).toBe(1);
  expect(dialogs[0]).toEqual({ type: "confirm", message: f.leaveConfirm });
  await expect(page).toHaveURL(/\/uz\/integration\/new$/);
  await expect(visible(f.title)).toHaveValue(title);
  accept = true;
  await mine.click();
  await expect(page).toHaveURL(/\/uz\/integration$/);

  // Saqlash (yo'naltirish bilan) — ogohlantirishsiz.
  dialogs.length = 0;
  await page.goto("/uz/integration/new");
  await visible(f.title).fill(title);
  await visible(I.subjects.music).check();
  await visible(I.subjects.mathematics).check();
  await page.getByRole("button", { name: f.save, exact: true }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/uz\/integration\/[0-9a-f-]{36}\?created=1$/);
  await expect(page.getByText(f.created).filter({ visible: true })).toBeVisible();
  expect(dialogs).toEqual([]);

  // Tabni yopish: brauzer ogohlantirishi (beforeunload).
  await visible(f.title).fill(`${title} (o'zgartirildi)`);
  accept = false;
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => dialogs.map((dialog) => dialog.type)).toContain("beforeunload");
});
