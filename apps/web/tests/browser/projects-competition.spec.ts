import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * L-2 — tanlovlar, baholash (himoya) va sinov to'lovini qaytarish, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase):
 * talaba loyihani topshiradi; Admin topshirilgan versiyani baholaydi (inson xulosasi: o'tdi + izoh + himoya sanasi) va
 * tasdiqlaydi; talaba xulosani ko'radi. Admin tanlov yaratadi (qoralama talabaga ko'rinmaydi) va qabulni ochadi; talaba
 * katalogdagi loyihasini qatnashtiradi, voz kechadi va qayta qatnashtiradi; Admin qabulni yopadi, 1-o'rin va mukofot
 * belgilaydi, natijani e'lon qiladi; talaba natijani tanlov va katalog sahifasida ko'radi. Xaridor sinov to'lovi bilan
 * sotib oladi; Admin «Qaytarish (sinov)» bilan qaytaradi — xaridor tarixida «Qaytarilgan», yuklab olish yopiladi.
 * Haqiqiy to'lovni qaytarish amali yo'q (provayder ulanmagan) — faqat izoh. Qulaylik (axe), 360 px × 4 til.
 *
 * To'lov — FAQAT sinov rejimi (pul yechilmaydi): muhitda PAYMENTS_TEST_MODE=on, Supabase lokal va bazada sinov rejimi
 * yoqilgan (testdan keyin avvalgi holatiga qaytariladi). Next avvalgi sahifani yashirin holda saqlaydi — yorliq va matn
 * bo'yicha qidiruv faqat ko'rinadiganlarda; forma xatosi `main` ichidagi alert (marshrut e'lonchisi ham role=alert).
 */
test.describe.configure({ mode: "serial" });

const P = uz.Projects;
let accounts: TestAccounts;
let previousTestMode = false;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const amount = new Intl.NumberFormat("uz", { maximumFractionDigits: 0 }).format(10000);
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));
/** Bazadagi `current_date` (UTC) bilan bir xil kun: himoya sanasi va qabul muddati chegarasida adashmaslik uchun. */
/**
 * Toshkent sanasi (YYYY-MM-DD): baza himoya va tanlov sanalarini Toshkent vaqtida tekshiradi. UTC sanasi 19:00–24:00 UTC
 * oralig'ida Toshkentdagidan bir kun orqada — himoya sanasi topshirilgan kundan oldin bo'lib qolardi (CI 218–219).
 */
const tashkentDay = (offsetDays = 0) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  const [row] = await accounts.query<{ on: boolean }>("select payments_test_mode as on from private.pj_settings");
  previousTestMode = row?.on === true;
  await accounts.query("select public.pj_set_payment_test_mode(true)");
});
test.afterAll(async () => {
  try {
    await accounts?.query("select public.pj_set_payment_test_mode($1)", [previousTestMode]);
  } finally {
    await accounts?.cleanup();
  }
});

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  // Tasdiq oynalari (qabulni yopish, natijani e'lon qilish, qaytarish, voz kechish) — qabul qilinadi.
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

async function student(label: string, first: string, last: string): Promise<string> {
  const username = await accounts.activeUser(label);
  const id = await accounts.userId(username);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);
  await accounts.query("update public.profiles set first_name = $2, last_name = $3 where id = $1", [id, first, last]);
  return username;
}

const path = (page: Page) => page.url().replace(/\?.*$/, "").replace(/^https?:\/\/[^/]+/, "");
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

test("tanlov, baholash (himoya) va sinov to'lovini qaytarish", async ({ browser }) => {
  test.setTimeout(300_000);
  const title = `Tanlov uchun dars ssenariysi ${accounts.suffix}`;
  const competitionTitle = `Eng yaxshi dars ssenariysi ${accounts.suffix}`;
  const award = "Eng yaxshi metodik yechim";
  const owner = await signedIn(browser, await student("pjc_owner", "Bobur", "Karimov"));

  // --- Talaba: loyiha → fayl → rozilik → topshirish ---
  await owner.goto("/uz/projects/new");
  await owner.getByLabel(P.form.title, { exact: true }).filter({ visible: true }).fill(title);
  await owner.getByLabel(P.form.kind, { exact: true }).filter({ visible: true }).selectOption("lesson_scenario");
  await owner.getByLabel(P.form.summary, { exact: true }).filter({ visible: true }).fill("2-sinf ona tili darsi uchun ssenariy va tarqatma materiallar.");
  await owner.getByLabel(P.form.body, { exact: true }).filter({ visible: true }).fill("Maqsad: o‘quvchilarning og‘zaki nutqini rivojlantirish.");
  await owner.getByLabel(P.form.allowDownload).filter({ visible: true }).check();
  await owner.getByRole("button", { name: P.form.create }).click();
  await expect(owner).toHaveURL(/\/uz\/projects\/[0-9a-f-]{36}\?created=1$/);
  const workspace = path(owner);
  const projectId = workspace.split("/").pop()!;
  await owner.locator("input[type=file]").setInputFiles({ name: "ssenariy.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(owner.getByText(P.files.uploaded).filter({ visible: true })).toBeVisible();
  await owner.getByLabel(P.consent.agree).filter({ visible: true }).check();
  await owner.getByRole("button", { name: P.consent.give }).click();
  await expect(owner.getByText(P.consent.given).filter({ visible: true })).toBeVisible();
  await owner.getByRole("button", { name: P.submit.submit, exact: true }).click();
  await expect(owner.getByText(P.submit.waiting).filter({ visible: true })).toBeVisible();

  // --- Admin: topshirilgan versiyani baholaydi (inson xulosasi; izohsiz saqlanmaydi), keyin tasdiqlaydi ---
  const admin = await signedIn(browser, await accounts.admin());
  await admin.goto(`/uz/projects/manage/${projectId}`);
  await expect(admin.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const evaluate = admin.getByRole("region", { name: P.evaluation.title });
  await expect(evaluate.getByText(P.evaluation.humanNotice)).toBeVisible();
  await expectNoAxeViolations(admin);
  await evaluate.getByLabel(P.evaluation.outcomes.passed, { exact: true }).check();
  await evaluate.getByRole("button", { name: P.evaluation.submit }).click();
  await expect(alert(admin)).toHaveText(P.errors.comment);
  const comment = "Ssenariy himoyada yaxshi asoslandi: maqsad, bosqichlar va natija aniq.";
  await evaluate.getByLabel(P.evaluation.comment, { exact: true }).fill(comment);
  await evaluate.getByLabel(P.evaluation.defendedOn, { exact: true }).fill(tashkentDay());
  await evaluate.getByRole("button", { name: P.evaluation.submit }).click();
  await expect(admin).toHaveURL(new RegExp(`/uz/projects/manage/${projectId}\\?evaluated=1$`));
  await expect(admin.getByText(P.evaluation.saved).filter({ visible: true })).toBeVisible();
  const evaluations = admin.getByRole("region", { name: P.evaluation.historyTitle });
  await expect(evaluations).toContainText(comment);
  await expect(evaluations).toContainText(P.evaluation.outcomes.passed);
  await expect(admin.getByRole("region", { name: P.evaluation.title }).getByText(P.evaluation.nothing)).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByLabel(P.manage.approve).filter({ visible: true }).check();
  await admin.getByRole("button", { name: P.manage.submit }).click();
  await expect(admin.getByText(P.manage.decided).filter({ visible: true })).toBeVisible();

  // Talaba xulosani o'z ish maydonida ko'radi (baholovchi ismi emas — «Ekspert yoki Admin»).
  await owner.goto(workspace);
  const ownerEvaluations = owner.getByRole("region", { name: P.evaluation.historyTitle });
  await expect(ownerEvaluations).toContainText(comment);
  await expect(ownerEvaluations).toContainText(P.evaluation.byStaff);

  // --- Admin: tanlov yaratadi (nomsiz — xato), qoralama talabaga ko'rinmaydi, qabulni ochadi ---
  await admin.goto("/uz/projects/competitions");
  await expect(admin.getByRole("heading", { level: 1, name: P.competitions.title })).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: P.competitions.form.create }).click();
  await expect(alert(admin)).toHaveText(P.errors.title);
  await admin.getByLabel(P.competitions.form.title, { exact: true }).filter({ visible: true }).fill(competitionTitle);
  await admin.getByLabel(P.competitions.form.description, { exact: true }).filter({ visible: true }).fill("Boshlang‘ich sinf ona tili darslari uchun ssenariylar tanlovi.");
  await admin.getByLabel(P.kinds.lesson_scenario, { exact: true }).filter({ visible: true }).check();
  await admin.getByLabel(P.competitions.form.startsOn, { exact: true }).filter({ visible: true }).fill(tashkentDay(-1));
  await admin.getByLabel(P.competitions.form.endsOn, { exact: true }).filter({ visible: true }).fill(tashkentDay(30));
  await admin.getByRole("button", { name: P.competitions.form.create }).click();
  await expect(admin).toHaveURL(/\/uz\/projects\/competitions\/[0-9a-f-]{36}\?created=1$/);
  await expect(admin.getByText(P.competitions.created).filter({ visible: true })).toBeVisible();
  const competition = path(admin);
  await expectNoAxeViolations(admin);
  await owner.goto(competition);
  await expect(owner.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await admin.getByRole("button", { name: P.competitions.transitions.open, exact: true }).click();
  await expect(admin.getByText(fill(P.competitions.statusChanged, { status: P.competitions.statuses.open })).filter({ visible: true })).toBeVisible();

  // --- Talaba: ochiq tanlovni ko'radi, qatnashadi, voz kechadi va qayta qatnashadi ---
  await owner.goto("/uz/projects");
  await owner.getByRole("link", { name: P.nav.competitions, exact: true }).click();
  await expect(owner.getByRole("heading", { level: 1, name: P.competitions.title })).toBeVisible();
  await owner.getByRole("link", { name: competitionTitle }).click();
  await expect(owner.getByRole("heading", { level: 1, name: competitionTitle })).toBeVisible();
  await expect(owner.getByText(P.kinds.lesson_scenario).filter({ visible: true }).first()).toBeVisible();
  await owner.getByLabel(P.competitions.project, { exact: true }).filter({ visible: true }).selectOption({ label: title });
  await expectNoAxeViolations(owner);
  await owner.getByRole("button", { name: P.competitions.enter }).click();
  await expect(owner.getByText(P.competitions.enteredNotice).filter({ visible: true })).toBeVisible();
  const entries = owner.getByRole("region", { name: P.competitions.entries });
  await expect(entries).toContainText(title);
  await expect(entries).toContainText(P.competitions.mine);
  await owner.getByRole("button", { name: fill(P.competitions.withdrawLabel, { title }) }).click();
  await expect(owner.getByText(P.competitions.withdrawnNotice).filter({ visible: true })).toBeVisible();
  await expect(owner.getByRole("region", { name: P.competitions.entries }).getByText(P.competitions.noEntries)).toBeVisible();
  await owner.getByLabel(P.competitions.project, { exact: true }).filter({ visible: true }).selectOption({ label: title });
  await owner.getByRole("button", { name: P.competitions.enter }).click();
  await expect(owner.getByText(P.competitions.enteredNotice).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(owner);

  // --- Admin: qatnashchi bor — qoralamaga qaytarilmaydi; yopadi, 1-o'rin va mukofot, natijani e'lon qiladi ---
  await admin.goto(competition);
  await expect(admin.getByText(P.competitions.draftLocked).filter({ visible: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: P.competitions.transitions.draft, exact: true }).filter({ visible: true })).toHaveCount(0);
  await admin.getByRole("button", { name: P.competitions.transitions.closed, exact: true }).click();
  await expect(admin.getByText(fill(P.competitions.statusChanged, { status: P.competitions.statuses.closed })).filter({ visible: true })).toBeVisible();
  await admin.getByLabel(P.competitions.place, { exact: true }).filter({ visible: true }).selectOption("1");
  await admin.getByLabel(P.competitions.award, { exact: true }).filter({ visible: true }).fill(award);
  await admin.getByRole("button", { name: fill(P.competitions.saveResultLabel, { title }) }).click();
  await expect(admin.getByText(P.competitions.resultSaved).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByRole("button", { name: P.competitions.transitions.finished, exact: true }).click();
  await expect(admin.getByText(fill(P.competitions.statusChanged, { status: P.competitions.statuses.finished })).filter({ visible: true })).toBeVisible();
  await expect(admin.getByText(P.competitions.noTransitions).filter({ visible: true })).toBeVisible();

  // --- Talaba natijani ko'radi: tanlov sahifasida va katalogdagi loyiha sahifasida ---
  const place = fill(P.project.place, { place: 1 });
  await owner.goto(competition);
  await expect(owner.getByText(P.competitions.finishedNotice).filter({ visible: true })).toBeVisible();
  const results = owner.getByRole("region", { name: P.competitions.results });
  await expect(results).toContainText(title);
  await expect(results).toContainText(place);
  await expect(results).toContainText(award);
  await expectNoAxeViolations(owner);
  await owner.goto(`/uz/projects/catalog/${projectId}`);
  const awards = owner.getByRole("region", { name: P.project.awards });
  await expect(awards).toContainText(competitionTitle);
  await expect(awards).toContainText(place);

  // --- Xaridor: sinov to'lovi bilan sotib oladi ---
  const buyer = await signedIn(browser, await student("pjc_buyer", "Elyor", "Xaridorov"));
  const catalogPage = `/uz/projects/catalog/${projectId}`;
  await buyer.goto(catalogPage);
  await buyer.getByRole("button", { name: fill(P.project.buy, { amount }) }).click();
  await expect(buyer).toHaveURL(/\/uz\/projects\/checkout\/[0-9a-f-]{36}$/);
  await buyer.getByRole("button", { name: P.checkout.payTest }).filter({ visible: true }).click();
  await expect(buyer).toHaveURL(new RegExp(`${catalogPage}\\?payment=paid$`));
  await expect(buyer.getByText(P.project.purchased).filter({ visible: true })).toBeVisible();
  const [file] = await accounts.query<{ id: string }>("select id::text from public.pj_files where project_id = $1 and removed_at is null", [projectId]);
  const fileUrl = `/api/projects/files/${file!.id}`;
  expect((await buyer.request.get(fileUrl)).status()).toBe(200);

  // --- Admin: barcha buyurtmalar; haqiqiy to'lovni qaytarish yo'q (izoh); sinov buyurtmasini qaytaradi ---
  await admin.goto("/uz/projects/payments");
  const orders = admin.getByRole("region", { name: P.refund.adminTitle });
  await expect(orders).toBeVisible();
  await expect(orders.getByText(P.refund.realBlocked)).toBeVisible();
  await expectNoAxeViolations(admin);
  await orders.getByRole("button", { name: fill(P.refund.buttonLabel, { title, name: "Elyor Xaridorov" }) }).click();
  await expect(admin).toHaveURL(/\/uz\/projects\/payments\?refunded=1$/);
  await expect(admin.getByText(P.refund.done).filter({ visible: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: fill(P.refund.buttonLabel, { title, name: "Elyor Xaridorov" }) }).filter({ visible: true })).toHaveCount(0);
  const [order] = await accounts.query<{ status: string; actor: string | null }>(
    "select o.status, (select a.actor_id::text from public.audit_logs a where a.action = 'payments.refunded' and a.entity_id = o.id::text) as actor from public.pj_orders o where o.project_id = $1 and o.status <> 'failed'",
    [projectId],
  );
  expect(order).toEqual({ status: "refunded", actor: await accounts.userId(await accounts.admin()) });

  // --- Xaridor: tarixda «Qaytarilgan», yuklab olish yopiq, katalogda yana narx ---
  await buyer.goto("/uz/projects/payments");
  await expect(buyer.getByText(P.payments.statuses.refunded, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(buyer.getByText(P.payments.refundedNote).filter({ visible: true })).toBeVisible();
  await expect(buyer.getByText(P.payments.entitled).filter({ visible: true })).toHaveCount(0);
  await expectNoAxeViolations(buyer);
  expect((await buyer.request.get(fileUrl)).status()).toBe(402);
  await buyer.goto(catalogPage);
  await expect(buyer.getByText(fill(P.project.price, { amount })).filter({ visible: true })).toBeVisible();
  await expect(buyer.getByText(P.project.purchased).filter({ visible: true })).toHaveCount(0);

  // Begona talaba (Admin emas) ko'rib chiqish sahifasini ochmaydi; tanlovni ko'radi, lekin boshqarish tugmalari yo'q.
  await buyer.goto(`/uz/projects/manage/${projectId}`);
  await expect(buyer.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await buyer.goto(competition);
  await expect(buyer.getByRole("heading", { level: 1, name: competitionTitle })).toBeVisible();
  await expect(buyer.getByRole("region", { name: P.competitions.manageTitle }).filter({ visible: true })).toHaveCount(0);

  // --- Telefon ekrani: 360 px, 4 til — yangi sahifalarda gorizontal aylanish yo'q ---
  const locales = [
    ["uz", uz.Projects],
    ["uz-Cyrl", uzCyrl.Projects],
    ["ru", ru.Projects],
    ["en", en.Projects],
  ] as const;
  for (const page of [owner, admin]) await page.setViewportSize({ width: 360, height: 780 });
  const local = (locale: string, href: string) => `/${locale}${href.replace(/^\/uz/, "")}`;
  for (const [locale, messages] of locales) {
    await owner.goto(`/${locale}/projects/competitions`);
    await expect(owner.getByRole("heading", { level: 1, name: messages.competitions.title })).toBeVisible();
    await expectNoHorizontalScroll(owner);
    await owner.goto(local(locale, competition));
    await expect(owner.getByRole("heading", { level: 1, name: competitionTitle })).toBeVisible();
    await expectNoHorizontalScroll(owner);
    await owner.goto(local(locale, workspace));
    await expect(owner.getByRole("region", { name: messages.evaluation.historyTitle })).toBeVisible();
    await expectNoHorizontalScroll(owner);
    await admin.goto(`/${locale}/projects/competitions`);
    await expect(admin.getByRole("heading", { level: 2, name: messages.competitions.create })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(local(locale, competition));
    await expect(admin.getByRole("heading", { level: 1, name: competitionTitle })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(`/${locale}/projects/manage/${projectId}`);
    await expect(admin.getByRole("region", { name: messages.evaluation.title })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(`/${locale}/projects/payments`);
    await expect(admin.getByRole("region", { name: messages.refund.adminTitle })).toBeVisible();
    await expectNoHorizontalScroll(admin);
  }
  await expectNoAxeViolations(admin);
  await expectNoAxeViolations(owner);
});
