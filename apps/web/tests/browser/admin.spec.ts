import { totp } from "@pilla/supabase/test-support/api";
import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { confirmEmail } from "./support/signup";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * Admin: ixtiyoriy ikki bosqichli kirish (TOTP, D-67), arizalar navbati va qarorlar, foydalanuvchilar — haqiqiy brauzerda.
 * Testlar ketma-ket: birinchisi Admin uchun TOTP'ni yoqadi, keyingilari shu omil bilan kiradi.
 */
test.describe.configure({ mode: "serial" });

const f = uz.Auth.fields;
let accounts: TestAccounts;
let adminUsername = "";
let totpSecret = "";
let lastStep = -1;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
  adminUsername = await accounts.admin();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

/** Yangi 30 soniyalik oynaning kodi: bir kod ikki marta ishlatilmaydi. */
async function freshCode(): Promise<string> {
  let step = Math.floor(Date.now() / 30_000);
  if (step <= lastStep) {
    await new Promise((resolve) => setTimeout(resolve, (lastStep + 1) * 30_000 - Date.now() + 500));
    step = Math.floor(Date.now() / 30_000);
  }
  lastStep = step;
  return totp(totpSecret);
}

async function signIn(page: Page, username: string) {
  await page.goto("/uz/login");
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

/** Talaba ro'yxatdan o'tadi (alohida brauzer oynasida); uning sahifasi qaytadi. */
async function registerStudent(browser: Browser, label: string): Promise<{ page: Page; username: string }> {
  const page = await (await browser.newContext()).newPage();
  const username = accounts.username(label);
  await page.goto("/uz/register");
  await confirmEmail(page, accounts.email(label));
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByLabel(f.passwordConfirm.label, { exact: true }).fill(accounts.password);
  await page.getByLabel(f.lastName.label, { exact: true }).fill("Karimova");
  await page.getByLabel(f.firstName.label, { exact: true }).fill("Aziza");
  await page.getByLabel(f.patronymic.label, { exact: true }).fill("Anvar qizi");
  await page.getByLabel(f.phone.label, { exact: true }).fill(accounts.phone());
  await page.getByLabel(f.institution.label, { exact: true }).selectOption({ label: "Namangan davlat universiteti" });
  await page.getByLabel(f.facultyName.label, { exact: true }).fill("Pedagogika fakulteti");
  await page.getByLabel(f.specializationName.label, { exact: true }).fill("Boshlangʻich taʼlim");
  await page.getByLabel(f.studyForm.label, { exact: true }).selectOption("full_time");
  await page.getByLabel(f.courseYear.label, { exact: true }).selectOption("2");
  await page.getByLabel(f.groupName.label, { exact: true }).fill("BT-21");
  await page.getByLabel(f.termsAccepted.label, { exact: true }).check();
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  return { page, username };
}

/** Navbatdagi ariza kartasi (foydalanuvchi nomi bo'yicha). */
const applicationCard = (page: Page, username: string) => page.locator("main li").filter({ hasText: username });

test("TOTP ixtiyoriy (D-67): Admin TOTP'siz Admin bo'limiga kiradi va hisob sahifasida TOTP'ni o'zi yoqadi", async ({ page }) => {
  await signIn(page, adminUsername);
  // Majburiy sozlash sahifasi yo'q: hisob sahifasi, Admin havolasi va ixtiyoriy TOTP bo'limi.
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: uz.Mfa.setup.title })).toBeVisible();
  await page.goto("/uz/admin");
  await expect(page).toHaveURL(/\/uz\/admin$/);
  await page.goto("/uz/app");

  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: uz.Mfa.setup.start }).click();
  await expect(page.getByRole("img", { name: uz.Mfa.setup.qrAlt })).toBeVisible();
  await expectNoAxeViolations(page);
  totpSecret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  expect(totpSecret).toMatch(/^[A-Z2-7]{16,}$/);

  // Noto'g'ri kod qabul qilinmaydi.
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill("000000");
  await page.getByRole("button", { name: uz.Mfa.setup.submit }).click();
  await expect(page.getByText(uz.Mfa.errors.invalid)).toBeVisible();

  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.setup.submit }).click();
  await expect(page.getByRole("heading", { level: 2, name: uz.Mfa.enabled.title })).toBeVisible();
  // Tiklash kodlari hali yo'q: ogohlantirish; yaratilgach bir marta ko'rsatiladi.
  await expect(page.getByText(uz.Mfa.recovery.missing)).toBeVisible();
  await page.getByRole("button", { name: uz.Mfa.recovery.create }).click();
  await expect(page.getByTestId("mfa-recovery-codes").locator("li")).toHaveCount(10);
  await page.getByRole("button", { name: uz.Mfa.recovery.done }).click();
  await expect(page.getByText(uz.Mfa.recovery.remaining.replace("{count}", "10"))).toBeVisible();
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();
  await expect(page.getByText(uz.Account.home.staffIntro)).toBeVisible();
});

test("TOTP yoqilgach: kod kiritilmaguncha Admin bo'limi ochilmaydi", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, adminUsername);
  await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.verify.title })).toBeVisible();
  await page.goto("/uz/admin");
  await expect(page).toHaveURL(/\/uz\/app$/);
  await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.verify.title })).toBeVisible();
  await page.context().close();
});

test("keyingi kirishda kod so'raladi; Admin arizani ko'rib chiqadi, talaba natijani ko'radi", async ({ page, browser }) => {
  const student = await registerStudent(browser, "queue");

  await signIn(page, adminUsername);
  await expect(page.getByRole("heading", { level: 1, name: uz.Mfa.verify.title })).toBeVisible();
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.verify.submit }).click();
  await page.getByRole("link", { name: uz.Account.home.adminLink }).click();
  await expect(page).toHaveURL(/\/uz\/admin$/);

  const card = applicationCard(page, student.username);
  await expect(card.getByRole("heading", { name: "Karimova Aziza Anvar qizi" })).toBeVisible();
  // Admin arizada ta'lim shaklini ko'radi.
  await expect(card.getByText(f.studyForm.options.full_time, { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);

  // Rad etish va ma'lumot so'rash izohsiz qabul qilinmaydi.
  await card.getByRole("button", { name: uz.Admin.registrations.reject }).click();
  await expect(card.getByText(uz.Admin.errors.reasonRequired)).toBeVisible();

  // Qo'shimcha ma'lumot so'rash: talaba izohni ko'radi va arizani to'ldiradi.
  await card.getByLabel(uz.Admin.registrations.reasonLabel, { exact: true }).fill("Guruh nomini toʻliq yozing");
  await card.getByRole("button", { name: uz.Admin.registrations.requestInfo }).click();
  await expect(applicationCard(page, student.username)).toHaveCount(0);

  await student.page.reload();
  await expect(student.page.getByText("Guruh nomini toʻliq yozing")).toBeVisible();
  await student.page.getByLabel(f.groupName.label, { exact: true }).fill("BT-21-uzb");
  await student.page.getByRole("button", { name: uz.Account.status.info_requested.submit }).click();
  await expect(student.page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();

  // Ariza navbatga qaytdi: Admin tasdiqlaydi.
  await page.reload();
  const again = applicationCard(page, student.username);
  await expect(again.getByText("BT-21-uzb")).toBeVisible();
  await again.getByRole("button", { name: uz.Admin.registrations.approve }).click();
  await expect(applicationCard(page, student.username)).toHaveCount(0);
  expect(await accounts.status(student.username)).toBe("active");

  await student.page.reload();
  await expect(student.page.getByRole("heading", { level: 1, name: "Xush kelibsiz, Aziza!" })).toBeVisible();

  // Talaba Admin bo'limini ko'rmaydi: "topilmadi".
  await student.page.goto("/uz/admin");
  await expect(student.page.getByRole("heading", { name: uz.NotFound.title })).toBeVisible();
});

test("foydalanuvchilar: rol berish va olish, bloklash; Admin o'zini bloklay olmaydi va o'z Admin rolini ololmaydi", async ({ page, browser }) => {
  const student = await registerStudent(browser, "users");
  await accounts.review(student.username, "approved");

  await signIn(page, adminUsername);
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.verify.submit }).click();
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();

  await page.goto(`/uz/admin/users?q=${student.username}`);
  const row = page.locator("main li").filter({ hasText: student.username }).first();
  await expect(row.getByText(uz.Admin.statuses.active, { exact: true })).toBeVisible();
  await expectNoAxeViolations(page);
  // Telefon ekranida ham ishlaydi.
  await page.setViewportSize({ width: 360, height: 780 });
  await expectNoHorizontalScroll(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(row.getByRole("button", { name: `${uz.Account.home.roles.student}` })).toBeVisible();

  // Ekspert roli beriladi va olib tashlanadi.
  await row.getByRole("combobox").selectOption("expert");
  await row.getByRole("button", { name: uz.Admin.users.grantSubmit }).click();
  await expect(row.getByRole("button", { name: uz.Account.home.roles.expert })).toBeVisible();
  await row.getByRole("button", { name: uz.Account.home.roles.expert }).click();
  await expect(row.getByRole("button", { name: uz.Account.home.roles.expert })).toHaveCount(0);

  // Bloklash: talaba hisobi shu zahoti yopiladi; blokdan chiqarish.
  await row.getByRole("button", { name: new RegExp(`^${uz.Admin.users.block}`) }).click();
  await expect(row.getByText(uz.Admin.statuses.blocked, { exact: true })).toBeVisible();
  await student.page.reload();
  await expect(student.page.getByRole("heading", { level: 1, name: uz.Account.status.blocked.title })).toBeVisible();
  await row.getByRole("button", { name: new RegExp(`^${uz.Admin.users.unblock}`) }).click();
  await expect(row.getByText(uz.Admin.statuses.active, { exact: true })).toBeVisible();
  await student.page.reload();
  await expect(student.page.getByRole("heading", { level: 1, name: "Xush kelibsiz, Aziza!" })).toBeVisible();

  // O'z hisobi: bloklash tugmasi yo'q; o'z Admin rolini olib tashlash baza tomonidan rad etiladi.
  await page.goto(`/uz/admin/users?q=${adminUsername}`);
  const self = page.locator("main li").filter({ hasText: adminUsername }).first();
  await expect(self.getByText(uz.Admin.users.you, { exact: true })).toBeVisible();
  await expect(self.getByRole("button", { name: new RegExp(`^${uz.Admin.users.block}`) })).toHaveCount(0);
  await self.getByRole("button", { name: uz.Account.home.roles.admin }).click();
  await expect(self.getByText(uz.Admin.errors.ownAccount)).toBeVisible();
});

test("ekspert biriktirish: Admin ekspertni modul, muassasa va guruhga biriktiradi; takror rad etiladi; bekor qilinadi", async ({ page }) => {
  const a = uz.Admin.users.assignments;
  const expert = await accounts.activeUser("asg");
  const expertId = await accounts.userId(expert);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [expertId]);
  const active = async () =>
    (
      await accounts.query<{ n: number }>(
        "select count(*)::int as n from public.expert_assignments where expert_id = $1 and revoked_at is null",
        [expertId],
      )
    )[0]!.n;

  await signIn(page, adminUsername);
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.verify.submit }).click();
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();

  await page.goto(`/uz/admin/users?q=${expert}`);
  const row = page.locator("main li").filter({ hasText: expert }).first();
  await expect(row.getByRole("heading", { name: a.title })).toBeVisible();
  await expect(row.getByText(a.none)).toBeVisible();
  await expectNoAxeViolations(page);

  const moduleName = uz.Home.modules.pedagogy.name;
  const assign = async () => {
    await row.getByLabel(a.module, { exact: true }).selectOption({ label: moduleName });
    await row.getByLabel(a.institution, { exact: true }).selectOption({ label: "Namangan davlat universiteti" });
    await row.getByLabel(a.group, { exact: true }).fill("BT-21");
    await row.getByRole("button", { name: a.assign, exact: true }).click();
  };
  const text = `${moduleName} — Namangan davlat universiteti, BT-21`;

  await assign();
  await expect(row.getByText(text, { exact: true })).toBeVisible();
  await expect(row.getByText(a.none)).toHaveCount(0);
  expect(await active()).toBe(1);

  // Xuddi shu faol biriktirish ikkinchi marta yaratilmaydi (baza noyob indeksi).
  await assign();
  await expect(row.getByRole("alert")).toHaveText(uz.Admin.errors.assignmentFailed);
  expect(await active()).toBe(1);
  await expectNoAxeViolations(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await expectNoHorizontalScroll(page);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Bekor qilish: yozuv o'chirilmaydi, bekor qilingan deb belgilanadi.
  await row.getByRole("button", { name: a.revoke.replace("{assignment}", text), exact: true }).click();
  await expect(row.getByText(a.none)).toBeVisible();
  expect(await active()).toBe(0);
  const history = await accounts.query<{ n: number }>(
    "select count(*)::int as n from public.expert_assignments where expert_id = $1 and revoked_at is not null and revoked_by is not null",
    [expertId],
  );
  expect(history[0]!.n).toBe(1);
});

test("tiklash kodi: Admin kod yaratadi, foydalanuvchi kod bilan parolni o'zi o'rnatadi; Admin o'zi uchun kod ololmaydi", async ({ page, browser }) => {
  const username = await accounts.activeUser("recovery");

  await signIn(page, adminUsername);
  await page.getByLabel(uz.Mfa.code.label, { exact: true }).fill(await freshCode());
  await page.getByRole("button", { name: uz.Mfa.verify.submit }).click();
  await expect(page.getByRole("link", { name: uz.Account.home.adminLink })).toBeVisible();

  await page.goto(`/uz/admin/users?q=${username}`);
  const row = page.locator("main li").filter({ hasText: username }).first();
  await row.getByRole("button", { name: new RegExp(`^${uz.Admin.users.recovery.create}`) }).click();
  const shown = row.getByRole("status");
  await expect(shown).toContainText(uz.Admin.users.recovery.codeLabel);
  const code = (await shown.locator("p.font-mono").textContent())?.trim() ?? "";
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  await expectNoAxeViolations(page);

  // Foydalanuvchi kod bilan parolni o'rnatadi va yangi parol bilan kiradi.
  const user = await (await browser.newContext()).newPage();
  const newPassword = "Daftar-Admin-Kodi-77";
  await user.goto("/uz/recover");
  await user.locator("#recover-username").fill(username);
  await user.locator("#recover-code").fill(code);
  await user.locator("#recover-password").fill(newPassword);
  await user.locator("#recover-passwordConfirm").fill(newPassword);
  await user.getByRole("button", { name: uz.Auth.recover.submit }).click();
  await expect(user).toHaveURL(/\/uz\/login\?recovered=1$/);
  await user.locator("#login-username").fill(username);
  await user.locator("#login-password").fill(newPassword);
  await user.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(user).toHaveURL(/\/uz\/app$/);

  // O'z hisobi uchun tugma yo'q.
  await page.goto(`/uz/admin/users?q=${adminUsername}`);
  const self = page.locator("main li").filter({ hasText: adminUsername }).first();
  await expect(self.getByText(uz.Admin.users.you, { exact: true })).toBeVisible();
  await expect(self.getByRole("button", { name: new RegExp(`^${uz.Admin.users.recovery.create}`) })).toHaveCount(0);
});
