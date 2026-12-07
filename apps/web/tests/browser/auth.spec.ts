import { expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import cyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations } from "./support/axe";
import { signOutFromHeader } from "./support/header";
import { TestAccounts } from "./support/accounts";
import { confirmEmail, mailsTo, mailText, signupCode } from "./support/signup";
import { TERMS_VERSION } from "../../src/lib/legal";
import { moduleCardName } from "./support/modules";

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
  await confirmEmail(page, emailFor(username));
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
  await page.getByLabel(f.termsAccepted.label, { exact: true }).check();
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

/** Username'dan email: `br_flow_<qo'shimcha>` → `br-flow-<qo'shimcha>@pilla.test` (tozalashda shu andoza bilan o'chiriladi). */
const emailFor = (username: string) => `${username.replace(/_/g, "-")}@pilla.test`;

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
  // Email kod bilan tasdiqlangan: profilga tasdiqlangan holda yozilgan; bir martalik chipta cookie'si o'chirilgan.
  expect(await accounts.profileEmail(username)).toEqual({ email: emailFor(username), verified: true });
  expect((await page.context().cookies()).filter((cookie) => cookie.name.endsWith("-signup") || cookie.name === "pilla-signup")).toEqual([]);

  // Seans cookie'si brauzer skriptiga yopiq (HttpOnly).
  const session = (await page.context().cookies()).filter((cookie) => cookie.name.startsWith("pilla-session"));
  expect(session.length).toBeGreaterThan(0);
  for (const cookie of session) expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  expect(await page.evaluate(() => document.cookie)).not.toContain("pilla-session");

  await signOutFromHeader(page);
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
  await confirmEmail(page, accounts.email("empty"));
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
  // Shartlarga rozilik majburiy: belgilanmasa o'z xatosi, katakcha xato matniga bog'langan.
  const terms = page.getByLabel(f.termsAccepted.label, { exact: true });
  await expect(terms).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(uz.Auth.fieldErrors.termsAccepted.required)).toBeVisible();
  expect(((await terms.getAttribute("aria-describedby")) ?? "").split(" ")).toContain("register-termsAccepted-error");
});

test("rozilik belgilanmasa ariza qabul qilinmaydi; belgilangach versiya profilga yoziladi; hujjatlar ochiladi", async ({ page }) => {
  const username = accounts.username("terms");
  await page.goto("/uz/register");
  await confirmEmail(page, emailFor(username));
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
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();

  const terms = page.getByLabel(f.termsAccepted.label, { exact: true });
  await expect(page.getByText(uz.Auth.fieldErrors.termsAccepted.required)).toBeVisible();
  await expect(terms).toBeFocused();
  await expect(terms).not.toBeChecked();
  await expect(page.getByLabel(f.groupName.label, { exact: true })).toHaveValue("BT-21");
  expect(await accounts.status(username)).toBeUndefined();

  // Hujjatlar havolalari mavjud sahifalarga olib boradi: formada — yangi oynada, sayt pastki qismida — oddiy havola.
  const hint = page.locator("#register-termsAccepted-hint");
  const footer = page.getByRole("navigation", { name: uz.Footer.legal });
  for (const [name, path] of [[f.termsAccepted.privacy, "/uz/privacy"], [f.termsAccepted.terms, "/uz/terms"]] as const) {
    const link = hint.getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    expect((await page.request.get(path)).status()).toBe(200);
  }

  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByLabel(f.passwordConfirm.label, { exact: true }).fill(accounts.password);
  await terms.check();
  await page.getByRole("button", { name: uz.Auth.register.submit }).click();
  await expect(page.getByRole("heading", { level: 1, name: uz.Account.status.pending.title })).toBeVisible();
  const [profile] = await accounts.query<{ terms_version: string; accepted: boolean }>(
    "select terms_version, terms_accepted_at is not null as accepted from public.profiles where username = $1",
    [username],
  );
  expect(profile).toEqual({ terms_version: TERMS_VERSION, accepted: true });
});

test("noto'g'ri qiymatlardan keyin kiritilganlar saqlanadi; parol javobga ham, formaga ham qaytmaydi", async ({ page }) => {
  const secret = `Maxfiy-Parol-${accounts.suffix}`;
  await page.goto("/uz/register");
  await confirmEmail(page, accounts.email("keep"));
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
  await confirmEmail(page, accounts.email("taken-name"));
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
  // Rol nishoni bosh sahifa mazmunida (sarlavhadagi profil ham rolni aytadi — u navigation.spec.ts da).
  await expect(page.getByRole("main").getByText(uz.Account.home.roles.student, { exact: true })).toBeVisible();
  // Beshala modul ham ochiq (A qo'shilgach «Tez orada» belgisi qolmadi): har bir kartochka — modul nomli havola.
  for (const code of ["pedagogy", "integration", "linguistics", "projects", "practice"] as const) {
    await expect(page.getByRole("link", { name: moduleCardName(uz.Home.modules[code].name) })).toBeVisible();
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
    await expect(page.getByLabel(messages.Auth.fields.email.label, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: messages.Auth.signup.email.submit }).click();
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

test.describe("email kodi", () => {
  const c = uz.Auth.signup;
  const wrongText = (left: number) => c.code.wrong.replace("{attempts, plural, one {# ta urinish} other {# ta urinish}}", `${left} ta urinish`);

  test("noto'g'ri kod: qolgan urinishlar aytiladi; qayta yuborilgan kod eskisini yopadi; to'g'ri kod bilan ma'lumotlar bosqichi", async ({ page }) => {
    const email = accounts.email("otp");
    await page.goto("/uz/register");
    const steps = page.getByRole("list", { name: c.steps.label });
    await expect(steps.locator("[aria-current=step]")).toContainText(c.steps.email);

    // Bo'sh va noto'g'ri email — server xatosi maydonga bog'langan.
    await page.getByRole("button", { name: c.email.submit }).click();
    const field = page.getByLabel(f.email.label, { exact: true });
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
    await field.fill("emas-email");
    await page.getByRole("button", { name: c.email.submit }).click();
    await expect(page.getByText(uz.Auth.fieldErrors.email.invalid)).toBeVisible();

    await page.getByLabel(f.email.label, { exact: true }).fill(email.toUpperCase());
    await page.getByRole("button", { name: c.email.submit }).click();
    await expect(page.getByRole("heading", { name: c.code.title })).toBeFocused();
    await expect(steps.locator("[aria-current=step]")).toContainText(c.steps.code);
    await expect(page.getByText(c.code.body.replace("{email}", email))).toBeVisible();
    const first = await signupCode(email);
    const mail = await mailText((await mailsTo(email))[0]!.ID);
    expect(mail).toContain(first);
    await expectNoAxeViolations(page);

    const code = page.getByLabel(c.code.label, { exact: true });
    await code.fill(first === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: c.code.submit }).click();
    await expect(page.getByText(wrongText(4))).toBeVisible();
    await expect(page.getByLabel(c.code.label, { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expectNoAxeViolations(page);

    // Qayta yuborish 60 soniyadan keyin: hozir — cheklov xabari (necha daqiqa kutish).
    await page.getByRole("button", { name: c.code.resend }).click();
    await expect(page.getByRole("alert").filter({ hasText: uz.Auth.errors.RATE_LIMITED.replace("{minutes}", "1") })).toBeVisible();
    // Vaqt o'tganini bazada belgilaymiz (60 soniya kutmaslik uchun) — so'ng yangi kod keladi, eskisi ishlamaydi.
    await accounts.query("update private.signup_email_codes set created_at = created_at - interval '61 seconds' where email = $1", [email]);
    await page.getByRole("button", { name: c.code.resend }).click();
    await expect(page.getByText(c.code.resent)).toBeVisible();
    const second = await signupCode(email, 2);
    if (second !== first) {
      await page.getByLabel(c.code.label, { exact: true }).fill(first);
      await page.getByRole("button", { name: c.code.submit }).click();
      await expect(page.getByLabel(c.code.label, { exact: true })).toHaveAttribute("aria-invalid", "true");
    }
    await page.getByLabel(c.code.label, { exact: true }).fill(`${second.slice(0, 3)} ${second.slice(3)}`);
    await page.getByRole("button", { name: c.code.submit }).click();
    await expect(page.getByText(c.details.verified)).toBeVisible();
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    await expect(steps.locator("[aria-current=step]")).toContainText(c.steps.details);

    // Chipta faqat httpOnly cookie'da — skript o'qiy olmaydi.
    const ticket = (await page.context().cookies()).filter((cookie) => cookie.name === "pilla-signup");
    expect(ticket).toHaveLength(1);
    expect(ticket[0]).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(await page.evaluate(() => document.cookie)).not.toContain("pilla-signup");
    await expectNoAxeViolations(page);

    // «O'zgartirish» — chipta o'chadi, email bosqichiga qaytiladi.
    await page.getByRole("button", { name: c.details.change }).click();
    await expect(page.getByLabel(f.email.label, { exact: true })).toHaveValue(email);
    expect((await page.context().cookies()).filter((cookie) => cookie.name === "pilla-signup")).toEqual([]);
  });

  test("band email: sahifadagi javob bir xil (kod bosqichi), lekin xatda kod yo'q — «hisobingiz bor»", async ({ page }) => {
    const owner = await accounts.activeUser("mailowner");
    const email = accounts.email("owned");
    await accounts.query("update public.profiles set email = $2 where id = $1", [await accounts.userId(owner), email]);
    await page.goto("/uz/register");
    await page.getByLabel(f.email.label, { exact: true }).fill(email);
    await page.getByRole("button", { name: c.email.submit }).click();
    await expect(page.getByRole("heading", { name: c.code.title })).toBeVisible();
    await expect.poll(async () => (await mailsTo(email)).length, { timeout: 15_000 }).toBe(1);
    const [message] = await mailsTo(email);
    expect(message!.Subject).toBe(uz.Email.signup.taken.subject);
    expect(await mailText(message!.ID)).not.toMatch(/\b[0-9]{6}\b/);
  });

  test("5 ta noto'g'ri urinishdan keyin kod yopiladi — to'g'ri kod ham qabul qilinmaydi", async ({ page }) => {
    const email = accounts.email("locked");
    await page.goto("/uz/register");
    await page.getByLabel(f.email.label, { exact: true }).fill(email);
    await page.getByRole("button", { name: c.email.submit }).click();
    const right = await signupCode(email);
    const wrong = right === "000000" ? "111111" : "000000";
    // Har urinishdan keyin o'z javobi kutiladi (aks holda keyingi kod forma yangilanishidan oldin yozilib, o'chib ketadi).
    for (const left of [4, 3, 2, 1]) {
      await page.getByLabel(c.code.label, { exact: true }).fill(wrong);
      await page.getByRole("button", { name: c.code.submit }).click();
      await expect(page.getByText(wrongText(left))).toBeVisible();
    }
    await page.getByLabel(c.code.label, { exact: true }).fill(wrong);
    await page.getByRole("button", { name: c.code.submit }).click();
    await expect(page.getByText(uz.Auth.fieldErrors.signupCode.locked)).toBeVisible();
    await page.getByLabel(c.code.label, { exact: true }).fill(right);
    const answered = page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/uz/register"));
    await page.getByRole("button", { name: c.code.submit }).click();
    await answered;
    await expect(page.getByText(uz.Auth.fieldErrors.signupCode.locked)).toBeVisible();
    await expect(page.getByText(c.details.verified)).toHaveCount(0);
  });

  test("chipta muddati o'tsa ariza qabul qilinmaydi — email bosqichiga qaytariladi, hisob yaratilmaydi", async ({ page }) => {
    const username = accounts.username("lateticket");
    await page.goto("/uz/register");
    await confirmEmail(page, emailFor(username));
    await accounts.query("update private.signup_email_codes set ticket_expires_at = now() - interval '1 second' where email = $1", [emailFor(username)]);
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
    await expect(page.getByRole("alert").filter({ hasText: uz.Auth.errors.EMAIL_NOT_VERIFIED })).toBeVisible();
    await expect(page.getByLabel(f.email.label, { exact: true })).toBeVisible();
    expect(await accounts.status(username)).toBeUndefined();
  });
});
