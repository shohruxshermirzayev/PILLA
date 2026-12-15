import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "../browser/support/accounts";
import { signupCode } from "../browser/support/signup";

/**
 * Qo'llanma videolari (foydalanuvchi va Administrator): sinov stekida, FAQAT soxta ma'lumot bilan yoziladi.
 * GUIDE_DIR — ovoz fayllari (`<nom>/durations.json`) va natija papkasi. Har video alohida brauzer kontekstida.
 */
test.describe.configure({ mode: "serial" });

const dir = process.env.GUIDE_DIR!;
const P = uz.Payments;
const f = uz.Auth.fields;
let accounts: TestAccounts;
let previousCardMode = false;
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const amount = `${new Intl.NumberFormat("uz", { maximumFractionDigits: 0 }).format(10000)} soʻm`;
const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
const rand = () => String(Math.floor(Math.random() * 90) + 10);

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
  await accounts.query("update public.profiles set first_name = $2, last_name = $3, phone = $4 where id = $1", [
    id,
    first,
    last,
    `+9989000${rand()}${rand()}${rand()}`.slice(0, 13),
  ]);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [id]);
  return { username, id };
}

/** Loyiha topshiriladi (Admin qarori kutiladi); `approve` bo'lsa Admin tasdiqlaydi (katalogda). */
async function project(authorId: string, adminId: string, title: string, summary: string, approve: boolean): Promise<{ projectId: string; fileId: string }> {
  const [created] = await as<{ id: string }>(authorId, "select * from public.pj_save_project($1, $2, $3, $4, $5, $6, $7)", [
    null,
    null,
    "methodical_guide",
    title,
    summary,
    "Maqsad: darslarni qiziqarli va samarali oʻtkazish.",
    true,
  ]);
  const projectId = created!.id;
  const fileId = randomUUID();
  const path = `${projectId}/${fileId}.pdf`;
  const key = process.env.SUPABASE_SECRET_KEY!;
  const stored = await fetch(`${process.env.SUPABASE_API_URL}/storage/v1/object/project-files/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/pdf" },
    body: PDF,
  });
  expect(stored.status).toBe(200);
  const sha = createHash("sha256").update(PDF).digest("hex");
  await as("service", "select public.pj_register_upload($1, $2, $3, $4, $5)", [authorId, path, sha, "application/pdf", PDF.length]);
  await as(authorId, "select public.pj_add_file($1, $2, $3, $4)", [projectId, fileId, path, "qollanma.pdf"]);
  await as(authorId, "select public.pj_give_consent($1)", [projectId]);
  const [revision] = await accounts.query<{ revision: number }>("select revision from public.pj_projects where id = $1", [projectId]);
  await as(authorId, "select public.pj_submit_project($1, $2, $3)", [projectId, revision!.revision, null]);
  if (approve) {
    const [version] = await accounts.query<{ id: string }>("select id from public.pj_versions where project_id = $1 and decision = 'pending'", [projectId]);
    await as(adminId, "select public.pj_decide_version($1, $2, $3)", [version!.id, "approved", null]);
  }
  return { projectId, fileId };
}

async function sampleReceipt(browser: Browser, receipt: { amount: string; txn: string }): Promise<string> {
  const when = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    .format(new Date())
    .replace(",", "");
  const context = await browser.newContext({ viewport: { width: 540, height: 760 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.setContent(`<html><body style="font-family: Arial, sans-serif; font-size: 22px; padding: 32px; background: #fff; color: #111">
    <div style="font-size: 30px; font-weight: bold; margin-bottom: 20px">SINOV BANK (namuna)</div>
    <p>O'tkazma muvaffaqiyatli bajarildi</p><p>Summa: ${receipt.amount} so'm</p><p>Komissiya: 0 so'm</p>
    <p>Qabul qiluvchi karta: 4111 11** **** 1111</p><p>Jo'natuvchi karta: 4000 00** **** 0000</p>
    <p>Sana: ${when}</p><p>Tranzaksiya ID: ${receipt.txn}</p>
    <p style="color:#666; font-size: 16px">Bu sinov uchun yaratilgan namuna chek</p></body></html>`);
  const path = `${dir}/chek-${receipt.txn}.png`;
  await page.screenshot({ path });
  await context.close();
  return path;
}

async function login(page: Page, username: string, typed = false) {
  await page.goto("/uz/login");
  const name = page.getByLabel(f.username.label, { exact: true }).filter({ visible: true });
  const password = page.getByLabel(f.password.label, { exact: true }).filter({ visible: true });
  if (typed) {
    await point(page, name);
    await name.pressSequentially(username, { delay: 45 });
    await point(page, password);
    await password.pressSequentially(accounts.password, { delay: 30 });
  } else {
    await name.fill(username);
    await password.fill(accounts.password);
  }
  await click(page, page.getByRole("button", { name: uz.Auth.login.submit, exact: true }));
  await expect(page).toHaveURL(/\/uz\/app$/);
}

/** Yashirin (yozilmaydigan) kontekstda xaridor chek yuboradi — ilovaning haqiqiy yo'li (AI tekshiruvi bilan). */
async function submitReceipt(browser: Browser, username: string, projectId: string, receipt: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, username);
  await page.goto(`/uz/projects/catalog/${projectId}`);
  await page.getByRole("button", { name: fill(P.card.open, { amount }) }).click();
  const dialog = page.getByRole("dialog", { name: P.card.title });
  await dialog.locator("input[type=file]").setInputFiles(receipt);
  await dialog.getByRole("button", { name: P.card.submit }).click();
  await expect(dialog.getByText(P.card.submitted)).toBeVisible({ timeout: 90_000 });
  await context.close();
}

// ---------- Video: subtitr, ko'rinadigan kursor, ovoz vaqtlari ----------

const overlay = () => {
  const draw = () => {
    if (!document.body || document.getElementById("guide-caption")) return;
    const box = document.createElement("div");
    box.id = "guide-caption";
    box.setAttribute("aria-hidden", "true");
    box.popover = "manual";
    box.style.cssText =
      "position:fixed;inset:auto;margin:0;border:0;overflow:visible;left:50%;bottom:22px;transform:translateX(-50%);max-width:1120px;width:max-content;z-index:2147483647;pointer-events:none;" +
      "background:rgba(10,12,16,.82);color:#fff;font:500 21px/1.38 system-ui,-apple-system,'Segoe UI',sans-serif;padding:10px 20px;border-radius:12px;text-align:center;";
    box.textContent = sessionStorage.getItem("guide-caption") ?? "";
    box.style.display = box.textContent ? "block" : "none";
    document.body.appendChild(box);
    const dot = document.createElement("div");
    dot.id = "guide-cursor";
    dot.popover = "manual";
    dot.style.cssText =
      "position:fixed;inset:auto;padding:0;overflow:visible;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;z-index:2147483647;pointer-events:none;" +
      "background:rgba(255,196,0,.55);border:2px solid rgba(20,20,20,.75);transition:transform .12s;";
    const at = sessionStorage.getItem("guide-cursor");
    if (at) dot.style.translate = at;
    document.body.appendChild(dot);
    document.addEventListener("mousemove", (event) => {
      const where = `${event.clientX}px ${event.clientY}px`;
      dot.style.translate = where;
      sessionStorage.setItem("guide-cursor", where);
    }, true);
    document.addEventListener("mousedown", () => (dot.style.transform = "scale(.6)"), true);
    document.addEventListener("mouseup", () => (dot.style.transform = ""), true);
    // Modal oyna (<dialog>) brauzerning yuqori qatlamida: subtitr va kursor ham u yerda, har ochilishda tepaga.
    const raise = () => {
      for (const node of [box, dot]) {
        if (node.matches(":popover-open")) node.hidePopover();
        node.showPopover();
      }
    };
    raise();
    new MutationObserver(raise).observe(document.body, { attributes: true, attributeFilter: ["open"], subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw);
  else draw();
  new MutationObserver(draw).observe(document.documentElement, { childList: true, subtree: true });
};

const typographic = (text: string) => text.replace(/([oOgG])'/g, "$1ʻ").replace(/'/g, "ʼ");

async function setCaption(page: Page, text: string) {
  await page
    .evaluate((value) => {
      sessionStorage.setItem("guide-caption", value);
      const box = document.getElementById("guide-caption");
      if (box) {
        box.textContent = value;
        box.style.display = value ? "block" : "none";
      }
    }, text)
    .catch(() => undefined);
}

async function point(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await page.waitForTimeout(250);
}

async function click(page: Page, target: Locator) {
  await point(page, target);
  await target.click();
}

class Narrator {
  private readonly lines: Record<string, { text: string; ms: number }>;
  readonly events: { id: string; start: number; ms: number; text: string }[] = [];
  private t0 = 0;
  constructor(
    private readonly name: string,
    private page: Page,
  ) {
    this.lines = JSON.parse(readFileSync(`${dir}/${name}/durations.json`, "utf8"));
  }
  start() {
    this.t0 = Date.now();
  }
  /** Ovoz bilan bir vaqtda amal bajariladi; keyingi gap ovoz tugagach boshlanadi. */
  async say(id: string, action?: () => Promise<unknown>) {
    const line = this.lines[id]!;
    const begin = Date.now();
    this.events.push({ id, start: begin - this.t0, ms: line.ms, text: typographic(line.text) });
    await setCaption(this.page, typographic(line.text));
    if (action) await action();
    const rest = line.ms + 450 - (Date.now() - begin);
    if (rest > 0) await this.page.waitForTimeout(rest);
  }
  save() {
    writeFileSync(`${dir}/${this.name}/timeline.json`, JSON.stringify(this.events, null, 1));
  }
}

async function recorded(browser: Browser, name: string): Promise<{ context: BrowserContext; page: Page; narrator: Narrator }> {
  mkdirSync(`${dir}/${name}/raw`, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: `${dir}/${name}/raw`, size: { width: 1280, height: 720 } },
    permissions: ["clipboard-read", "clipboard-write"],
    acceptDownloads: true,
  });
  await context.addInitScript(overlay);
  const page = await context.newPage();
  const narrator = new Narrator(name, page);
  narrator.start();
  return { context, page, narrator };
}

async function finish(name: string, context: BrowserContext, page: Page, narrator: Narrator) {
  await setCaption(page, "");
  await page.waitForTimeout(800);
  narrator.save();
  const video = page.video();
  await context.close();
  await video?.saveAs(`${dir}/${name}/${name}.webm`);
}

// ---------- 1) Foydalanuvchi ----------

test("foydalanuvchi: ro'yxatdan o'tish → to'lov → chek → tasdiq → yuklab olish", async ({ browser }) => {
  test.setTimeout(900_000);
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);
  const author = await student("gd_author", "Bobur", "Karimov");
  const title = "Ona tili darslari uchun metodik qoʻllanma";
  const { projectId } = await project(author.id, adminId, title, "Boshlangʻich sinf oʻqituvchilari uchun metodik qoʻllanma: nutq madaniyati va oʻqish koʻnikmalari.", true);
  const receipt = await sampleReceipt(browser, { amount: "10 000", txn: "7781235555" });
  const username = accounts.username("aziza");
  const email = `sinov-${accounts.suffix}@pilla.test`;

  const { context, page, narrator } = await recorded(browser, "user");
  await page.goto("/uz");
  await page.waitForLoadState("networkidle");
  await narrator.say("u01", async () => {
    await page.mouse.move(640, 300, { steps: 10 });
    await page.waitForTimeout(3000);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(3500);
    await page.mouse.wheel(0, -400);
  });
  await narrator.say("u02", async () => {
    const register = page.getByRole("link", { name: uz.Auth.register.title ?? "Roʻyxatdan oʻtish" }).first();
    if (await register.isVisible().catch(() => false)) await click(page, register);
    else await page.goto("/uz/register");
    await expect(page).toHaveURL(/\/uz\/register/);
    const field = page.getByLabel(f.email.label, { exact: true });
    await point(page, field);
    await field.pressSequentially(email, { delay: 45 });
    await click(page, page.getByRole("button", { name: uz.Auth.signup.email.submit }));
    await expect(page.getByRole("heading", { name: uz.Auth.signup.code.title })).toBeVisible();
  });
  await narrator.say("u03", async () => {
    const code = await signupCode(email);
    const field = page.getByLabel(uz.Auth.signup.code.label, { exact: true });
    await point(page, field);
    await field.pressSequentially(code, { delay: 120 });
    await click(page, page.getByRole("button", { name: uz.Auth.signup.code.submit }));
    await expect(page.getByText(uz.Auth.signup.details.verified)).toBeVisible();
  });
  await narrator.say("u04", async () => {
    const type = async (label: string, value: string, delay = 35) => {
      const field = page.getByLabel(label, { exact: true });
      await point(page, field);
      await field.pressSequentially(value, { delay });
    };
    await type(f.username.label, username);
    await type(f.password.label, accounts.password, 20);
    await type(f.passwordConfirm.label, accounts.password, 20);
    await type(f.lastName.label, "Karimova");
    await type(f.firstName.label, "Aziza");
    await type(f.patronymic.label, "Anvar qizi");
    await type(f.phone.label, `+9989000${rand()}${rand()}0`.slice(0, 13));
    await point(page, page.getByLabel(f.institution.label, { exact: true }));
    await page.getByLabel(f.institution.label, { exact: true }).selectOption({ label: "Namangan davlat universiteti" });
    await type(f.facultyName.label, "Pedagogika fakulteti", 20);
    await type(f.specializationName.label, "Boshlangʻich taʼlim", 20);
    await page.getByLabel(f.studyForm.label, { exact: true }).selectOption("full_time");
    await page.getByLabel(f.courseYear.label, { exact: true }).selectOption("2");
    await type(f.groupName.label, "BT-21");
  });
  accounts.track(username);
  await narrator.say("u05", async () => {
    await click(page, page.getByLabel(f.termsAccepted.label, { exact: true }));
    await page.waitForTimeout(1200);
    await click(page, page.getByRole("button", { name: uz.Auth.register.submit }));
    await expect(page).toHaveURL(/\/uz\/app$/);
  });
  await narrator.say("u06", async () => {
    await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  });
  await narrator.say("u07", async () => {
    await accounts.review(username, "approved");
    await page.reload();
    await page.waitForLoadState("networkidle");
  });
  await narrator.say("u08", async () => {
    await page.goto("/uz/projects/catalog");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2500);
    await click(page, page.getByRole("link", { name: new RegExp(title) }).first());
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  });
  await narrator.say("u09", async () => {
    await point(page, page.getByRole("button", { name: fill(P.card.open, { amount }) }));
  });
  const dialog = page.getByRole("dialog", { name: P.card.title });
  await narrator.say("u10", async () => {
    await click(page, page.getByRole("button", { name: fill(P.card.open, { amount }) }));
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(4500);
    await click(page, dialog.getByRole("button", { name: P.card.copy }));
    await expect(dialog.getByText(P.card.copied)).toBeVisible();
  });
  await narrator.say("u11", async () => {
    await point(page, dialog.getByText(P.card.stepsTitle));
    await page.waitForTimeout(5000);
    await point(page, dialog.getByRole("link", { name: "@pilla_test_admin" }));
  });
  await narrator.say("u12", async () => {
    const input = dialog.locator("input[type=file]");
    await point(page, input);
    await input.setInputFiles(receipt);
    await page.waitForTimeout(3500);
    await click(page, dialog.getByRole("button", { name: P.card.submit }));
  });
  await narrator.say("u13", async () => {
    await expect(dialog.getByText(P.card.submitted)).toBeVisible({ timeout: 90_000 });
  });
  await narrator.say("u14", async () => {
    await point(page, dialog.locator("[aria-current=step]"));
  });
  await narrator.say("u15", async () => {
    await page.waitForTimeout(6000);
    await click(page, dialog.getByRole("button", { name: P.card.close }));
  });
  const [row] = await accounts.query<{ id: string }>("select r.id from public.pj_card_receipts r join auth.users u on u.id = r.user_id where u.email like $1", [`%${username}%`]);
  await as(adminId, "select public.pj_card_receipt_approve($1, $2, true)", [row!.id, "7781235555"]);
  await narrator.say("u16", async () => {
    await page.reload();
    const bell = page.getByRole("link", { name: new RegExp(uz.Notifications.title ?? "Bildirishnomalar") }).first();
    if (await bell.isVisible().catch(() => false)) await click(page, bell);
    else await page.goto("/uz/notifications");
    await expect(page.getByText(fill(uz.Notifications.kinds.payments_receipt_approved, { project: title })).first()).toBeVisible();
  });
  await narrator.say("u17", async () => {
    await page.goto(`/uz/projects/catalog/${projectId}`);
    const file = page.getByRole("link", { name: /qollanma\.pdf/ }).first();
    await expect(file).toBeVisible();
    await point(page, file);
    const download = page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
    await file.click({ modifiers: [] });
    const got = await download;
    if (got) await got.path();
    await page.waitForTimeout(1500);
    if (!page.url().includes(`/catalog/${projectId}`)) await page.goBack();
  });
  await narrator.say("u18", async () => {
    await page.goto("/uz/projects/payments");
    await page.waitForLoadState("networkidle");
  });
  await narrator.say("u19");
  await finish("user", context, page, narrator);
});

// ---------- 2) Administrator ----------

test("Administrator: arizalar, foydalanuvchilar, moderatsiya, cheklar, audit", async ({ browser }) => {
  test.setTimeout(900_000);
  const adminName = await accounts.admin();
  const adminId = await accounts.userId(adminName);
  await accounts.query("update public.profiles set first_name = 'Sinov', last_name = 'Administrator', phone = '+998900000000' where id = $1", [adminId]);
  const author = await student("gd_author2", "Bobur", "Karimov");
  const reviewTitle = "Matematika darslari uchun didaktik oʻyinlar";
  const { projectId: reviewId } = await project(author.id, adminId, reviewTitle, "1–4-sinflar uchun matematik oʻyinlar toʻplami.", false);
  const catalogTitle = "Oʻqish darslari uchun ish varaqlari";
  const { projectId } = await project(author.id, adminId, catalogTitle, "Oʻqish savodxonligi uchun ish varaqlari.", true);
  const buyer1 = await student("gd_buyer1", "Javohir", "Tursunov");
  const buyer2 = await student("gd_buyer2", "Nilufar", "Saidova");
  await submitReceipt(browser, buyer1.username, projectId, await sampleReceipt(browser, { amount: "1 000", txn: "7781234999" }));
  await submitReceipt(browser, buyer2.username, projectId, await sampleReceipt(browser, { amount: "10 000", txn: "7781236666" }));

  // Ariza: yashirin kontekstda haqiqiy ro'yxatdan o'tish (Admin videoda ko'rib chiqadi).
  const applicant = accounts.username("dilnoza");
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/uz/register");
    const email = `sinov-ariza-${accounts.suffix}@pilla.test`;
    await page.getByLabel(f.email.label, { exact: true }).fill(email);
    await page.getByRole("button", { name: uz.Auth.signup.email.submit }).click();
    await page.getByLabel(uz.Auth.signup.code.label, { exact: true }).fill(await signupCode(email));
    await page.getByRole("button", { name: uz.Auth.signup.code.submit }).click();
    await expect(page.getByText(uz.Auth.signup.details.verified)).toBeVisible();
    await page.getByLabel(f.username.label, { exact: true }).fill(applicant);
    await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
    await page.getByLabel(f.passwordConfirm.label, { exact: true }).fill(accounts.password);
    await page.getByLabel(f.lastName.label, { exact: true }).fill("Rahimova");
    await page.getByLabel(f.firstName.label, { exact: true }).fill("Dilnoza");
    await page.getByLabel(f.patronymic.label, { exact: true }).fill("Akmal qizi");
    await page.getByLabel(f.phone.label, { exact: true }).fill(`+9989000${rand()}${rand()}1`.slice(0, 13));
    await page.getByLabel(f.institution.label, { exact: true }).selectOption({ label: "Namangan davlat universiteti" });
    await page.getByLabel(f.facultyName.label, { exact: true }).fill("Pedagogika fakulteti");
    await page.getByLabel(f.specializationName.label, { exact: true }).fill("Boshlangʻich taʼlim");
    await page.getByLabel(f.studyForm.label, { exact: true }).selectOption("full_time");
    await page.getByLabel(f.courseYear.label, { exact: true }).selectOption("3");
    await page.getByLabel(f.groupName.label, { exact: true }).fill("BT-31");
    await page.getByLabel(f.termsAccepted.label, { exact: true }).check();
    await page.getByRole("button", { name: uz.Auth.register.submit }).click();
    await expect(page).toHaveURL(/\/uz\/app$/);
    accounts.track(applicant);
    await context.close();
  }

  const { context, page, narrator } = await recorded(browser, "admin");
  await page.goto("/uz/login");
  await page.waitForLoadState("networkidle");
  await narrator.say("a01", () => page.waitForTimeout(1000));
  await narrator.say("a02", () => login(page, adminName, true));
  await narrator.say("a03", async () => {
    await page.goto("/uz/admin");
    await expect(page.getByRole("heading", { level: 1, name: uz.Admin.registrations.title })).toBeVisible();
    await page.waitForTimeout(2500);
    await page.mouse.wheel(0, 300);
  });
  await narrator.say("a04", async () => {
    const form = page.getByRole("form", { name: /Dilnoza|Rahimova/ });
    await point(page, form.getByRole("button", { name: uz.Admin.registrations.reject }));
    await page.waitForTimeout(1500);
    await click(page, form.getByRole("button", { name: uz.Admin.registrations.approve }));
    await expect(page.getByText(uz.Admin.registrations.empty)).toBeVisible();
  });
  await narrator.say("a05", async () => {
    await page.goto("/uz/admin/users");
    await page.waitForLoadState("networkidle");
    const search = page.getByLabel(uz.Admin.users.search).first();
    if (await search.isVisible().catch(() => false)) {
      await point(page, search);
      await search.pressSequentially("Dilnoza", { delay: 60 });
      await search.press("Enter");
      await page.waitForLoadState("networkidle");
    }
  });
  await narrator.say("a06", async () => {
    const open = page.getByText(uz.Admin.users.anonymize.open, { exact: true }).first();
    await click(page, open);
    await page.waitForTimeout(6000);
    await click(page, open);
  });
  await narrator.say("a07", async () => {
    await page.goto("/uz/projects/manage");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await click(page, page.getByRole("link", { name: new RegExp(reviewTitle) }).first());
    await expect(page).toHaveURL(new RegExp(`/projects/manage/${reviewId}`));
    await page.waitForTimeout(1500);
    await page.mouse.wheel(0, 350);
  });
  await narrator.say("a08", async () => {
    const approve = page.getByLabel(uz.Projects.manage.approve);
    await click(page, approve);
    await page.waitForTimeout(1500);
    await click(page, page.getByRole("button", { name: uz.Projects.manage.submit }));
    await expect(page.getByText(uz.Projects.manage.decided)).toBeVisible();
  });
  await narrator.say("a09", async () => {
    await page.goto("/uz/notifications");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3500);
    await page.goto("/uz/projects/payments/receipts");
    await expect(page.getByRole("heading", { level: 1, name: P.admin.title })).toBeVisible();
  });
  await narrator.say("a10", async () => {
    await click(page, page.getByRole("link", { name: fill(P.admin.openReceipt, { name: "Javohir Tursunov" }) }).first());
    await expect(page.getByRole("heading", { level: 1, name: P.admin.detailTitle })).toBeVisible();
    await page.waitForTimeout(2000);
    await page.mouse.wheel(0, 250);
  });
  await narrator.say("a11", async () => {
    await point(page, page.getByRole("heading", { name: P.admin.aiTitle }));
    await page.waitForTimeout(800);
    await page.mouse.wheel(0, 200);
  });
  const reason = page.getByLabel(P.admin.reasonLabel).filter({ visible: true });
  await narrator.say("a12", async () => {
    await point(page, reason);
    await reason.pressSequentially("Pul 4111 1111 1111 1111 kartadan kelgan", { delay: 40 });
    await click(page, page.getByRole("button", { name: P.admin.reject }));
    await expect(page.getByText(P.admin.errors.reasonPersonal)).toBeVisible();
  });
  await narrator.say("a13", async () => {
    await reason.fill("");
    await reason.pressSequentially("Chekdagi summa 1 000 soʻm. 10 000 soʻm oʻtkazib, yangi chekni yuboring.", { delay: 30 });
    await click(page, page.getByRole("button", { name: P.admin.reject }));
    await expect(page.getByText(P.admin.decidedRejected)).toBeVisible();
  });
  await narrator.say("a14", async () => {
    await click(page, page.getByRole("link", { name: fill(P.admin.openReceipt, { name: "Nilufar Saidova" }) }).first());
    await expect(page.getByRole("heading", { level: 1, name: P.admin.detailTitle })).toBeVisible();
    await page.waitForTimeout(1500);
    await point(page, page.getByRole("heading", { name: P.admin.aiTitle }));
  });
  const txn = page.getByLabel(P.admin.txnLabel).filter({ visible: true });
  await narrator.say("a15", async () => {
    if (!(await txn.inputValue())) await txn.fill("7781236666");
    await point(page, txn);
  });
  await narrator.say("a16", async () => {
    page.on("dialog", (confirm) => void confirm.accept());
    await click(page, page.getByLabel(fill(P.admin.bankVerified, { amount })).filter({ visible: true }));
    await page.waitForTimeout(1200);
    await click(page, page.getByRole("button", { name: P.admin.approve }));
    await expect(page.getByText(P.admin.decidedApproved)).toBeVisible();
  });
  await narrator.say("a17", async () => {
    await click(page, page.getByRole("link", { name: P.admin.filters.approved }));
    await expect(page.getByText(catalogTitle).first()).toBeVisible();
  });
  await narrator.say("a18", async () => {
    await page.goto("/uz/admin/audit");
    await page.waitForLoadState("networkidle");
  });
  await narrator.say("a19", async () => {
    await page.goto("/uz/admin/overview");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(3000);
    await page.mouse.wheel(0, 400);
  });
  await narrator.say("a20", () => page.mouse.wheel(0, -400));
  await finish("admin", context, page, narrator);
});
