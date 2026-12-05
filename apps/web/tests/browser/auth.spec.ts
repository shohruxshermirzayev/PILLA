import { expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import cyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * Ro'yxatdan o'tish va kirish — haqiqiy brauzerda, yig'ilgan ilova va haqiqiy Supabase bilan.
 * Matnlar tarjima fayllaridan olinadi: test interfeys aynan shu matnlarni ko'rsatishini tekshiradi.
 */
const f = uz.Auth.fields;
let accounts: TestAccounts;

test.beforeAll(async () => {
  accounts = await TestAccounts.connect();
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

/** Ro'yxatdan o'tish formasini to'ldirib yuboradi (o'zbek tilida). */
async function register(page: Page, username: string, overrides: { group?: string; studyForm?: "full_time" | "part_time" | "evening" } = {}) {
  await page.goto("/uz/register");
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
  await page.getByLabel(f.studyForm.label, { exact: true }).selectOption(overrides.studyForm ?? "full_time");
  await page.getByLabel(f.courseYear.label, { exact: true }).selectOption("2");
  await page.getByLabel(f.groupName.label, { exact: true }).fill(overrides.group ?? "BT-21");
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/uz/login");
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
}

test("ro'yxatdan o'tish → ariza holati → chiqish → qayta kirish", async ({ page }) => {
  const username = accounts.username("flow");
  await register(page, username);

  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  const summary = page.locator("dl");
  await expect(summary.getByText("Karimova Aziza Anvar qizi")).toBeVisible();
  await expect(summary.getByText("Namangan davlat universiteti")).toBeVisible();
  // Ta'lim shakli arizada saqlangan va o'z nomi bilan ko'rsatiladi.
  await expect(summary.getByText(f.studyForm.options.full_time, { exact: true })).toBeVisible();
  expect(await accounts.status(username)).toBe("pending");

  // Seans cookie'si brauzer skriptiga yopiq (HttpOnly).
  const session = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("pilla-session"));
  expect(session.length).toBeGreaterThan(0);
  for (const cookie of session) expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("pilla-session");

  await page.getByRole("button", { name: uz.Account.signOut }).click();
  await expect(page).toHaveURL(/\/uz$/);
  expect((await page.context().cookies()).filter((cookie) => cookie.name.startsWith("pilla-session"))).toEqual([]);

  // "Orqaga" tugmasi hisob sahifasini xotiradan ko'rsatmaydi: sahifa qayta so'raladi va kirishga yo'naltiriladi.
  await page.goBack();
  await expect(page).toHaveURL(/\/uz\/login$/);
  await expect(page.getByRole("heading", { name: uz.Account.status.pending.title })).toHaveCount(0);

  // Chiqqandan keyin hisob sahifasi yopiq.
  await page.goto("/uz/app");
  await expect(page).toHaveURL(/\/uz\/login$/);

  await signIn(page, username.toUpperCase(), accounts.password);
  await expect(page).toHaveURL(/\/uz\/app$/);
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
});

test("bo'sh forma: xabar o'zbekcha, birinchi xatoli maydon belgilanadi va fokus oladi", async ({ page }) => {
  await page.goto("/uz/register");
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();

  await expect(page.locator("form [role=alert]")).toContainText(uz.Auth.errors.INVALID_INPUT);
  const username = page.getByLabel(f.username.label, { exact: true });
  await expect(username).toBeFocused();
  await expect(username).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(uz.Auth.fieldErrors.required).first()).toBeVisible();
  // Xato matni maydonga bog'langan (ekran o'quvchi uni maydon bilan birga o'qiydi).
  const describedBy = (await username.getAttribute("aria-describedby")) ?? "";
  expect(describedBy.split(" ")).toContain("register-username-error");
  // Ta'lim shakli majburiy: tanlanmasa o'z xatosi.
  const studyForm = page.getByLabel(f.studyForm.label, { exact: true });
  await expect(studyForm).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(uz.Auth.fieldErrors.studyForm.required)).toBeVisible();
});

test("noto'g'ri qiymatlardan keyin kiritilganlar saqlanadi; parol javobga ham, formaga ham qaytmaydi", async ({ page }) => {
  const secret = `Maxfiy-Parol-${accounts.suffix}`;
  await page.goto("/uz/register");
  await page.getByLabel(f.username.label, { exact: true }).fill(accounts.username("keep"));
  await page.getByLabel(f.password.label, { exact: true }).fill(secret);
  await page.getByLabel(f.passwordConfirm.label, { exact: true }).fill(`${secret}-boshqa`);
  await page.getByLabel(f.lastName.label, { exact: true }).fill("Karimova");
  await page.getByLabel(f.phone.label, { exact: true }).fill("12345");
  await page.getByLabel(f.studyForm.label, { exact: true }).selectOption("evening");

  // Server amalining javobi (forma holati) parolni o'z ichiga olmaydi.
  const response = page.waitForResponse((candidate) => candidate.request().method() === "POST" && candidate.url().includes("/uz/register"));
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  const body = await (await response).text();
  expect(body).toContain("mismatch");
  expect(body).not.toContain(secret);

  await expect(page.getByText(uz.Auth.fieldErrors.passwordConfirm.mismatch)).toBeVisible();
  await expect(page.getByText(uz.Auth.fieldErrors.phone.invalid)).toBeVisible();
  await expect(page.getByLabel(f.lastName.label, { exact: true })).toHaveValue("Karimova");
  await expect(page.getByLabel(f.phone.label, { exact: true })).toHaveValue("12345");
  await expect(page.getByLabel(f.studyForm.label, { exact: true })).toHaveValue("evening");
  await expect(page.getByLabel(f.password.label, { exact: true })).toHaveValue("");
  await expect(page.getByLabel(f.passwordConfirm.label, { exact: true })).toHaveValue("");
});

test("band foydalanuvchi nomi yozilgan zahoti aytiladi; bo'sh nom tasdiqlanadi", async ({ page }) => {
  const taken = await accounts.admin();
  await page.goto("/uz/register");
  const field = page.getByLabel(f.username.label, { exact: true });
  await field.fill(taken.toUpperCase());
  await expect(page.getByText(uz.Auth.fieldErrors.username.taken)).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");

  await field.fill(accounts.username("free"));
  await expect(page.getByText(f.username.available)).toBeVisible();
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
});

test("noto'g'ri parol: umumiy xabar, qaysi qism noto'g'ri ekani aytilmaydi", async ({ page }) => {
  const username = await accounts.admin();
  await signIn(page, username, `${accounts.password}-xato`);
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_CREDENTIALS);
  await expect(page).toHaveURL(/\/uz\/login$/);
  await expect(page.getByLabel(f.username.label, { exact: true })).toHaveValue(username);

  await signIn(page, accounts.username("ghost"), accounts.password);
  await expect(page.locator("form [role=alert]")).toHaveText(uz.Auth.errors.INVALID_CREDENTIALS);
});

test("profilsiz hisob va eskirgan seans: tushunarli xabar, «Chiqish va qayta kirish» seansni yopadi", async ({ page }) => {
  // Ro'yxatdan o'tish yarim yo'lda uzilgan: Auth hisobi bor, profil (ariza) yo'q.
  const username = await accounts.authOnly("noprofile");
  await signIn(page, username, accounts.password);
  await expect(page).toHaveURL(/\/uz\/app$/);
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.missingProfile.title })).toBeVisible();
  await expect(page.getByRole("button", { name: uz.Account.signInAgain })).toBeVisible();

  // Auth hisobi o'chiriladi: brauzerdagi tokenning imzosi hali to'g'ri (getClaims uni lokal tekshiradi), lekin Auth
  // foydalanuvchini tanimaydi — boshqa muhitdan qolgan seans bilan aynan bir xil holat. Endi «seans eskirgan».
  await accounts.deleteAuthUser(username);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.staleSession.title })).toBeVisible();
  await expect(page.getByText(uz.Account.missingProfile.body)).toHaveCount(0);
  await expectNoAxeViolations(page);

  // Tugma seansni yopadi: cookie'lar o'chiriladi, hisob sahifasi endi kirishni so'raydi.
  await page.getByRole("button", { name: uz.Account.signInAgain }).click();
  await expect(page).toHaveURL(/\/uz$/);
  expect((await page.context().cookies()).filter((cookie) => cookie.name.startsWith("pilla-session"))).toEqual([]);
  await page.goto("/uz/app");
  await expect(page).toHaveURL(/\/uz\/login$/);
});

test("kirmagan foydalanuvchi hisob sahifasidan o'z tilidagi kirish sahifasiga yo'naltiriladi", async ({ page }) => {
  for (const locale of ["uz", "ru", "en", "uz-Cyrl"]) {
    await page.goto(`/${locale}/app`);
    await expect(page).toHaveURL(new RegExp(`/${locale}/login$`));
  }
});

test("Admin tasdiqlagach talaba bosh sahifasini ko'radi", async ({ page }) => {
  const username = accounts.username("approved");
  await register(page, username);
  await accounts.review(username, "approved");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Xush kelibsiz, Aziza!" })).toBeVisible();
  await expect(page.getByText(uz.Account.home.roles.student, { exact: true })).toBeVisible();
  // Beshala modul ham ochiq (A qo'shilgach «Tez orada» belgisi qolmadi): har birida «Ochish» havolasi.
  for (const code of ["pedagogy", "integration", "linguistics", "projects", "practice"] as const) {
    await expect(page.getByRole("link", { name: `${uz.Account.home.openModule}: ${uz.Home.modules[code].name}` })).toBeVisible();
  }
  await expect(page.getByText(uz.Account.home.soon)).toHaveCount(0);
});

test("qo'shimcha ma'lumot so'ralsa: Admin izohi ko'rinadi, ariza to'ldirib qayta yuboriladi", async ({ page }) => {
  const username = accounts.username("info");
  await register(page, username);
  await accounts.review(username, "info_requested", "Guruh nomini toʻliq yozing");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.info_requested.title })).toBeVisible();
  await expect(page.getByText("Guruh nomini toʻliq yozing")).toBeVisible();
  // Forma saqlangan ariza bilan to'ldirilgan.
  await expect(page.getByLabel(f.lastName.label, { exact: true })).toHaveValue("Karimova");
  await expect(page.getByLabel(f.institution.label, { exact: true })).toHaveValue(/.+/);
  await expect(page.getByLabel(f.studyForm.label, { exact: true })).toHaveValue("full_time");

  await page.getByLabel(f.groupName.label, { exact: true }).fill("BT-21-uzb");
  await page.getByLabel(f.studyForm.label, { exact: true }).selectOption("part_time");
  await page.getByRole("button", { name: uz.Account.status.info_requested.submit }).click();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  await expect(page.getByText("BT-21-uzb")).toBeVisible();
  await expect(page.locator("dl").getByText(f.studyForm.options.part_time, { exact: true })).toBeVisible();
  expect(await accounts.status(username)).toBe("pending");
});

test("rad etilgan ariza: sabab ko'rsatiladi, ma'lumotlar formasi yo'q", async ({ page }) => {
  const username = accounts.username("rejected");
  await register(page, username);
  await accounts.review(username, "rejected", "Maʼlumotlar tasdiqlanmadi");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.rejected.title })).toBeVisible();
  await expect(page.getByText("Maʼlumotlar tasdiqlanmadi")).toBeVisible();
  await expect(page.getByRole("button", { name: uz.Account.status.info_requested.submit })).toHaveCount(0);
});

test("formalar tanlangan tilda: rus, ingliz va oʻzbek kirill", async ({ page }) => {
  for (const [locale, messages] of [
    ["ru", ru],
    ["en", en],
    ["uz-Cyrl", cyrl],
  ] as const) {
    await page.goto(`/${locale}/register`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Auth.register.title })).toBeVisible();
    await expect(page.getByLabel(messages.Auth.fields.username.label, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: messages.Auth.register.submit }).click();
    await expect(page.locator("form [role=alert]")).toContainText(messages.Auth.errors.INVALID_INPUT);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
  }
});

test("bosh sahifadan ro'yxatdan o'tish va kirish sahifalariga o'tiladi", async ({ page }) => {
  await page.goto("/uz");
  await page.getByRole("main").getByRole("link", { name: uz.Home.hero.primary }).click();
  await expect(page).toHaveURL(/\/uz\/register$/);
  await page.getByRole("main").getByRole("link", { name: uz.Auth.register.signInLink }).click();
  await expect(page).toHaveURL(/\/uz\/login$/);
});
