import { type Browser, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Ichki chat, haqiqiy brauzerda (yig'ilgan ilova + sinov Supabase): talaba Admin jamoasiga suhbat ochadi, fayl yuboradi
 * (ichi turiga mos kelmagan fayl rad etiladi), Admin sarlavhada o'qilmaganlar sonini ko'radi, javob yozadi — talabaning
 * ochiq sahifasi yangi xabarni o'zi oladi. Admin xabarni sabab bilan yashiradi, talaba suhbatni yopadi va yopiq suhbatga
 * yoza olmaydi. Begona talaba suhbatni ham, faylni ham ko'rmaydi (404). Admin «Foydalanuvchilar»dan yangi suhbat
 * boshlaydi. Next avvalgi sahifani yashirin holda saqlaydi — yorliq va matn bo'yicha qidiruv faqat ko'rinadiganlarda.
 * Qulaylik (axe) va telefon ekrani (360 px, 4 til). Matnlar tarjima fayllaridan.
 */
test.describe.configure({ mode: "serial" });

const C = uz.Chat;
let accounts: TestAccounts;

const PDF = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n", "latin1");
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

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

test("talaba ↔ Admin: suhbat, fayl, javob, moderatsiya, yopish va begona foydalanuvchi", async ({ browser }) => {
  test.setTimeout(240_000);
  const studentName = await student("ch_student", "Madina", "Qodirova");
  const strangerName = await student("ch_other", "Jasur", "Aliyev");
  const adminName = await accounts.admin();
  const subject = `Amaliyot hujjati ${accounts.suffix}`;

  // --- Talaba: sarlavhadagi «Xabarlar», bo'sh holat, yangi suhbat ---
  const learner = await signedIn(browser, studentName);
  await learner.getByRole("link", { name: C.nav, exact: true }).click();
  await expect(learner).toHaveURL(/\/uz\/messages$/);
  await expect(learner.getByRole("heading", { level: 1, name: C.title })).toBeVisible();
  await expect(learner.getByText(C.empty).filter({ visible: true })).toBeVisible();
  await expectNoAxeViolations(learner);

  // Mavzusiz yuborilmaydi (maydon nomi bilan xato).
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Salom!");
  await learner.getByRole("button", { name: C.start }).click();
  await expect(learner.getByRole("main").getByRole("alert")).toHaveText(fill(C.errors.invalidField, { field: C.fields.subject }));

  await learner.getByLabel(C.fields.subject, { exact: true }).filter({ visible: true }).fill(subject);
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Assalomu alaykum. Amaliyot kundaligini qaysi shaklda topshiraman?");
  await learner.getByRole("button", { name: C.start }).click();
  await expect(learner).toHaveURL(/\/uz\/messages\/[0-9a-f-]{36}$/);
  const threadUrl = learner.url();
  await expect(learner.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  await expect(learner.getByText("Amaliyot kundaligini qaysi shaklda topshiraman?", { exact: false }).filter({ visible: true })).toBeVisible();

  // Fayl: ichi PDF bo'lmagan «.pdf» rad etiladi; haqiqiy PDF izoh bilan yuboriladi.
  const upload = learner.locator('form[aria-label] input[type="file"]');
  await upload.setInputFiles({ name: "soxta.pdf", mimeType: "application/pdf", buffer: Buffer.from("bu PDF emas, oddiy matn") });
  await expect(learner.getByRole("main").getByRole("alert")).toHaveText(C.uploadErrors.type);
  await learner.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Namuna ilova qildim.");
  await upload.setInputFiles({ name: "kundalik-namuna.pdf", mimeType: "application/pdf", buffer: PDF });
  const fileLink = learner.getByRole("link", { name: "kundalik-namuna.pdf", exact: true });
  await expect(fileLink).toBeVisible();
  await expect(learner.getByText("Namuna ilova qildim.").filter({ visible: true })).toBeVisible();
  const fileUrl = new URL((await fileLink.getAttribute("href"))!, learner.url()).toString();
  const own = await learner.request.get(fileUrl);
  expect(own.status()).toBe(200);
  expect(own.headers()["content-type"]).toBe("application/pdf");
  await expectNoAxeViolations(learner);

  // --- Admin: o'qilmaganlar soni sarlavhada, suhbatlar ro'yxati, javob ---
  const admin = await signedIn(browser, adminName);
  await expect(admin.getByRole("link", { name: new RegExp(`^${C.nav} \\d+ ${C.unreadSr}`) })).toBeVisible({ timeout: 15_000 });
  await admin.goto("/uz/messages");
  const row = admin.getByRole("link").filter({ hasText: subject });
  await expect(row).toContainText("Qodirova Madina");
  await row.click();
  await expect(admin.getByRole("heading", { level: 1, name: subject })).toBeVisible();
  expect((await admin.request.get(fileUrl)).status()).toBe(200);
  await admin.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Kundalikni PDF shaklida yuklang. Namuna to'g'ri.");
  await admin.getByRole("button", { name: C.send, exact: true }).click();
  await expect(admin.getByText("Kundalikni PDF shaklida yuklang.", { exact: false }).filter({ visible: true })).toBeVisible();

  // Talabaning ochiq sahifasi javobni o'zi oladi (sahifani qayta yuklamasdan).
  await expect(learner.getByText("Kundalikni PDF shaklida yuklang.", { exact: false }).filter({ visible: true })).toBeVisible({ timeout: 20_000 });
  await expect(learner.getByRole("article", { name: C.adminTeam }).first()).toBeVisible();

  // --- Begona talaba: suhbat «topilmadi», fayl — 404, ro'yxatda yo'q ---
  const stranger = await signedIn(browser, strangerName);
  await stranger.goto(threadUrl);
  await expect(stranger.getByRole("heading", { level: 1, name: uz.NotFound.title })).toBeVisible();
  expect((await stranger.request.get(fileUrl)).status()).toBe(404);
  await stranger.goto("/uz/messages");
  await expect(stranger.getByText(subject).filter({ visible: true })).toHaveCount(0);

  // --- Admin: talabaning xabarini sabab bilan yashiradi; talaba va fayl ---
  const firstMessage = admin.getByRole("article").filter({ hasText: "Amaliyot kundaligini qaysi shaklda" });
  await firstMessage.locator("summary", { hasText: C.moderate }).click();
  await firstMessage.getByLabel(C.fields.reason, { exact: true }).filter({ visible: true }).fill("Sinov: moderatsiya");
  await firstMessage.getByRole("button", { name: C.hide, exact: true }).click();
  await expect(admin.getByText(C.hidden).filter({ visible: true }).first()).toBeVisible();
  await learner.reload();
  await expect(learner.getByText(C.hidden).filter({ visible: true })).toBeVisible();
  await expect(learner.getByText("Amaliyot kundaligini qaysi shaklda", { exact: false }).filter({ visible: true })).toHaveCount(0);

  // --- Talaba suhbatni yopadi: yozish formasi yo'qoladi; Admin qayta ochadi ---
  await learner.getByRole("button", { name: C.close, exact: true }).click();
  await expect(learner.getByText(C.closedHint).filter({ visible: true })).toBeVisible();
  await expect(learner.getByRole("button", { name: C.send, exact: true })).toHaveCount(0);
  await admin.reload();
  await expect(admin.getByText(C.adminReopensHint).filter({ visible: true })).toBeVisible();
  await admin.getByRole("button", { name: C.reopen, exact: true }).click();
  await expect(admin.getByRole("button", { name: C.close, exact: true })).toBeVisible();

  // --- Admin «Foydalanuvchilar»dan boshqa talabaga yangi suhbat boshlaydi ---
  await admin.goto(`/uz/admin/users?q=${strangerName}`);
  await admin.getByRole("link", { name: fill(uz.Admin.users.message, { name: `Aliyev Jasur (${strangerName})` }) }).click();
  await expect(admin.getByText(fill(C.toUser, { name: "Aliyev Jasur" })).filter({ visible: true })).toBeVisible();
  await admin.getByLabel(C.fields.subject, { exact: true }).filter({ visible: true }).fill(`Hujjatlar ${accounts.suffix}`);
  await admin.getByLabel(C.fields.body, { exact: true }).filter({ visible: true }).fill("Guruh ro'yxatini yangilang.");
  await admin.getByRole("button", { name: C.start }).click();
  await expect(admin).toHaveURL(/\/uz\/messages\/[0-9a-f-]{36}$/);
  await stranger.goto("/uz/messages");
  await expect(stranger.getByRole("link").filter({ hasText: `Hujjatlar ${accounts.suffix}` })).toBeVisible();

  // --- Telefon ekrani: 360 px, 4 til ---
  const locales = [
    ["uz", uz.Chat],
    ["uz-Cyrl", uzCyrl.Chat],
    ["ru", ru.Chat],
    ["en", en.Chat],
  ] as const;
  for (const page of [learner, admin]) await page.setViewportSize({ width: 360, height: 780 });
  const threadPath = new URL(threadUrl).pathname.replace(/^\/uz/, "");
  for (const [locale, messages] of locales) {
    await learner.goto(`/${locale}/messages`);
    await expect(learner.getByRole("heading", { level: 1, name: messages.title })).toBeVisible();
    await expectNoHorizontalScroll(learner);
    await admin.goto(`/${locale}${threadPath}`);
    await expect(admin.getByRole("heading", { level: 1, name: subject })).toBeVisible();
    await expectNoHorizontalScroll(admin);
  }
  await expectNoAxeViolations(admin);
});
