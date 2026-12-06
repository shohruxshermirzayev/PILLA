import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { authIdentifier } from "@pilla/shared";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { SECTION_TITLES } from "./support/linguistics";

/**
 * L moduli: o'quv yozuvlari — amaldagi lotin, kirill va yangi lotin (2027). Har bir yozuv alohida kontent: kontent
 * paketlari (lotin L-02, kirill/yangi lotin variantlari, L-01K va L-01Y alifbo dasturlari) importer orqali kiritiladi,
 * Admin seansi bilan nashr qilinadi; talaba yozuvni tanlaydi — ro'yxatlar, mavzu va mashqlar faqat shu yozuvda.
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const S = L.script;
const web = path.join(__dirname, "../..");
const content = path.join(web, "../../content/linguistics");
type PackTopic = { code: string; title: string; body: string; exercises: { code: string; kind: string; prompt: string; audience: string; options?: string[]; correct?: number[] }[]; test?: { code: string } };
const pack = (file: string) => JSON.parse(readFileSync(path.join(content, file), "utf8")) as { topics: PackTopic[] };
const LATN = pack("L-02.json").topics[0]!;
const CYRL = pack("variants/cyrl/L-02.json").topics[0]!;
const NEO = pack("variants/latn2027/L-02.json").topics[0]!;
const ALPHA_K = pack("scripts/L-01K.json").topics[0]!;
const ALPHA_Y = pack("scripts/L-01Y.json").topics[0]!;
const AUTO_BASE = pack("L-02.json").topics.find((topic) => topic.code === "L-02-03")!;

let accounts: TestAccounts;
let adminName = "";
let studentName = "";

function runImport(args: string[]) {
  return execFileSync(process.execPath, ["scripts/linguistics-import.mts", ...args], {
    cwd: web,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_API_URL ?? "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      LG_IMPORT_USERNAME: adminName,
      LG_IMPORT_PASSWORD: accounts.password,
    },
  });
}

test.beforeAll(async () => {
  test.setTimeout(240_000);
  accounts = await TestAccounts.connect();
  adminName = await accounts.admin();
  studentName = await accounts.activeUser("lg_script");
  // Kontent: lotin bo'lim (L-02), kirill va yangi lotin variantlari, alifbo dasturlari — hammasi qoralama.
  runImport(["--only", "L-02"]);
  runImport(["--dir", path.join(content, "variants/cyrl"), "--only", "L-02"]);
  runImport(["--dir", path.join(content, "variants/latn2027"), "--only", "L-02"]);
  runImport(["--dir", path.join(content, "scripts")]);
  // Admin seansi bilan nashr (UI bilan bir xil baza funksiyalari): har yozuvdagi birinchi mavzu va uning mashqlari.
  const session = createClient(process.env.SUPABASE_API_URL ?? "", process.env.SUPABASE_PUBLISHABLE_KEY ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
  const signIn = await session.auth.signInWithPassword({ email: authIdentifier(adminName), password: accounts.password });
  expect(signIn.error).toBeNull();
  const rows = await accounts.query<{ kind: string; id: string }>(
    `select 'lecture' as kind, id::text from public.lg_lectures where code in ($1, $2, $3)
     union all
     select 'exercise', e.id::text from public.lg_exercises e join public.lg_lectures l on l.id = e.lecture_id where l.code in ($1, $2, $3)`,
    [LATN.code, ALPHA_K.code, ALPHA_Y.code],
  );
  for (const row of rows) {
    const { error } = await session.rpc(row.kind === "lecture" ? "lg_set_lecture_status" : "lg_set_exercise_status", { p_id: row.id, p_status: "published" });
    expect(error).toBeNull();
  }
  await session.auth.signOut({ scope: "local" });
});
test.afterAll(async () => {
  await accounts?.cleanup();
});

async function signedIn(browser: Browser, username: string, locale = "uz"): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const auth = (locale === "uz-Cyrl" ? uzCyrl : uz).Auth;
  await page.goto(`/${locale}/login`);
  await page.getByLabel(auth.fields.username.label, { exact: true }).fill(username);
  await page.getByLabel(auth.fields.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/app$`));
  return page;
}

const switcher = (page: Page) => page.getByRole("group", { name: S.label });
async function choose(page: Page, script: "latn" | "cyrl" | "latn2027") {
  await switcher(page).getByRole("button", { name: S.name[script], exact: true }).click();
  await expect(switcher(page).getByRole("button", { name: S.name[script], exact: true })).toHaveAttribute("aria-pressed", "true");
}
const exerciseCard = (page: Page, prompt: string) => page.locator("article").filter({ visible: true }).filter({ hasText: prompt }).last();

test("talaba: uch yozuv — ro'yxatlar, mavzu, mashqlar faqat tanlangan yozuvda; aralashmaydi; natijalar alohida", async ({ browser }) => {
  test.setTimeout(180_000);
  const student = await signedIn(browser, studentName);
  // Standart (o'zbek lotin interfeysi) — amaldagi lotin.
  await student.goto("/uz/linguistics/phonetics");
  await expect(switcher(student).getByRole("button", { name: S.name.latn, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(student.getByRole("heading", { level: 3, name: LATN.title })).toBeVisible();
  await expect(student.getByText(CYRL.title)).toHaveCount(0);

  // Kirill: bo'lim ro'yxati, mavzu matni va mashqlar kirillda; lotin nomi yo'q.
  await choose(student, "cyrl");
  await expect(student.getByRole("heading", { level: 3, name: CYRL.title })).toBeVisible();
  await expect(student.getByText(LATN.title, { exact: true })).toHaveCount(0);
  await expect(student.getByText(S.status.cyrl)).toBeVisible();
  await student.getByRole("link", { name: L.open.topicNamed.replace("{title}", CYRL.title) }).click();
  await expect(student.getByRole("heading", { level: 1, name: CYRL.title })).toBeVisible();
  // Kirill mavzu matnida (sarlavha, maqsad, ma'ruza) lotin so'zlari yo'q — yozuvlar aralashmaydi. Interfeys yozuvlari
  // (o'zbek lotin interfeysi) bundan mustasno, shuning uchun faqat kontent qismlari olinadi.
  const lecture = student.locator("main article").first();
  const text = [await lecture.locator("h1").innerText(), await lecture.locator("> div.mt-8").first().innerText()].join("\n");
  expect(text.match(/[A-Za-zʻ]{3,}/g) ?? []).toEqual([]);
  const single = CYRL.exercises.find((exercise) => exercise.kind === "single" && exercise.audience === "practice")!;
  const card = exerciseCard(student, single.prompt);
  await card.getByLabel(single.options![single.correct![0]!]!, { exact: true }).check();
  await card.getByRole("button", { name: L.exercise.check }).click();
  await expect(card.getByText(L.exercise.correct)).toBeVisible();
  await expectNoAxeViolations(student);

  // Alifbo bo'limi: kirill — kirill alifbosi dasturi (L-01K); yangi lotin — L-01Y va maqom.
  await student.goto("/uz/linguistics/alphabet");
  await expect(student.getByRole("heading", { level: 3, name: ALPHA_K.title })).toBeVisible();
  await choose(student, "latn2027");
  await expect(student.getByRole("heading", { level: 3, name: ALPHA_Y.title })).toBeVisible();
  await expect(student.getByText(ALPHA_K.title)).toHaveCount(0);
  await expect(student.getByTestId("latn2027-status")).toContainText("2027-04-22");
  await student.goto("/uz/linguistics/phonetics");
  await expect(student.getByRole("heading", { level: 3, name: NEO.title })).toBeVisible();

  // Boshqa yozuvdagi mavzu havolasi ochilsa — yozuvi aytiladi va tanlangan yozuvdagi nusxaga havola.
  const [latnLecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where code = $1 and script = 'latn'", [LATN.code]);
  const [neoLecture] = await accounts.query<{ id: string }>("select id::text from public.lg_lectures where code = $1 and script = 'latn2027'", [LATN.code]);
  await student.goto(`/uz/linguistics/lectures/${latnLecture!.id}`);
  const banner = student.getByTestId("topic-script");
  await expect(banner).toContainText(S.topicIn.replace("{script}", S.name.latn));
  await banner.getByRole("link").click();
  await expect(student).toHaveURL(new RegExp(`/uz/linguistics/lectures/${neoLecture!.id}$`));
  await expect(student.getByRole("heading", { level: 1, name: NEO.title })).toBeVisible();

  // Bosh sahifa: alifbo va fonetika — yangi lotinda; boshqa bo'limlarda «hali nashr qilinmagan».
  await student.goto("/uz/linguistics");
  await expect(student.locator("main li").filter({ hasText: SECTION_TITLES.morphology })).toContainText(S.notReady);
  await expectNoAxeViolations(student);
  for (const width of [390, 360]) {
    await student.setViewportSize({ width, height: 800 });
    await expectNoHorizontalScroll(student);
  }

  // Natijalar yozuv bo'yicha alohida: kirill mashqi kirillda hisoblanadi, lotinda — yo'q (lotin progressi o'zgarmaydi).
  const attempts = await accounts.query<{ script: string; n: number }>(
    "select e.script, count(*)::int as n from public.lg_attempts a join public.lg_exercises e on e.id = a.exercise_id join auth.users u on u.id = a.student_id where u.email = $1 group by e.script",
    [authIdentifier(studentName)],
  );
  expect(attempts).toEqual([{ script: "cyrl", n: 1 }]);
});

test("kirill interfeysi: standart o'quv yozuvi — kirill", async ({ browser }) => {
  const student = await signedIn(browser, studentName, "uz-Cyrl");
  await student.goto("/uz-Cyrl/linguistics/phonetics");
  const K = uzCyrl.Linguistics.script;
  await expect(student.getByRole("group", { name: K.label }).getByRole("button", { name: K.name.cyrl, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(student.getByRole("heading", { level: 3, name: CYRL.title })).toBeVisible();
});

test("Admin: yozuv bo'yicha ro'yxat, qamrov, avtomatik qoralama va «moslashtirildi» belgisi", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await signedIn(browser, adminName);
  await admin.goto("/uz/linguistics/manage?script=cyrl");
  await expect(admin.getByRole("navigation", { name: S.manageTabs }).getByRole("link", { name: S.name.cyrl })).toHaveAttribute("aria-current", "page");
  await expect(admin.getByText(CYRL.title).first()).toBeVisible();
  await expect(admin.getByText(LATN.title, { exact: true })).toHaveCount(0);

  await admin.getByRole("link", { name: S.coverage.link }).click();
  await expect(admin.getByRole("heading", { level: 1, name: S.coverage.title })).toBeVisible();
  const row = (title: string) => admin.locator("tbody tr").filter({ hasText: title });
  // L-02-01: ikkala yozuvda qo'lda moslashtirilgan variant.
  await expect(row(LATN.title)).toContainText(S.coverage.manual);
  await expectNoAxeViolations(admin);

  // L-02-03: variant yo'q — avtomatik kirill qoralamasi (mavzu + mashqlar + test).
  await row(AUTO_BASE.title)
    .getByRole("button", { name: S.coverage.createNamed.replace("{title}", AUTO_BASE.title).replace("{script}", S.name.cyrl) })
    .click();
  await expect(admin).toHaveURL(/\/uz\/linguistics\/manage\/lectures\/[0-9a-f-]{36}\?variant=1$/);
  await expect(admin.getByText(S.coverage.created)).toBeVisible();
  await expect(admin.getByTestId("editor-script")).toContainText(S.autoNote);
  const created = await accounts.query<{ kind: string; n: number; origins: string[] }>(
    `select 'lecture' as kind, count(*)::int as n, array_agg(distinct origin) as origins from public.lg_lectures where code = $1 and script = 'cyrl'
     union all select 'exercise', count(*)::int, array_agg(distinct origin) from public.lg_exercises where code like $2 and script = 'cyrl'
     union all select 'test', count(*)::int, array_agg(distinct origin) from public.lg_tests where code = $3 and script = 'cyrl'`,
    [AUTO_BASE.code, `${AUTO_BASE.code}-%`, AUTO_BASE.test?.code ?? "-"],
  );
  expect(created).toEqual([
    { kind: "lecture", n: 1, origins: ["auto"] },
    { kind: "exercise", n: AUTO_BASE.exercises.length, origins: ["auto"] },
    { kind: "test", n: AUTO_BASE.test ? 1 : 0, origins: AUTO_BASE.test ? ["auto"] : [null] },
  ]);
  // Kalit ham o'girilgan (matnli javoblar kirillda), tuzilma — bir xil.
  const keys = await accounts.query<{ latn: unknown; cyrl: unknown; kind: string }>(
    `select b.kind, (select answer from public.lg_exercise_keys where exercise_id = b.id) as latn, (select answer from public.lg_exercise_keys where exercise_id = v.id) as cyrl
       from public.lg_exercises b join public.lg_exercises v on v.variant_of = b.id and v.script = 'cyrl' where b.code like $1 and b.script = 'latn'`,
    [`${AUTO_BASE.code}-%`],
  );
  expect(keys.length).toBe(AUTO_BASE.exercises.length);
  for (const key of keys) expect(JSON.stringify(key.cyrl)).not.toMatch(/[a-z]{2,}/);

  // Mutaxassis moslashtirdi — «avtomatik» belgisi olib tashlanadi.
  await admin.getByRole("button", { name: S.markReviewed }).click();
  await expect(admin.getByTestId("editor-script")).not.toContainText(S.autoNote);
  await admin.goto("/uz/linguistics/manage/scripts");
  await expect(row(AUTO_BASE.title)).toContainText(S.coverage.manual);
  await admin.setViewportSize({ width: 390, height: 800 });
  await expectNoHorizontalScroll(admin);
});
