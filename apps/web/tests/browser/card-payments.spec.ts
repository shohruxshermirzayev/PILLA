import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * L-2 — karta orqali qo'lda to'lov, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase), docs/payments/CARD-RECEIPT-PAYMENTS.md:
 * xaridor to'lov oynasida summa va kartani ko'radi, chek yuklaydi; AI Mentor faqat dastlabki tekshiradi va Adminga
 * bildirishnoma yuboradi; Admin noto'g'ri summali chekni sabab bilan rad etadi; xaridor sababni ko'radi, o'sha chekni
 * qayta yubora olmaydi, to'g'ri chekni yuboradi; Admin «bankda tekshirdim» belgisisiz tasdiqlay olmaydi, belgi bilan
 * tasdiqlaydi; shundan keyingina yuklab olish ochiladi. Begona foydalanuvchi chekni ko'ra olmaydi.
 *
 * Faqat SOXTA ma'lumot: karta 4111 1111 1111 1111 (playwright.config.ts), cheklar shu testda yasalgan namuna rasmlar.
 * AI tekshiruvi ixtiyoriy (`AI_SERVICE_URL`): bo'lmasa chek «AI tekshira olmadi» belgisi bilan Adminga boradi.
 * Video: `PILLA_RECORD_VIDEO=<papka>` — xaridor va Admin oynalari alohida yoziladi (user.webm, admin.webm).
 */
test.describe.configure({ mode: "serial" });

const P = uz.Payments;
const N = uz.Notifications;
const aiOn = Boolean(process.env.AI_SERVICE_URL);
const videoDir = process.env.PILLA_RECORD_VIDEO || "";
let accounts: TestAccounts;
let previousCardMode = false;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const amount = `${new Intl.NumberFormat("uz", { maximumFractionDigits: 0 }).format(10000)} soʻm`;
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  const [row] = await accounts.query<{ on: boolean }>("select card_payments_enabled as on from private.pj_settings");
  previousCardMode = row?.on === true;
  await accounts.query("select public.pj_set_card_payments(true)");
});
test.afterAll(async () => {
  try {
    await accounts?.query("select public.pj_set_card_payments($1)", [previousCardMode]);
  } finally {
    await accounts?.cleanup();
  }
});

/** Bazadagi funksiyani foydalanuvchi (aal2 seans) yoki server (service_role) nomidan — ilova yo'lining o'zi. */
async function as<T extends object>(who: string | "service", sql: string, params: unknown[] = []): Promise<T[]> {
  await accounts.query("begin");
  try {
    const service = who === "service";
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(service ? { role: "service_role" } : { sub: who, role: "authenticated", aal: "aal2" }),
    ]);
    await accounts.query(`set local role ${service ? "service_role" : "authenticated"}`);
    const rows = await accounts.query<T>(sql, params);
    await accounts.query("commit");
    return rows;
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

async function student(label: string, first: string, last: string): Promise<{ username: string; id: string }> {
  const username = await accounts.activeUser(label);
  const id = await accounts.userId(username);
  await accounts.query("update public.profiles set first_name = $2, last_name = $3 where id = $1", [id, first, last]);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);
  return { username, id };
}

/** Katalogdagi loyiha (L-2 oqimi qisqartirilgan: yaratish → haqiqiy fayl Storage'da → rozilik → topshirish → Admin tasdig'i). */
async function catalogProject(authorId: string, adminId: string, title: string): Promise<{ projectId: string; fileId: string }> {
  const [project] = await as<{ id: string }>(authorId, "select * from public.pj_save_project($1, $2, $3, $4, $5, $6, $7)", [
    null,
    null,
    "methodical_guide",
    title,
    "Boshlangʻich sinf oʻqituvchilari uchun metodik qoʻllanma.",
    "Maqsad: nutq madaniyatini rivojlantirish.",
    true,
  ]);
  const projectId = project!.id;
  const fileId = randomUUID();
  const path = `${projectId}/${fileId}.pdf`;
  const url = process.env.SUPABASE_API_URL!;
  const key = process.env.SUPABASE_SECRET_KEY!;
  const stored = await fetch(`${url}/storage/v1/object/project-files/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/pdf" },
    body: PDF,
  });
  expect(stored.status).toBe(200);
  const sha = (await import("node:crypto")).createHash("sha256").update(PDF).digest("hex");
  await as("service", "select public.pj_register_upload($1, $2, $3, $4, $5)", [authorId, path, sha, "application/pdf", PDF.length]);
  await as(authorId, "select public.pj_add_file($1, $2, $3, $4)", [projectId, fileId, path, "qollanma.pdf"]);
  await as(authorId, "select public.pj_give_consent($1)", [projectId]);
  const [revision] = await accounts.query<{ revision: number }>("select revision from public.pj_projects where id = $1", [projectId]);
  await as(authorId, "select public.pj_submit_project($1, $2, $3)", [projectId, revision!.revision, null]);
  const [version] = await accounts.query<{ id: string }>("select id from public.pj_versions where project_id = $1 and decision = 'pending'", [projectId]);
  await as(adminId, "select public.pj_decide_version($1, $2, $3)", [version!.id, "approved", null]);
  return { projectId, fileId };
}

/** Namuna chek (soxta bank, soxta karta), joriy Toshkent vaqti bilan — PNG. */
async function sampleReceipt(browser: Browser, receipt: { status: string; amount: string; txn: string }): Promise<Buffer> {
  const when = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date())
    .replace(",", "");
  const context = await browser.newContext({ viewport: { width: 540, height: 760 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.setContent(`<html><body style="font-family: Arial, sans-serif; font-size: 22px; padding: 32px; background: #fff; color: #111">
    <div style="font-size: 30px; font-weight: bold; margin-bottom: 20px">SINOV BANK (namuna)</div>
    <p>${receipt.status}</p><p>Summa: ${receipt.amount} so'm</p><p>Komissiya: 0 so'm</p>
    <p>Qabul qiluvchi karta: 4111 11** **** 1111</p><p>Jo'natuvchi karta: 8600 00** **** 0000</p>
    <p>Sana: ${when}</p><p>Tranzaksiya ID: ${receipt.txn}</p>
    <p style="color:#666; font-size: 16px">Bu sinov uchun yaratilgan namuna chek</p></body></html>`);
  const image = await page.screenshot();
  await context.close();
  return image;
}

const contexts: { context: BrowserContext; name: string; page: Page }[] = [];

async function signedIn(browser: Browser, username: string, video?: string): Promise<Page> {
  if (video && videoDir) mkdirSync(videoDir, { recursive: true });
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
    ...(video && videoDir ? { recordVideo: { dir: videoDir, size: { width: 1280, height: 800 } }, viewport: { width: 1280, height: 800 } } : {}),
  });
  const page = await context.newPage();
  if (video) contexts.push({ context, name: video, page });
  await page.goto("/uz/login");
  await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).filter({ visible: true }).fill(username);
  await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).filter({ visible: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

/** Videoda ko'rinishi uchun qisqa to'xtash (faqat video yozilganda). */
const pause = (page: Page, ms = 900) => (videoDir ? page.waitForTimeout(ms) : Promise.resolve());
/** Video yozilganda asosiy holatlarning to'liq sahifa rasmi (tekshirish uchun). */
const shot = async (page: Page, name: string) => {
  if (videoDir) await page.screenshot({ path: `${videoDir}/${name}.png`, fullPage: true });
};

test("karta orqali to'lov: chek → AI dastlabki tekshiruv → Admin rad etadi → qayta yuborish → Admin tasdiqlaydi → yuklab olish", async ({ browser }) => {
  test.setTimeout(300_000);
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);
  const author = await student("cp_author", "Bobur", "Karimov");
  const buyer = await student("cp_buyer", "Elyor", "Xaridorov");
  const stranger = await student("cp_other", "Sardor", "Begona");
  const title = `Ona tili darslari uchun qoʻllanma ${accounts.suffix}`;
  const { projectId, fileId } = await catalogProject(author.id, adminId, title);
  const fileUrl = `/api/projects/files/${fileId}`;

  const wrongAmount = await sampleReceipt(browser, { status: "O'tkazma muvaffaqiyatli bajarildi", amount: "1 000", txn: "7781234999" });
  const correct = await sampleReceipt(browser, { status: "O'tkazma muvaffaqiyatli bajarildi", amount: "10 000", txn: "7781235555" });

  // --- Xaridor: to'lov oynasi — summa, karta (nusxa olish), yo'riqnoma, aloqa ---
  const user = await signedIn(browser, buyer.username, "user");
  await user.goto(`/uz/projects/catalog/${projectId}`);
  await expect(user.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // To'lovsiz yuklab olish yo'q (havola ham, fayl manzili ham — 402).
  expect((await user.request.get(fileUrl)).status()).toBe(402);
  await pause(user);
  await user.getByRole("button", { name: fill(P.card.open, { amount }) }).click();
  const dialog = user.getByRole("dialog", { name: P.card.title });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(amount, { exact: true })).toBeVisible();
  await expect(dialog.getByText("4111 1111 1111 1111", { exact: true })).toBeVisible();
  await expect(dialog.getByText(fill(P.card.holder, { name: "PILLA TEST" }))).toBeVisible();
  await expect(dialog.getByRole("link", { name: "+998900000000" })).toHaveAttribute("href", "tel:+998900000000");
  await expect(dialog.getByRole("link", { name: "@pilla_test_admin" })).toHaveAttribute("href", "https://t.me/pilla_test_admin");
  await dialog.getByRole("button", { name: P.card.copy }).click();
  await expect(dialog.getByText(P.card.copied)).toBeVisible();
  expect(await user.evaluate(() => navigator.clipboard.readText())).toBe("4111111111111111");
  await expectNoAxeViolations(user);
  await shot(user, "user-modal");
  await pause(user, 1500);

  // Noto'g'ri tur (brauzerda) va noto'g'ri summali chek yuboriladi.
  const fileInput = dialog.locator("input[type=file]");
  await fileInput.setInputFiles({ name: "chek.txt", mimeType: "text/plain", buffer: Buffer.from("chek emas") });
  await dialog.getByRole("button", { name: P.card.submit }).click();
  await expect(dialog.getByText(P.errors.type)).toBeVisible();
  await fileInput.setInputFiles({ name: "chek-1.png", mimeType: "image/png", buffer: wrongAmount });
  await pause(user);
  await dialog.getByRole("button", { name: P.card.submit }).click();
  await expect(dialog.getByText(P.card.submitted)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator("[aria-current=step]")).toHaveText(P.stages.admin_review);
  await expect(dialog.getByText(P.stageHints.admin_review)).toBeVisible();
  // Chek tekshirilayotganda ikkinchisini yuborib bo'lmaydi.
  await expect(dialog.locator("input[type=file]")).toHaveCount(0);
  await pause(user, 1500);
  await dialog.getByRole("button", { name: P.card.close }).click();
  await expect(user.getByText(`${P.card.statusTitle}: ${P.stages.admin_review}`)).toBeVisible();

  const [first] = await accounts.query<{ id: string; status: string; flags: string[]; object_path: string }>(
    "select id, status, flags, object_path from public.pj_card_receipts where user_id = $1",
    [buyer.id],
  );
  expect(first!.status).toBe("admin_review");
  expect(first!.flags).toContain(aiOn ? "amount_mismatch" : "ai_unavailable");
  // Fayl nomi xavfsiz: foydalanuvchi/buyurtma/tasodifiy id — asl nom saqlanmaydi.
  expect(first!.object_path).toMatch(new RegExp(`^${buyer.id}/[0-9a-f-]{36}/[0-9a-f-]{36}\\.png$`));
  // To'lov tasdiqlanmagan: yuklab olish hali yopiq (AI xulosasi huquq ochmaydi).
  expect((await user.request.get(fileUrl)).status()).toBe(402);

  // --- Begona foydalanuvchi va xaridorning o'zi Admin manzilidan chekni ololmaydi ---
  const other = await signedIn(browser, stranger.username);
  expect([403, 404]).toContain((await other.request.get(`/api/projects/receipts/${first!.id}`)).status());
  expect([403, 404]).toContain((await user.request.get(`/api/projects/receipts/${first!.id}`)).status());
  await other.goto("/uz/projects/payments/receipts");
  await expect(other.getByText(title)).toHaveCount(0);
  await other.context().close();

  // --- Admin: bildirishnoma (AI ogohlantirishi bilan), «To'lovlar» paneli, chek, rad etish ---
  const admin = await signedIn(browser, adminName, "admin");
  await admin.goto("/uz/notifications");
  const notice = admin.getByText(new RegExp(`^${escape(fill(N.kinds.payments_receipt_submitted, { project: title }).split(", ")[0]!)}`));
  await expect(notice.first()).toBeVisible();
  await pause(admin, 1500);
  await admin.goto("/uz/projects/payments/receipts");
  await expect(admin.getByRole("heading", { level: 1, name: P.admin.title })).toBeVisible();
  await expect(admin.getByText(P.admin.aiWarning)).toBeVisible();
  await expectNoAxeViolations(admin);
  await pause(admin);
  await admin.getByRole("link", { name: fill(P.admin.openReceipt, { name: "Elyor Xaridorov" }) }).first().click();
  await expect(admin.getByRole("heading", { level: 1, name: P.admin.detailTitle })).toBeVisible();
  const image = admin.getByRole("img", { name: fill(P.admin.receiptAlt, { name: "Elyor Xaridorov" }) });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await expect(admin.getByText(title).first()).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await pause(admin, 2000);
  await admin.getByRole("heading", { name: P.admin.aiTitle }).scrollIntoViewIfNeeded();
  if (aiOn) await expect(admin.getByText(P.flags.amount_mismatch)).toBeVisible();
  else await expect(admin.getByText(P.flags.ai_unavailable)).toBeVisible();
  await expectNoAxeViolations(admin);
  await pause(admin, 2500);
  await shot(admin, "admin-receipt-suspicious");
  // Izohsiz rad etib bo'lmaydi; sabab bilan rad etiladi.
  await admin.getByRole("button", { name: P.admin.reject }).click();
  await expect(admin.getByText(P.admin.errors.reason)).toBeVisible();
  // Sababda shaxsiy ma'lumot (soxta karta raqami) — qabul qilinmaydi.
  await admin.getByLabel(P.admin.reasonLabel).fill("Pul 4111 1111 1111 1111 kartadan kelgan");
  await admin.getByRole("button", { name: P.admin.reject }).click();
  await expect(admin.getByText(P.admin.errors.reasonPersonal)).toBeVisible();
  const reason ="Chekdagi summa 1 000 soʻm. 10 000 soʻm oʻtkazib, yangi chekni yuboring.";
  await admin.getByLabel(P.admin.reasonLabel).fill(reason);
  await pause(admin);
  await admin.getByRole("button", { name: P.admin.reject }).click();
  await expect(admin).toHaveURL(/\/uz\/projects\/payments\/receipts\?decided=rejected$/);
  await expect(admin.getByText(P.admin.decidedRejected)).toBeVisible();
  await pause(admin, 1500);

  // --- Xaridor: rad etish sababi, o'sha chekni qayta yuborib bo'lmaydi, to'g'ri chek ---
  await user.reload();
  await expect(user.getByText(`${P.card.statusTitle}: ${P.stages.rejected}`)).toBeVisible();
  await user.getByRole("button", { name: P.card.openStatus }).click();
  await expect(dialog.getByText(fill(P.card.rejectedReason, { reason }))).toBeVisible();
  await expect(dialog.locator("[aria-current=step]")).toHaveText(P.stages.rejected);
  await shot(user, "user-rejected");
  await pause(user, 2000);
  await dialog.locator("input[type=file]").setInputFiles({ name: "chek-1.png", mimeType: "image/png", buffer: wrongAmount });
  await dialog.getByRole("button", { name: P.card.resubmit }).click();
  await expect(dialog.getByText(P.errors.duplicate)).toBeVisible();
  await pause(user);
  await dialog.locator("input[type=file]").setInputFiles({ name: "chek-2.png", mimeType: "image/png", buffer: correct });
  await dialog.getByRole("button", { name: P.card.resubmit }).click();
  await expect(dialog.getByText(P.card.submitted)).toBeVisible({ timeout: 60_000 });
  await expect(dialog.locator("[aria-current=step]")).toHaveText(P.stages.admin_review);
  await pause(user, 1500);
  await dialog.getByRole("button", { name: P.card.close }).click();

  // --- Admin: «bankda tekshirdim» belgisisiz tasdiqlanmaydi; belgi bilan tasdiqlanadi ---
  await admin.goto("/uz/projects/payments/receipts");
  await admin.getByRole("link", { name: fill(P.admin.openReceipt, { name: "Elyor Xaridorov" }) }).first().click();
  await expect(admin.getByRole("heading", { level: 1, name: P.admin.detailTitle })).toBeVisible();
  const txn = admin.getByLabel(P.admin.txnLabel);
  if (aiOn) {
    await expect(admin.getByText(P.verdicts.ok).first()).toBeVisible();
    await expect(txn).toHaveValue("7781235555");
  } else await txn.fill("7781235555");
  await admin.getByRole("heading", { name: P.admin.aiTitle }).scrollIntoViewIfNeeded();
  await shot(admin, "admin-receipt-ok");
  await pause(admin, 2500);
  admin.on("dialog", (confirm) => void confirm.accept());
  await admin.getByRole("button", { name: P.admin.approve }).click();
  await expect(admin.getByText(P.admin.errors.bankVerified)).toBeVisible();
  await admin.getByLabel(fill(P.admin.bankVerified, { amount })).check();
  await pause(admin);
  await admin.getByRole("button", { name: P.admin.approve }).click();
  await expect(admin).toHaveURL(/\/uz\/projects\/payments\/receipts\?decided=approved$/);
  await expect(admin.getByText(P.admin.decidedApproved)).toBeVisible();
  await admin.getByRole("link", { name: P.admin.filters.approved }).click();
  await expect(admin.getByText(title).first()).toBeVisible();
  await pause(admin, 2000);

  // --- Xaridor: tasdiqlandi — bildirishnoma va yuklab olish ochiq ---
  expect((await user.request.get(fileUrl)).status()).toBe(200);
  await user.goto("/uz/notifications");
  await expect(user.getByText(fill(N.kinds.payments_receipt_approved, { project: title })).first()).toBeVisible();
  await pause(user, 1500);
  await user.goto(`/uz/projects/catalog/${projectId}`);
  await expect(user.getByRole("button", { name: fill(P.card.open, { amount }) })).toHaveCount(0);
  await expect(user.getByRole("link", { name: new RegExp(escape("qollanma.pdf")) }).first()).toBeVisible();
  await shot(user, "user-approved");
  await pause(user, 2000);

  // Audit: ikkala qaror qayd etilgan; bitta tranzaksiya qayta ishlatilmaydi (baza testlarida batafsil).
  const audit = await accounts.query<{ action: string }>(
    "select action from public.audit_logs where actor_id = $1 and action like 'payments.receipt_%' order by created_at",
    [adminId],
  );
  expect(audit.map((row) => row.action)).toEqual(["payments.receipt_rejected", "payments.receipt_approved"]);
});

test.afterAll(async () => {
  for (const { context, name, page } of contexts) {
    const video = page.video();
    await context.close();
    if (video && videoDir) {
      await video.saveAs(`${videoDir}/${name}.webm`);
      await video.delete();
    }
  }
});
