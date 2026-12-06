import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";
import { moduleCardName } from "./support/modules";

/**
 * L-2 — Loyihalar moduli, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase):
 * talaba loyiha yaratadi, fayl yuklaydi (noto'g'ri ichli fayl rad etiladi), hammuallif taklif qiladi, ikkalasi rozilik
 * beradi, topshiradi; Admin izohsiz qaytara olmaydi, izoh bilan qaytaradi; talaba tuzatib qayta topshiradi; Admin
 * tasdiqlaydi (katalogga chiqadi). Xaridor to'lovsiz yuklab ololmaydi (402), sinov to'lovi muvaffaqiyatsiz bo'lsa
 * ham ololmaydi, tasdiqlangan sinov to'lovidan keyin oladi. Admin statistikasida haqiqiy va sinov to'lovlari alohida.
 * Qulaylik (axe) va telefon ekrani (360 px, 4 til). Matnlar tarjima fayllaridan.
 *
 * To'lov — FAQAT sinov rejimi (pul yechilmaydi): muhitda PAYMENTS_TEST_MODE=on, Supabase lokal va bazada sinov rejimi
 * yoqilgan (testdan keyin avvalgi holatiga qaytariladi).
 */
test.describe.configure({ mode: "serial" });

const P = uz.Projects;
let accounts: TestAccounts;
let previousTestMode = false;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const amount = new Intl.NumberFormat("uz", { maximumFractionDigits: 0 }).format(10000);
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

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
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

async function student(label: string): Promise<string> {
  const username = await accounts.activeUser(label);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(username)]);
  return username;
}

const path = (page: Page) => page.url().replace(/\?.*$/, "").replace(/^https?:\/\/[^/]+/, "");

test("talaba → Admin → katalog → sinov to'lovi → yuklab olish; statistika", async ({ browser }) => {
  const title = `Ona tili darslari uchun elektron modul ${accounts.suffix}`;
  const ownerName = await student("pj_owner");
  const coauthorName = await student("pj_coauthor");
  const owner = await signedIn(browser, ownerName);

  // Eslatma: Next.js avval ochilgan sahifani yashirin holatda saqlaydi — takrorlanadigan sahifalarda faqat ko'rinadigan element.
  // Hisob sahifasidagi modul kartochkasidan bo'limga.
  await owner.getByRole("link", { name: moduleCardName(uz.Home.modules.projects.name) }).click();
  await expect(owner).toHaveURL(/\/uz\/projects$/);
  await expect(owner.getByRole("heading", { level: 1, name: P.title })).toBeVisible();
  await expect(owner.getByText(P.home.empty)).toBeVisible();
  await expectNoAxeViolations(owner);

  // Loyiha yaratish: nom, yo'nalish, mazmun, maqsad, yuklab olishga ruxsat.
  await owner.getByRole("link", { name: P.home.create }).click();
  await expect(owner.getByRole("heading", { level: 1, name: P.form.newTitle })).toBeVisible();
  await owner.getByLabel(P.form.title, { exact: true }).fill(title);
  await owner.getByLabel(P.form.kind, { exact: true }).selectOption("e_module");
  await owner.getByLabel(P.form.summary, { exact: true }).fill("Boshlang‘ich sinflar uchun interaktiv mashqlar to‘plami.");
  await owner.getByLabel(P.form.body, { exact: true }).fill("Maqsad: o‘quvchilarning imlo ko‘nikmasini mustahkamlash.\n\nTuzilishi: 5 ta mavzu.");
  await owner.getByLabel(P.form.allowDownload).check();
  await expectNoAxeViolations(owner);
  await owner.getByRole("button", { name: P.form.create }).click();
  await expect(owner).toHaveURL(/\/uz\/projects\/[0-9a-f-]{36}\?created=1$/);
  await expect(owner.getByText(P.form.created)).toBeVisible();
  const workspace = path(owner);
  const projectId = workspace.split("/").pop()!;

  // Fayl: ichi kengaytmasiga mos kelmasa (PNG nomli PDF) server rad etadi; to'g'ri PDF qabul qilinadi.
  const fileInput = owner.locator("input[type=file]");
  await fileInput.setInputFiles({ name: "rasm.png", mimeType: "image/png", buffer: PDF });
  await expect(owner.getByText(P.files.errors.type)).toBeVisible();
  await fileInput.setInputFiles({ name: "modul-taqdimot.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(owner.getByText(P.files.uploaded)).toBeVisible();
  await expect(owner.getByText("modul-taqdimot.pdf").first()).toBeVisible();
  // Loyihada fayl bitta (rad etilgani Storage'da ham qolmagan).
  const stored = await accounts.query<{ n: number }>("select count(*)::int as n from storage.objects where bucket_id = 'project-files' and name like $1", [`${projectId}/%`]);
  expect(stored[0]!.n).toBe(1);

  // Hammuallif taklif qilinadi va qabul qiladi.
  await owner.getByLabel(P.people.inviteLabel).fill(coauthorName);
  await owner.getByRole("button", { name: P.people.invite, exact: true }).click();
  await expect(owner.getByText(P.people.invited)).toBeVisible();
  const coauthor = await signedIn(browser, coauthorName);
  await coauthor.goto("/uz/projects");
  await expect(coauthor.getByText(fill(P.home.invitationText, { title }))).toBeVisible();
  await coauthor.getByRole("button", { name: P.home.accept, exact: true }).click();
  await expect(coauthor.getByRole("link", { name: fill(P.home.open, { title }) })).toBeVisible();
  await coauthor.goto(workspace);
  await coauthor.getByLabel(P.consent.agree).check();
  await coauthor.getByRole("button", { name: P.consent.give }).click();
  await expect(coauthor.getByText(P.consent.given)).toBeVisible();

  // Egasi rozilik beradi va topshiradi.
  await owner.reload();
  await owner.getByLabel(P.consent.agree).check();
  await owner.getByRole("button", { name: P.consent.give }).click();
  await expect(owner.getByText(P.consent.given)).toBeVisible();
  await expectNoAxeViolations(owner);
  await owner.getByRole("button", { name: P.submit.submit, exact: true }).click();
  await expect(owner.getByText(P.submit.waiting)).toBeVisible();

  // Admin: navbatda; izohsiz qaytarish rad etiladi; izoh bilan qaytaradi.
  const admin = await signedIn(browser, await accounts.admin());
  await admin.goto("/uz/projects/manage");
  await expect(admin.getByRole("heading", { level: 1, name: P.manage.title })).toBeVisible();
  await admin.getByLabel(P.manage.search).fill(accounts.suffix);
  await admin.getByRole("button", { name: P.manage.apply }).click();
  await expectNoAxeViolations(admin);
  await admin.getByRole("link", { name: title }).click();
  await expect(admin.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(admin.getByText("modul-taqdimot.pdf").first()).toBeVisible();
  await expectNoAxeViolations(admin);
  await admin.getByLabel(P.manage.requestChanges).check();
  await admin.getByRole("button", { name: P.manage.submit }).click();
  await expect(admin.locator("form [role=alert]")).toHaveText(P.errors.note);
  const note = "Har bir mavzu uchun baholash mezonlarini qo‘shing.";
  await admin.getByLabel(P.manage.note, { exact: true }).fill(note);
  await admin.getByRole("button", { name: P.manage.submit }).click();
  await expect(admin.getByText(P.manage.decided)).toBeVisible();

  // Talaba: izoh ko'rinadi; tuzatadi va qayta topshiradi.
  await owner.goto(workspace);
  await expect(owner.getByText(P.submit.changesRequested)).toBeVisible();
  await expect(owner.getByText(note).first()).toBeVisible();
  await owner.getByLabel(P.form.summary, { exact: true }).fill("Boshlang‘ich sinflar uchun interaktiv mashqlar va baholash mezonlari.");
  await owner.getByRole("button", { name: P.form.save, exact: true }).click();
  await expect(owner.getByText(P.form.saved)).toBeVisible();
  await owner.getByLabel(P.submit.changeNote).fill("Baholash mezonlari qo‘shildi.");
  await owner.getByRole("button", { name: P.submit.submit, exact: true }).click();
  await expect(owner.getByText(P.submit.waiting)).toBeVisible();

  // Admin tasdiqlaydi — katalogga chiqadi; tarix va versiyalar ko'rinadi.
  await admin.goto(`/uz/projects/manage/${projectId}`);
  await admin.getByLabel(P.manage.approve).check();
  await admin.getByRole("button", { name: P.manage.submit }).click();
  await expect(admin.getByText(P.manage.decided)).toBeVisible();
  await admin.reload();
  await expect(admin.getByText(P.manage.listed).first()).toBeVisible();
  await expect(admin.getByRole("region", { name: P.versions.title }).getByRole("listitem")).toHaveCount(2);

  // Xaridor: katalogdan topadi; to'lovsiz yuklab ololmaydi.
  const buyer = await signedIn(browser, await student("pj_buyer"));
  await buyer.goto("/uz/projects/catalog");
  await expect(buyer.getByRole("heading", { level: 1, name: P.catalog.title })).toBeVisible();
  await buyer.getByLabel(P.catalog.searchLabel).fill(accounts.suffix);
  await buyer.getByRole("button", { name: P.catalog.apply }).click();
  await expectNoAxeViolations(buyer);
  await buyer.getByRole("link", { name: title }).click();
  await expect(buyer.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(buyer.getByText(fill(P.project.price, { amount }))).toBeVisible();
  await expect(buyer.getByRole("link", { name: fill(P.files.downloadLabel, { name: "modul-taqdimot.pdf" }) })).toHaveCount(0);
  const [file] = await accounts.query<{ id: string }>("select id::text from public.pj_files where project_id = $1 and removed_at is null", [projectId]);
  const fileUrl = `/api/projects/files/${file!.id}`;
  expect((await buyer.request.get(fileUrl)).status()).toBe(402);
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(fileUrl)).status()).toBe(401);
  await anonymous.close();
  await expect(buyer.getByText(P.project.testModeNotice)).toBeVisible();
  await expectNoAxeViolations(buyer);
  const catalogPage = path(buyer);

  // Muvaffaqiyatsiz sinov to'lovi — huquq berilmaydi.
  await buyer.getByRole("button", { name: fill(P.project.buy, { amount }) }).click();
  await expect(buyer).toHaveURL(/\/uz\/projects\/checkout\/[0-9a-f-]{36}$/);
  await expect(buyer.getByText(P.checkout.testBanner).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(buyer);
  await buyer.getByRole("button", { name: P.checkout.failTest }).filter({ visible: true }).click();
  await expect(buyer).toHaveURL(new RegExp(`${catalogPage}\\?payment=failed$`));
  await expect(buyer.getByText(P.project.failed)).toBeVisible();
  expect((await buyer.request.get(fileUrl)).status()).toBe(402);

  // Tasdiqlangan sinov to'lovi — yuklab olish ochiladi.
  await buyer.getByRole("button", { name: fill(P.project.buy, { amount }) }).click();
  await expect(buyer.getByText(P.checkout.testBanner).filter({ visible: true })).toBeVisible();
  await buyer.getByRole("button", { name: P.checkout.payTest }).filter({ visible: true }).click();
  await expect(buyer).toHaveURL(new RegExp(`${catalogPage}\\?payment=paid$`));
  await expect(buyer.getByText(P.project.paid)).toBeVisible();
  await expect(buyer.getByText(P.project.purchased)).toBeVisible();
  await expect(buyer.getByRole("link", { name: fill(P.files.downloadLabel, { name: "modul-taqdimot.pdf" }) })).toBeVisible();
  const download = await buyer.request.get(fileUrl);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toBe("application/pdf");
  expect(download.headers()["content-disposition"]).toContain("modul-taqdimot.pdf");
  expect(download.headers()["x-content-type-options"]).toBe("nosniff");
  expect(Buffer.from(await download.body()).equals(PDF)).toBe(true);
  // Bitta to'lov — bitta huquq; ikkinchi xarid tugmasi yo'q.
  await expect(buyer.getByRole("button", { name: fill(P.project.buy, { amount }) })).toHaveCount(0);

  // To'lovlar tarixi: ikki buyurtma (muvaffaqiyatsiz va to'langan), sinov deb belgilangan.
  await buyer.goto("/uz/projects/payments");
  await expect(buyer.getByRole("heading", { level: 1, name: P.payments.title })).toBeVisible();
  await expect(buyer.getByText(P.payments.statuses.paid, { exact: true })).toBeVisible();
  await expect(buyer.getByText(P.payments.statuses.failed, { exact: true })).toBeVisible();
  await expect(buyer.getByText(P.payments.providers.test).first()).toBeVisible();
  await expectNoAxeViolations(buyer);

  // Admin: statistika — haqiqiy daromad yo'q (provayder ulanmagan), sinov to'lovi alohida.
  await admin.goto("/uz/projects/stats");
  await expect(admin.getByRole("heading", { level: 1, name: P.stats.title })).toBeVisible();
  await expect(admin.getByText(P.stats.noRealProvider)).toBeVisible();
  await expect(admin.getByRole("region", { name: P.stats.test })).toContainText(amount);
  await expect(admin.getByRole("region", { name: P.stats.recentOrders })).toContainText(title);
  await expectNoAxeViolations(admin);

  // Admin (moderator) topshirilgan versiya faylini yuklab oladi; begona talaba — yo'q.
  expect((await admin.request.get(fileUrl)).status()).toBe(200);
  const stranger = await signedIn(browser, await student("pj_stranger"));
  expect((await stranger.request.get(fileUrl)).status()).toBe(402);
  // Begona talaba boshqaning ish maydonini va moderatsiya sahifasini ochib bo'lmaydi (sahifa «topilmadi»).
  await stranger.goto(workspace);
  await expect(stranger.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  await expect(stranger.getByText(note)).toHaveCount(0);
  for (const href of ["/uz/projects/manage", `/uz/projects/manage/${projectId}`, "/uz/projects/stats"]) {
    await stranger.goto(href);
    await expect(stranger.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  }

  // Telefon ekrani: 360 px, 4 til — gorizontal aylanish yo'q.
  const locales = [
    ["uz", uz.Projects],
    ["uz-Cyrl", uzCyrl.Projects],
    ["ru", ru.Projects],
    ["en", en.Projects],
  ] as const;
  for (const page of [owner, buyer, admin]) await page.setViewportSize({ width: 360, height: 780 });
  for (const [locale, messages] of locales) {
    await owner.goto(`/${locale}${workspace.replace(/^\/uz/, "")}`);
    await expect(owner.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expectNoHorizontalScroll(owner);
    await buyer.goto(`/${locale}${catalogPage.replace(/^\/uz/, "")}`);
    await expect(buyer.getByText(messages.project.purchased)).toBeVisible();
    await expectNoHorizontalScroll(buyer);
    await buyer.goto(`/${locale}/projects/catalog`);
    await expect(buyer.getByRole("heading", { level: 1, name: messages.catalog.title })).toBeVisible();
    await expectNoHorizontalScroll(buyer);
    await buyer.goto(`/${locale}/projects/payments`);
    await expectNoHorizontalScroll(buyer);
    await admin.goto(`/${locale}/projects/manage`);
    await expect(admin.getByRole("heading", { level: 1, name: messages.manage.title })).toBeVisible();
    await expectNoHorizontalScroll(admin);
    await admin.goto(`/${locale}/projects/manage/${projectId}`);
    await expectNoHorizontalScroll(admin);
    await admin.goto(`/${locale}/projects/stats`);
    await expect(admin.getByRole("heading", { level: 1, name: messages.stats.title })).toBeVisible();
    await expectNoHorizontalScroll(admin);
  }
  await expectNoAxeViolations(owner);
});

// Sekin qurilma (protsessor 8 marta sekinlashtirilgan): sahifa ochilishi bilan yozilgan matn React gidratatsiyasida
// yo'qolmaydi va eski matn bilan qo'shilib ketmaydi — maydon gidratatsiya tugaguncha faqat o'qiladi. Bu himoyasiz
// holatda «yangi + eski» yoki «faqat eski» qiymat 5 urinishdan 5 tasida takrorlangan.
test("sekin qurilmada sahifa ochilishi bilan yozilgan matn buzilmaydi", async ({ browser }) => {
  const owner = await signedIn(browser, await student("pj_slow"));
  await owner.goto("/uz/projects/new");
  await owner.getByLabel(P.form.title, { exact: true }).fill(`Sekin qurilma ${accounts.suffix}`);
  await owner.getByLabel(P.form.kind, { exact: true }).selectOption("e_module");
  await owner.getByLabel(P.form.summary, { exact: true }).fill("Eski qisqacha mazmun.");
  await owner.getByRole("button", { name: P.form.create }).click();
  await expect(owner).toHaveURL(/\/uz\/projects\/[0-9a-f-]{36}\?created=1$/);
  const workspace = path(owner);
  const cdp = await owner.context().newCDPSession(owner);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 8 });
  try {
    for (const attempt of [1, 2, 3]) {
      await owner.goto(workspace, { waitUntil: "commit" });
      const summary = owner.getByLabel(P.form.summary, { exact: true });
      await summary.fill(`Yangi qisqacha mazmun ${attempt}.`);
      await owner.waitForTimeout(1_500);
      await expect(summary).toHaveValue(`Yangi qisqacha mazmun ${attempt}.`);
    }
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
});
