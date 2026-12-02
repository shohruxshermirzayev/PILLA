import { totp } from "@pilla/supabase/test-support/api";
import { createClient } from "@supabase/supabase-js";
import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { syntheticPdf } from "./support/pdf";

/**
 * Admin portfoliosi (docs/ADMIN_PORTFOLIO_PDF_IMAGE_PREVIEW.md) — haqiqiy brauzer va haqiqiy Supabase bilan:
 * PDF yuklash → sahifa rasmlari brauzerda (pdf.js) → burish (sahifani yangilamasdan qayta chizish) → e'lon qilish;
 * takroriy fayl rad etiladi; ochiq sahifada faqat e'lon qilinganlar, guruhlar 4 tilda; qoralama, uning rasmi va
 * asl PDF kirmagan foydalanuvchiga yopiq; o'chirish. Sun'iy PDF'lar — haqiqiy hujjat ishlatilmaydi.
 *
 * Testlar ketma-ket. Yaratilgan yutuqlar va fayllar oxirida o'chiriladi (fayllar Storage API orqali).
 */
test.describe.configure({ mode: "serial" });

const p = uz.Portfolio;
let accounts: TestAccounts;
let adminUsername = "";
let totpSecret = "";
let lastStep = -1;
const created = new Set<string>();

interface TestDoc {
  title: string;
  pdf: Buffer;
  id: string;
  revision: string;
}
const empty = (): TestDoc => ({ title: "", pdf: Buffer.alloc(0), id: "", revision: "" });
const docs: Record<"published" | "rotated" | "draft", TestDoc> = { published: empty(), rotated: empty(), draft: empty() };

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminUsername = await accounts.admin();
  const s = accounts.suffix;
  docs.published = { title: `Sinov malaka oshirish ${s}`, pdf: syntheticPdf({ pages: 2, width: 595, height: 842, marker: `a${s}` }), id: "", revision: "" };
  docs.rotated = { title: `Sinov davlat mukofoti ${s}`, pdf: syntheticPdf({ pages: 1, width: 420, height: 600, marker: `b${s}` }), id: "", revision: "" };
  docs.draft = { title: `Sinov qoralama ${s}`, pdf: syntheticPdf({ pages: 1, width: 595, height: 842, marker: `c${s}` }), id: "", revision: "" };
});

test.afterAll(async () => {
  try {
    await removePortfolio([...created]);
  } finally {
    await accounts?.cleanup();
  }
});

/** Test yaratgan yutuqlar: fayllar Storage API orqali (to'g'ridan-to'g'ri o'chirish Storage trigger'i bilan taqiqlangan), keyin qatorlar. */
async function removePortfolio(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const storage = createClient(process.env.SUPABASE_API_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } }).storage;
  for (const id of ids) {
    const originals = await storage.from("portfolio-originals").list(id);
    const pdfs = (originals.data ?? []).map((entry) => `${id}/${entry.name}`);
    if (pdfs.length) await storage.from("portfolio-originals").remove(pdfs);
    const folders = await storage.from("portfolio-previews").list(id);
    for (const folder of folders.data ?? []) {
      const pages = await storage.from("portfolio-previews").list(`${id}/${folder.name}`);
      const images = (pages.data ?? []).map((entry) => `${id}/${folder.name}/${entry.name}`);
      if (images.length) await storage.from("portfolio-previews").remove(images);
    }
  }
  await accounts.query("delete from public.portfolio_achievements where id = any($1::uuid[])", [ids]);
}

async function freshCode(): Promise<string> {
  let step = Math.floor(Date.now() / 30_000);
  if (step <= lastStep) {
    await new Promise((resolve) => setTimeout(resolve, (lastStep + 1) * 30_000 - Date.now() + 500));
    step = Math.floor(Date.now() / 30_000);
  }
  lastStep = step;
  return totp(totpSecret);
}

/** Admin kiradi; birinchi marta TOTP sozlanadi, keyin kod bilan tasdiqlanadi. */
async function signInAdmin(page: Page): Promise<void> {
  const f = uz.Auth.fields;
  await page.goto("/uz/login");
  await page.getByLabel(f.username.label, { exact: true }).fill(adminUsername);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  if (!totpSecret) {
    await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.setup.title })).toBeVisible();
    await page.getByRole("button", { name: uz.Mfa.setup.start }).click();
    totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
    await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
    await page.getByRole("button", { name: uz.Mfa.setup.submit }).click();
  } else {
    await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.verify.title })).toBeVisible();
    await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
    await page.getByRole("button", { name: uz.Mfa.verify.submit }).click();
  }
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();
}

const status = (page: Page) => page.locator("[data-preview-status]");

/** Dizaynni ko'z bilan tekshirish uchun ixtiyoriy skrinshot (faqat PORTFOLIO_SCREENSHOT_DIR berilsa; CI'da yo'q). */
async function snapshot(page: Page, name: string): Promise<void> {
  const dir = process.env.PORTFOLIO_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

/** Admin yuklash formasi orqali yangi yutuq; yutuq sahifasining id va reviziyasi qaytadi. */
async function upload(page: Page, doc: { title: string; pdf: Buffer }, fields: { section: string; category: string; issuedOn: string; sortOrder: number }) {
  await page.goto("/uz/admin/portfolio");
  const form = page.locator('form[action="/api/admin/portfolio"]');
  await form.getByLabel(p.fields.title, { exact: true }).fill(doc.title);
  await form.getByLabel(p.fields.category, { exact: true }).selectOption(fields.category);
  await form.getByLabel(p.fields.section, { exact: true }).selectOption(fields.section);
  await form.locator('input[name="issuedOn"]').fill(fields.issuedOn);
  await form.locator('input[name="sortOrder"]').fill(String(fields.sortOrder));
  await form.locator('input[name="file"]').setInputFiles({ name: "hujjat.pdf", mimeType: "application/pdf", buffer: doc.pdf });
  await form.getByRole("button", { name: p.admin.upload, exact: true }).click();
}

async function waitReady(page: Page, rotation = "0"): Promise<void> {
  await expect(status(page)).toHaveAttribute("data-rotation", rotation);
  await expect(status(page)).toHaveAttribute("data-preview-status", "ready", { timeout: 60_000 });
}

/** Yutuq sahifasidagi birinchi sahifa rasmi manzili va uning haqiqiy o'lchami. */
async function firstPage(page: Page): Promise<{ src: string; width: number; height: number }> {
  const image = page.locator('img[src^="/api/portfolio/"]').first();
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  return image.evaluate((node: HTMLImageElement) => ({ src: node.getAttribute("src") ?? "", width: node.naturalWidth, height: node.naturalHeight }));
}

const idFromUrl = (page: Page) => /\/admin\/portfolio\/([0-9a-f-]{36})$/.exec(new URL(page.url()).pathname)?.[1] ?? "";

async function anonymous(browser: Browser): Promise<Page> {
  return (await browser.newContext({ locale: "uz-UZ" })).newPage();
}

test("Admin PDF yuklaydi: sahifa rasmlari brauzerda chiziladi va hujjat e'lon qilinadi", async ({ page }) => {
  await signInAdmin(page);
  await upload(page, docs.published, { section: "professional_development", category: "certificate", issuedOn: "2025-06-08", sortOrder: 150 });
  await expect(page).toHaveURL(/\/uz\/admin\/portfolio\/[0-9a-f-]{36}$/);
  docs.published.id = idFromUrl(page);
  created.add(docs.published.id);

  await waitReady(page);
  await expect(page.locator('ul li a img[src^="/api/portfolio/"]')).toHaveCount(2);
  docs.published.revision = (await firstPage(page)).src.split("/")[4] ?? "";
  await expect(status(page)).toHaveAttribute("data-portfolio-status", "draft");
  await page.getByRole("button", { name: p.admin.publish, exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-portfolio-status", "published");
  await expectNoAxeViolations(page);
  await snapshot(page, "admin-item");
  await page.goto("/uz/admin/portfolio");
  await expectNoAxeViolations(page);
  await snapshot(page, "admin-list");
});

test("yonboshlab skaner qilingan hujjat: burish sahifani yangilamasdan rasmlarni qayta chizadi", async ({ page }) => {
  await signInAdmin(page);
  await upload(page, docs.rotated, { section: "state_award", category: "diploma", issuedOn: "2019-09-14", sortOrder: 20 });
  docs.rotated.id = idFromUrl(page);
  created.add(docs.rotated.id);
  await waitReady(page);
  const before = await firstPage(page);
  expect(before.height).toBeGreaterThan(before.width);

  const rotation = page.locator("form").filter({ has: page.locator('select[name="rotation"]') });
  await rotation.locator('select[name="rotation"]').selectOption("90");
  await rotation.getByRole("button", { name: p.admin.rotate, exact: true }).click();
  // Sahifa qayta yuklanmaydi: holat "kutilmoqda" ga o'tadi va chizish o'zi qayta boshlanadi.
  await waitReady(page, "90");
  await expect(page.getByText(p.admin.preview.needsScript)).toHaveCount(0);
  const after = await firstPage(page);
  expect(after.width).toBeGreaterThan(after.height);
  docs.rotated.revision = after.src.split("/")[4] ?? "";

  await page.getByRole("button", { name: p.admin.publish, exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-portfolio-status", "published");
});

test("qoralama yuklanadi, lekin e'lon qilinmaydi; aynan shu faylni qayta yuklab bo'lmaydi", async ({ page }) => {
  await signInAdmin(page);
  await upload(page, docs.draft, { section: "international", category: "certificate", issuedOn: "2026-04-23", sortOrder: 50 });
  docs.draft.id = idFromUrl(page);
  created.add(docs.draft.id);
  await waitReady(page);
  docs.draft.revision = (await firstPage(page)).src.split("/")[4] ?? "";
  await expect(status(page)).toHaveAttribute("data-portfolio-status", "draft");

  // Takroriy fayl (xesh bir xil): yangi yutuq yaratilmaydi, mavjudiga havola beriladi.
  await upload(page, { title: `Takror ${accounts.suffix}`, pdf: docs.published.pdf }, { section: "other", category: "other", issuedOn: "", sortOrder: 0 });
  await expect(page).toHaveURL(/error=duplicate/);
  await expect(page.getByText(p.errors.duplicate)).toBeVisible();
  await page.getByRole("link", { name: p.admin.openExisting }).click();
  await expect(page).toHaveURL(new RegExp(`/uz/admin/portfolio/${docs.published.id}$`));
  const list = await accounts.query<{ n: number }>("select count(*)::int as n from public.portfolio_achievements where title like $1", [`Takror ${accounts.suffix}`]);
  expect(list[0]!.n).toBe(0);
});

test("ochiq sahifa: faqat e'lon qilinganlar, guruhlar tartibida; qoralama ko'rinmaydi", async ({ browser }) => {
  const page = await anonymous(browser);
  await page.goto("/uz/portfolio");
  await expect(page.getByRole("heading", { level: 1, name: p.owner.name })).toBeVisible();
  await expect(page.getByRole("heading", { name: docs.published.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: docs.rotated.title })).toBeVisible();
  await expect(page.getByText(docs.draft.title)).toHaveCount(0);

  // Guruhlar belgilangan tartibda: davlat mukofotlari malaka oshirishdan oldin.
  const headings = await page.locator("main h3").allTextContents();
  const state = headings.findIndex((text) => text.startsWith(p.fields.sections.state_award));
  const training = headings.findIndex((text) => text.startsWith(p.fields.sections.professional_development));
  expect(state).toBeGreaterThanOrEqual(0);
  expect(training).toBeGreaterThan(state);
  // Qoralamaning guruhi (xalqaro) — boshqa e'lon qilingan hujjat bo'lmasa — umuman chiqmaydi.
  const intl = await page.locator(`#section-international`).count();
  if (intl) await expect(page.locator("#section-international").getByText(docs.draft.title)).toHaveCount(0);

  // Mundarija guruhga olib boradi.
  await page.getByRole("navigation", { name: p.public.contents }).getByRole("link", { name: new RegExp(p.fields.sections.state_award) }).click();
  await expect(page).toHaveURL(/#section-state-award$/);

  // Kartochka rasmi yuklanadi (optimallashtirilgan nusxa).
  const thumb = page.getByRole("img", { name: p.gallery.pageAlt.replace("{title}", docs.published.title).replace("{page}", "1") });
  await expect.poll(() => thumb.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await expectNoAxeViolations(page);

  // Qorong'i mavzu.
  await page.evaluate(() => localStorage.setItem("pilla-theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectNoAxeViolations(page);
  await page.context().close();
});

test("hujjat sahifasi: barcha sahifalar, kattalashtirish oynasi (← → Esc), orqaga qaytish", async ({ browser }) => {
  const page = await anonymous(browser);
  await page.goto(`/uz/portfolio/${docs.published.id}`);
  await expect(page.getByRole("heading", { level: 1, name: docs.published.title })).toBeVisible();
  const thumbs = page.locator("main ul li a");
  await expect(thumbs).toHaveCount(2);
  await thumbs.first().click();
  const dialog = page.getByRole("dialog", { name: docs.published.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(p.gallery.page.replace("{page}", "1").replace("{total}", "2"))).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByText(p.gallery.page.replace("{page}", "2").replace("{total}", "2"))).toBeVisible();
  // Oxirgi sahifada "→" o'chadi: fokus oynadan tushib qolmasligi kerak.
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  await expect(dialog.getByText(p.gallery.page.replace("{page}", "1").replace("{total}", "2"))).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(thumbs.first()).toBeFocused();
  await expectNoAxeViolations(page);
  await page.getByRole("link", { name: new RegExp(p.public.back) }).click();
  await expect(page).toHaveURL(/\/uz\/portfolio$/);
  await page.context().close();
});

test("kirmagan foydalanuvchi: qoralama sahifasi, uning rasmi va asl PDF yopiq; Admin bo'limi ochilmaydi", async ({ browser }) => {
  const page = await anonymous(browser);
  await page.goto(`/uz/portfolio/${docs.draft.id}`);
  await expect(page.getByRole("heading", { name: uz.NotFound.title })).toBeVisible();
  await expect(page.getByText(docs.draft.title)).toHaveCount(0);

  const request = page.context().request;
  expect((await request.get(`/api/portfolio/${docs.draft.id}/${docs.draft.revision}/1`)).status()).toBe(404);
  expect((await request.get(`/api/portfolio/${docs.published.id}/${docs.published.revision}/1`)).status()).toBe(200);
  expect((await request.get(`/api/portfolio/${docs.published.id}/${docs.published.revision}/3`)).status()).toBe(404);
  expect((await request.get(`/api/admin/portfolio/${docs.published.id}/original`)).status()).toBe(404);
  expect((await request.get(`/api/admin/portfolio/${docs.draft.id}/original`)).status()).toBe(404);
  // Rasm optimallashtiruvchisi qoralama rasmini ham bermaydi (ichki so'rov cookie'siz).
  const optimized = await request.get(`/_next/image?url=${encodeURIComponent(`/api/portfolio/${docs.draft.id}/${docs.draft.revision}/1`)}&w=640&q=75`);
  expect(optimized.ok()).toBe(false);

  await page.goto("/uz/admin/portfolio");
  await expect(page).toHaveURL(/\/uz\/login/);
  await page.context().close();
});

test("ochiq sahifa 4 tilda va telefon ekranida (360 px)", async ({ browser }) => {
  const page = await anonymous(browser);
  for (const [locale, messages] of [
    ["uz", uz],
    ["uz-Cyrl", uzCyrl],
    ["ru", ru],
    ["en", en],
  ] as const) {
    await page.goto(`/${locale}/portfolio`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Portfolio.owner.name })).toBeVisible();
    await expect(page.locator("main h3").filter({ hasText: messages.Portfolio.fields.sections.professional_development })).toBeVisible();
    await expect(page.locator("main h3").filter({ hasText: messages.Portfolio.fields.sections.state_award })).toBeVisible();
  }
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/uz/portfolio");
  await expectNoHorizontalScroll(page);
  await page.goto(`/uz/portfolio/${docs.published.id}`);
  await expectNoHorizontalScroll(page);
  await page.context().close();
});

test("Admin qoralamani o'chiradi: qator va fayllar yo'qoladi", async ({ page }) => {
  await signInAdmin(page);
  await page.goto(`/uz/admin/portfolio/${docs.draft.id}`);
  const form = page.getByRole("form", { name: `${p.admin.delete}: ${docs.draft.title}` });
  await form.getByLabel(p.admin.deleteConfirm).check();
  await form.getByRole("button", { name: p.admin.delete, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/admin\/portfolio\?deleted=1$/);
  await expect(page.getByText(p.admin.deleted)).toBeVisible();
  await expect(page.getByRole("link", { name: docs.draft.title })).toHaveCount(0);
  const rows = await accounts.query<{ n: number }>("select count(*)::int as n from public.portfolio_achievements where id = $1", [docs.draft.id]);
  expect(rows[0]!.n).toBe(0);
  const objects = await accounts.query<{ n: number }>("select count(*)::int as n from storage.objects where name like $1", [`${docs.draft.id}/%`]);
  expect(objects[0]!.n).toBe(0);
  created.delete(docs.draft.id);
});
