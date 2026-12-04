import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uzCyrl from "../../messages/uz-Cyrl.json";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";

/**
 * P moduli — Pedagogik kuzatuv (docs/modules/pedagogical-observation/) haqiqiy brauzer va haqiqiy Supabase bilan:
 * Admin xarita va rubrikani tasdiqlaydi, dars yaratadi, video va muqova yuklaydi, rozilikni tasdiqlab e'lon qiladi;
 * talaba darsni topadi, videoni ko'radi, vaqt belgili qayd qo'shadi/tahrirlaydi/o'chiradi, xaritani to'ldiradi
 * (avtosaqlash, sahifa yangilangach saqlangan), topshiradi; Admin qaytaradi; talaba tuzatib qayta topshiradi; Admin
 * baholaydi; talaba natija va tarixni ko'radi. Kirish nazorati va 4 til ham tekshiriladi.
 *
 * Video — sintetik sinov tasviri (fixtures/sample-lesson.mp4, VP9, 6 soniya): haqiqiy odam tasviri ishlatilmaydi.
 * Testlar ketma-ket; yaratilgan fayllar Storage API orqali, qatorlar sinov hisoblari bilan birga o'chiriladi.
 */
test.describe.configure({ mode: "serial" });

const o = uz.Observation;
const VIDEO = path.join(__dirname, "fixtures", "sample-lesson.mp4");
const POSTER = path.join(__dirname, "fixtures", "sample-poster.png");
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/** Next.js oldingi sahifalarni yashirin saqlaydi: tekshiruv faqat ko'rinib turgan elementga. */
const shown = (page: Page, text: string | RegExp, exact = false) => page.getByText(text, { exact }).filter({ visible: true }).first();

/** Dizaynni ko'z bilan tekshirish uchun ixtiyoriy skrinshot (faqat OBSERVATION_SCREENSHOT_DIR berilsa; CI'da yo'q). */
async function snapshot(page: Page, name: string): Promise<void> {
  const dir = process.env.OBSERVATION_SCREENSHOT_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  // Ekran ko'rinishi: qotirilgan (sticky) elementlar haqiqiy joyida — to'liq sahifa rasmida ular aylantirish joyida chiziladi.
  await page.screenshot({ path: `${dir}/${name}-viewport.png` });
  await page.emulateMedia({ colorScheme: "dark" });
  // Rang o'tishlari (150 ms) tugashini kutish: aks holda skrinshotda oraliq ranglar chiqadi.
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/${name}-dark.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: "light" });
}

/** Xarita bo'limini ochadi (yopiq bo'lsa sarlavhasini bosib). */
async function openSection(page: Page, code: string): Promise<void> {
  const section = page.locator(`#section-${code}`).filter({ visible: true }).first();
  if (!(await section.evaluate((element: HTMLDetailsElement) => element.open))) await section.locator("summary").click();
  await expect(section).toHaveAttribute("open", "");
}

let accounts: TestAccounts;
let adminUsername = "";
let learnerUsername = "";
let adminPage: Page;
let learnerPage: Page;
let lessonId = "";
let expertPage: Page;
let otherExpertPage: Page;
let otherExpertUsername = "";
let expertUsername = "";
let observationId = "";
const names = { map: "", rubric: "", lesson: "", sectionA: "Darsning maqsadi", sectionB: "Umumiy xulosa" };
const indicators = ["Maqsad o'quvchilarga tushunarli aytildi", "Topshiriqlar maqsadga xizmat qildi"];
const criteria = ["Dalillar sifati", "Xulosa asosliligi"];

const MAP = {
  sections: [
    {
      code: "goal",
      group: "observation",
      title: { uz: names.sectionA },
      indicators: indicators.map((text, index) => ({ code: `goal_i${index + 1}`, text: { uz: text } })),
      analysis: { prompt: { uz: "Maqsadga erishilganini qanday dalillar ko'rsatdi?" }, required: true, minChars: 30 },
      evidence: { required: true, min: 1 },
    },
    {
      code: "summary",
      group: "synthesis",
      title: { uz: names.sectionB },
      indicators: [],
      analysis: { prompt: { uz: "Asosiy xulosangiz va tavsiyangiz" }, required: true, minChars: 20 },
      evidence: { required: false, min: 0 },
    },
  ],
};
const RUBRIC = {
  levels: [
    { value: 1, label: { uz: "Boshlang'ich" } },
    { value: 2, label: { uz: "Rivojlanayotgan" } },
    { value: 3, label: { uz: "Yetarli" } },
    { value: 4, label: { uz: "Namunali" } },
  ],
  criteria: [
    { code: "evidence", title: { uz: criteria[0] }, weight: 60, descriptors: { "4": { uz: "Har bir xulosa vaqt belgili dalil bilan." } } },
    { code: "conclusion", title: { uz: criteria[1] }, weight: 40 },
  ],
  bands: [
    { min: 88, label: { uz: "Yuqori daraja" } },
    { min: 75, label: { uz: "Yaxshi daraja" } },
    { min: 50, label: { uz: "Rivojlanish bosqichi" } },
    { min: 0, label: { uz: "Boshlang'ich bosqich" } },
  ],
};

test.beforeAll(async ({ browser }) => {
  accounts = await TestAccounts.connect();
  adminUsername = await accounts.admin();
  learnerUsername = await accounts.activeUser("po_learner");
  const s = accounts.suffix;
  names.map = `Sinov xaritasi ${s}`;
  names.rubric = `Sinov rubrikasi ${s}`;
  names.lesson = `Sinov darsi: unli tovushlar ${s}`;
  // Xarita va rubrika qoralamalari — Admin nomidan (aal2) baza funksiyasi orqali; tasdiqlash interfeysda tekshiriladi.
  const adminId = await accounts.userId(adminUsername);
  await asUser(adminId, "select public.po_create_map_version($1, $2, $3)", [`br_map_${s}`, { uz: names.map }, MAP]);
  await asUser(adminId, "select public.po_create_rubric_version($1, $2, $3)", [`br_rubric_${s}`, { uz: names.rubric }, RUBRIC]);
  adminPage = await signedIn(browser, adminUsername);
  learnerPage = await signedIn(browser, learnerUsername);
});

test.afterAll(async () => {
  try {
    if (lessonId) {
      const storage = createClient(process.env.SUPABASE_API_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } }).storage;
      const listed = await storage.from("observation-media").list(`lessons/${lessonId}`);
      const files = (listed.data ?? []).map((entry) => `lessons/${lessonId}/${entry.name}`);
      if (files.length) await storage.from("observation-media").remove(files);
    }
  } finally {
    await accounts?.cleanup();
  }
});

async function asUser(userId: string, sql: string, params: unknown[]): Promise<void> {
  await accounts.query("begin");
  try {
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal2" })]);
    await accounts.query("set local role authenticated");
    await accounts.query(sql, params);
    await accounts.query("commit");
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

const cspViolations = (page: Page) => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

async function signedIn(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext({ locale: "uz-UZ" })).newPage();
  // CSP buzilishlari yoziladi (D-68: video va muqova CSP bilan mos bo'lishi kerak).
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const store = window as unknown as { __csp?: string[] };
      (store.__csp ??= []).push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  // Tasdiqlash oynalari (window.confirm) — "Ha".
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/uz/login");
  await logIn(page, username);
  return page;
}

/** Kirish sahifasida username va parol bilan kirish (sahifa kirish formasida turgan bo'lishi kerak). */
async function logIn(page: Page, username: string): Promise<void> {
  const f = uz.Auth.fields;
  await page.getByLabel(f.username.label, { exact: true }).fill(username);
  await page.getByLabel(f.password.label, { exact: true }).fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
}

const goalAnalysis = (target: Page) => target.getByLabel(MAP.sections[0]!.analysis.prompt.uz);
const summaryAnalysis = (target: Page) => target.getByLabel(MAP.sections[1]!.analysis.prompt.uz);

test("Admin: xarita va rubrikani tasdiqlaydi, dars yaratadi, video va muqova yuklaydi, rozilik bilan e'lon qiladi", async () => {
  const page = adminPage;
  const m = o.manage;
  for (const title of [names.map, names.rubric]) {
    await page.goto("/uz/observation/manage/versions");
    await page.getByRole("link", { name: `${title} — v1` }).click();
    // Ekspert ko'rigi yozuvisiz tasdiqlash tugmasi faol emas.
    await expect(page.getByRole("button", { name: m.versions.approve })).toBeDisabled();
    await page.getByLabel(m.versions.expertReview, { exact: true }).fill("Sinov eksperti (metodist), 2026-12-02: mazmun koʻrib chiqildi.");
    await page.getByRole("button", { name: m.versions.approve }).click();
    await expect(shown(page, o.versionStatus.approved, true)).toBeVisible();
  }

  await page.goto("/uz/observation/manage/lessons/new");
  await page.getByRole("textbox", { name: m.form.title, exact: true }).fill(names.lesson);
  await page.getByRole("textbox", { name: m.form.topic, exact: true }).fill("Unli tovushlar");
  await page.getByLabel(m.form.objective).fill("O'quvchilar unli tovushlarni eshitib ajrata oladi va misol keltiradi.");
  await page.getByLabel(m.form.instructions).fill("O'qituvchi savollaridan keyin kutish vaqtiga e'tibor bering.");
  // TD-5: kutilgan dars davomiyligi (video 6 soniya — keyin ogohlantirish chiqadi, e'lon to'xtamaydi).
  await page.getByRole("textbox", { name: m.form.expectedMinutes }).fill("45");
  await page.getByLabel(m.form.map, { exact: true }).selectOption({ label: `${names.map} — v1 (${o.versionStatus.approved})` });
  await page.getByLabel(m.form.rubric, { exact: true }).selectOption({ label: `${names.rubric} — v1 (${o.versionStatus.approved})` });
  await page.getByRole("button", { name: m.form.create }).click();
  await expect(page).toHaveURL(/\/uz\/observation\/manage\/lessons\/[0-9a-f-]{36}\?created=1$/);
  lessonId = /lessons\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  await expect(shown(page, m.created)).toBeVisible();

  // TD-1: sekin tarmoq (CDP bilan yuklash tezligi ~1 KB/s, 1 MB lik video) — qolgan vaqt va server chegarasi (5 daqiqa) haqida
  // oldindan ogohlantirish; «Bekor qilish» yuklashni to'xtatadi (fayl qolmaydi — baza testlari va J-3).
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 1000 });
  // 1 MB lik video: sinov videosi + MP4 «free» qutisi (to'g'ri tuzilma — brauzer davomiylikni o'qiydi, server imzoni qabul qiladi).
  const padding = 1024 * 1024;
  const freeBox = Buffer.alloc(padding);
  freeBox.writeUInt32BE(padding, 0);
  freeBox.write("free", 4, "ascii");
  await page.getByLabel(m.media.chooseVideo).setInputFiles({ name: "katta-dars.mp4", mimeType: "video/mp4", buffer: Buffer.concat([readFileSync(VIDEO), freeBox]) });
  await page.getByRole("button", { name: m.media.upload, exact: true }).first().click();
  await expect(shown(page, m.media.slowWarning.split("{minutes}")[0]!)).toBeVisible({ timeout: 20_000 });
  await expect(shown(page, new RegExp(m.media.remaining.replace("{time}", "\\d+:\\d{2}")))).toBeVisible();
  await page.getByRole("button", { name: m.media.cancel }).click();
  await expect(shown(page, m.media.cancelled)).toBeVisible();
  // Bekor qilingan yuklash darsga biriktirilmaydi — hatto fayl serverga yetib bo'lgan bo'lsa ham (server so'rov signalini
  // tekshiradi). Aks holda u keyinroq tugab, keyingi yuklangan videoning o'rnini egallashi mumkin edi.
  await page.waitForTimeout(3000);
  expect(await accounts.query<{ video_path: string | null }>("select video_path from public.po_lessons where id = $1", [lessonId])).toEqual([{ video_path: null }]);
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await cdp.detach();
  await page.getByLabel(m.media.chooseVideo).setInputFiles(VIDEO);

  // Ikki marta bosish faqat bitta yuklash so'rovini beradi (fayl tekshirilayotganda ham).
  let videoUploads = 0;
  const countUploads = (request: { method(): string; url(): string }) => {
    if (request.method() === "POST" && request.url().includes("/media?kind=video")) videoUploads += 1;
  };
  page.on("request", countUploads);
  // Ikki bosish bitta sinxron tsiklda (React qayta chizishga ulgurmaydi — eng og'ir holat).
  await page.getByRole("button", { name: m.media.upload, exact: true }).first().evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(shown(page, m.media.uploaded)).toBeVisible({ timeout: 30_000 });
  page.off("request", countUploads);
  expect(videoUploads).toBe(1);
  await expect(page.getByLabel(m.media.replaceVideo)).toBeVisible();
  await page.getByLabel(m.media.choosePoster).setInputFiles(POSTER);
  await page.getByRole("button", { name: m.media.upload, exact: true }).nth(1).click();
  await expect(page.getByLabel(m.media.replacePoster)).toBeVisible({ timeout: 30_000 });
  // Brauzer o'qigan davomiylik saqlangan (0:06).
  await expect(shown(page, /^0:06/)).toBeVisible();
  // TD-5: video kutilgan 45 daqiqadan ancha qisqa — Admin'ga ogohlantirish (e'lonni to'xtatmaydi: pastda e'lon qilinadi).
  await expect(shown(page, fill(m.durationShort, { video: "0:06", expected: 45 }))).toBeVisible();
  // Yangi maydon, ogohlantirish va yuklash bloki — qulaylik tekshiruvi (WCAG 2.2 AA).
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: m.confirmConsent }).click();
  await expect(shown(page, fill(m.consentGiven, { date: "" }).replace(/\.$/, "").trim())).toBeVisible();
  // B-05: voyaga yetmaganlar belgilanmaguncha e'lon tugmasi faol emas, sababi yozilgan (baza ham rad etadi — baza testlari).
  await expect(shown(page, m.minorsUnset)).toBeVisible();
  await expect(page.getByRole("button", { name: m.publish, exact: true })).toBeDisabled();
  await expect(shown(page, m.notReady)).toBeVisible();
  await page.getByRole("button", { name: m.markNoMinors }).click();
  await expect(shown(page, m.minorsNo)).toBeVisible();
  await page.getByRole("button", { name: m.publish, exact: true }).click();
  await expect(shown(page, o.lessonStatus.published, true)).toBeVisible();
  // E'lon qilingach video almashtirilmaydi.
  await expect(shown(page, m.mediaLocked)).toBeVisible();
  // Yuklash (blob: orqali davomiylik) va video ko'rish CSP bilan mos.
  expect(await cspViolations(page)).toEqual([]);
  await snapshot(page, "manage-lesson");
});

test("talaba: darsni topadi, videoni ko'radi, qaydlar bilan xaritani to'ldiradi; ikki oyna va brauzer zaxirasi", async ({ browser }) => {
  // Ikki oyna va zaxira stsenariylari bilan uzun oqim.
  test.setTimeout(120_000);
  const page = learnerPage;
  await page.goto("/uz/observation");
  await expect(page.getByRole("heading", { level: 1, name: o.home.title })).toBeVisible();
  // Kutubxona qidiruvi.
  await snapshot(page, "home");
  await page.getByLabel(o.library.search).fill(accounts.suffix);
  await expect(shown(page, fill(o.library.found, { count: 1 }))).toBeVisible();
  await page.getByRole("link", { name: names.lesson }).click();
  await expect(page).toHaveURL(new RegExp(`/uz/observation/lessons/${lessonId}$`));
  await page.getByRole("button", { name: o.lesson.start }).click();

  // Video server orqali yuklanadi; boshqaruv ishlaydi.
  const video = page.locator("video");
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState), { timeout: 20_000 }).toBeGreaterThan(0);
  await expect(shown(page, "0:00 / 0:06")).toBeVisible();
  await snapshot(page, "workspace-start");
  await page.getByRole("button", { name: fill(o.player.forward, { seconds: 10 }) }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => Math.round(element.currentTime))).toBe(6);
  await page.getByRole("button", { name: fill(o.player.back, { seconds: 10 }) }).click();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBe(0);
  await page.getByLabel(o.player.speed).selectOption("1.5");
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.playbackRate)).toBe(1.5);

  // Qayd: qo'shish (bo'limga dalil), tahrirlash; ikkinchisini qo'shib o'chirish.
  const n = o.notes;
  await page.getByRole("textbox", { name: n.newLabel, exact: true }).fill("O'qituvchi maqsadni doskaga yozdi");
  await page.getByLabel(n.time, { exact: true }).fill("0:03");
  await page.getByLabel(n.section).selectOption({ label: names.sectionA });
  await page.getByRole("button", { name: n.add }).click();
  await expect(page.getByRole("region", { name: n.title }).getByRole("button", { name: fill(n.jump, { time: "0:03" }) })).toBeVisible();
  // Qayd xarita bo'limida dalil sifatida ham ko'rinadi.
  await expect(page.locator("#section-goal").getByRole("button", { name: fill(o.map.jump, { time: "0:03" }) })).toBeVisible();
  await expect(page.getByRole("button", { name: fill(o.player.jumpToNote, { time: "0:03" }) })).toBeVisible();
  await page.getByRole("button", { name: fill(n.editAt, { time: "0:03" }) }).click();
  await page.getByRole("textbox", { name: n.editLabel, exact: true }).fill("O'qituvchi maqsadni doskaga yozdi va o'quvchilar bilan o'qidi");
  await page.getByRole("button", { name: n.update }).click();
  await expect(shown(page, "o'quvchilar bilan o'qidi")).toBeVisible();
  // Tahrirlashda vaqt saqlanadi (joriy video vaqti bilan almashtirilmaydi).
  await expect(page.getByRole("region", { name: n.title }).getByRole("button", { name: fill(n.jump, { time: "0:03" }) })).toBeVisible();
  await page.getByRole("textbox", { name: n.newLabel, exact: true }).fill("Vaqtincha qayd");
  await page.getByLabel(n.time, { exact: true }).fill("5");
  await page.getByRole("button", { name: n.add }).click();
  await page.getByRole("button", { name: fill(n.deleteAt, { time: "0:05" }) }).click();
  await expect(page.getByText("Vaqtincha qayd").filter({ visible: true })).toHaveCount(0);

  // Xarita: hali to'liq emas — topshirish o'chiq.
  await expect(page.getByRole("button", { name: o.workspace.submit })).toBeDisabled();
  for (const indicator of indicators) {
    await page.getByRole("radiogroup", { name: indicator }).getByText(o.ratings.observed, { exact: true }).click();
  }
  await page.getByLabel(MAP.sections[0]!.analysis.prompt.uz).fill("Maqsad doskada yozildi va dars oxirida o'quvchilar bilan tekshirildi (0:03).");
  await openSection(page, "summary");
  await page.getByLabel(MAP.sections[1]!.analysis.prompt.uz).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin.");
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });

  // Sahifa yangilangach hammasi saqlangan.
  await page.reload();
  await expect(page.getByLabel(MAP.sections[0]!.analysis.prompt.uz)).toHaveValue(/dars oxirida o'quvchilar bilan tekshirildi/);
  await expect(page.getByRole("radiogroup", { name: indicators[0]! }).getByRole("radio", { name: o.ratings.observed })).toBeChecked();
  await expect(shown(page, "o'quvchilar bilan o'qidi")).toBeVisible();
  await expect(page.getByRole("region", { name: n.title }).getByRole("button", { name: fill(n.jump, { time: "0:03" }) })).toBeVisible();
  await expectNoAxeViolations(page);
  expect(await cspViolations(page)).toEqual([]);
  await snapshot(page, "workspace");

  // Ikki oyna: ikkinchi oynada javob saqlangach, eski oyna uni ustidan yozmaydi — tushuntiradi va topshirishni to'xtatadi.
  const other = await signedIn(browser, learnerUsername);
  await other.goto(`/uz/observation/lessons/${lessonId}`);
  await goalAnalysis(other).fill("Maqsad doskada yozildi va dars oxirida o'quvchilar bilan tekshirildi (0:03). Boshqa oynadan qo'shimcha.");
  await expect(shown(other, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Eski oyna matni.");
  await expect(shown(page, o.workspace.staleTitle)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: o.workspace.submit })).toBeDisabled();
  await snapshot(page, "workspace-stale");
  await other.context().close();
  await page.reload();
  await expect(goalAnalysis(page)).toHaveValue(/Boshqa oynadan qo'shimcha/);
  await expect(summaryAnalysis(page)).not.toHaveValue(/Eski oyna/);

  // Saqlanmay qolgan javoblar shu brauzer oynasida (sessionStorage) zaxira qilinadi va qayta ochilganda tiklanadi (versiya mos kelsa).
  const [saved] = await accounts.query<{ id: string; answers_revision: number; answers: Record<string, Record<string, unknown>> }>(
    "select id, answers_revision, answers from public.po_observations where lesson_id = $1",
    [lessonId],
  );
  const pending = { ...saved!.answers, summary: { ...saved!.answers.summary, analysis: "Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Zaxiradan tiklangan." } };
  await page.evaluate(([key, value]) => window.sessionStorage.setItem(key!, value!), [`po.answers.${saved!.id}`, JSON.stringify({ revision: saved!.answers_revision, answers: pending })]);
  await page.reload();
  await expect(shown(page, o.workspace.restored)).toBeVisible();
  await expect(summaryAnalysis(page)).toHaveValue(/Zaxiradan tiklangan/);
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  // Saqlangach matn brauzerda qolmaydi (faqat «saqlangan versiya» belgisi).
  expect(await page.evaluate((key) => window.sessionStorage.getItem(key) ?? "", `po.answers.${saved!.id}`)).not.toContain("Zaxiradan tiklangan");

});

test("talaba: ma'lumot yo'qolmaydi — «Orqaga» (Activity), javobi yo'qolgan va muvaffaqiyatsiz saqlash, internet uzilishi, seans tugashi; keyin topshiradi", async () => {
  test.setTimeout(150_000);
  const page = learnerPage;
  const [row] = await accounts.query<{ id: string }>("select id from public.po_observations where lesson_id = $1", [lessonId]);
  const key = `po.answers.${row!.id}`;
  /** Brauzerdagi saqlanmagan javoblar zaxirasi (matni); «saqlangan versiya» belgisi matnsiz — bo'sh qator. */
  const backup = () =>
    page.evaluate((name) => {
      const raw = window.sessionStorage.getItem(name);
      return raw && !(JSON.parse(raw) as { saved?: boolean }).saved ? raw : "";
    }, key);
  const stored = async () => (await accounts.query<{ text: string | null }>("select answers -> 'summary' ->> 'analysis' as text from public.po_observations where id = $1", [row!.id]))[0]?.text ?? "";
  const visibleSummary = () => page.locator("#section-summary").filter({ visible: true }).first();
  /** Javoblarni saqlash so'rovini (matnida `marker` bor) server yetib bo'lmagandek to'xtatadi. */
  const failSavesWith = (marker: string) =>
    page.route("**/api/observation/answers/*", async (route) => {
      if ((route.request().postData() ?? "").includes(marker)) return route.abort("failed");
      return route.continue();
    });
  await page.goto(`/uz/observation/lessons/${lessonId}`);

  // 1. «Orqaga»: Next sahifani yashirib saqlaydi (Activity — DOM va holat qoladi; tekshiriladi). Chiqishda saqlanmagan
  // matn yuboriladi (bazada tekshiriladi), qaytgach bitta oynada soxta ziddiyat yo'q va oxirgi matn saqlanadi.
  await openSection(page, "summary");
  await page.evaluate(() => document.querySelectorAll<HTMLElement>("#section-summary").forEach((element) => (element.dataset.probe = "kept")));
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Chiqishdan oldin yozildi.");
  await page.getByRole("link", { name: o.nav.home, exact: true }).first().click();
  await expect(page).toHaveURL(/\/uz\/observation$/);
  await expect.poll(stored, { timeout: 15_000 }).toContain("Chiqishdan oldin yozildi");
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/uz/observation/lessons/${lessonId}$`));
  await expect(visibleSummary()).toHaveAttribute("data-probe", "kept");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Qaytgandan keyin yozildi.");
  // Holat yozuvidagi oldingi «Saqlandi» bilan adashmaslik uchun bazadan ham tekshiriladi (yangilash poygasi — 4-band).
  await expect.poll(stored, { timeout: 15_000 }).toContain("Qaytgandan keyin yozildi");
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await expect(shown(page, o.workspace.staleShort)).toHaveCount(0);
  await page.reload();
  await expect(summaryAnalysis(page)).toHaveValue(/Qaytgandan keyin yozildi/);

  // 2. Saqlash muvaffaqiyatsiz (server yetib bo'lmaydi), talaba boshqa sahifaga o'tib «Orqaga» qaytadi: yashirilgan sahifa
  // qayta ko'rsatilganda brauzer zaxirasi o'chib ketmasligi kerak (Q-1: tiklash faqat bir marta). Keyin «Qayta urinish».
  await failSavesWith("Saqlanmagan zaxira");
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Saqlanmagan zaxira.");
  await expect(shown(page, o.workspace.retry, true)).toBeVisible({ timeout: 15_000 });
  expect(await backup()).toContain("Saqlanmagan zaxira");
  await page.getByRole("link", { name: o.nav.home, exact: true }).first().click();
  await expect(page).toHaveURL(/\/uz\/observation$/);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/uz/observation/lessons/${lessonId}$`));
  await expect(summaryAnalysis(page)).toHaveValue(/Saqlanmagan zaxira/);
  // Qayta ko'rsatilgandan keyingi effektlar ishlab bo'lishi uchun.
  await page.waitForTimeout(1_000);
  expect(await backup()).toContain("Saqlanmagan zaxira");
  expect(await stored()).not.toContain("Saqlanmagan zaxira");
  await page.unroute("**/api/observation/answers/*");
  await shown(page, o.workspace.retry, true).click();
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  expect(await backup()).toBe("");
  expect(await stored()).toContain("Saqlanmagan zaxira");

  // Saqlash bazaga yetdi, lekin javobi yo'qoldi (tarmoq uzildi); talaba yozishda davom etadi: keyingi saqlash soxta
  // ziddiyatsiz o'tadi va oxirgi matn saqlanadi.
  let dropped = false;
  await page.route("**/api/observation/answers/*", async (route) => {
    const request = route.request();
    if (!dropped && (request.postData() ?? "").includes("Javob yoqoldi")) {
      dropped = true;
      await route.fetch();
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Javob yoqoldi.");
  await expect.poll(() => dropped, { timeout: 15_000 }).toBe(true);
  await expect(shown(page, o.workspace.retry, true)).toBeVisible({ timeout: 15_000 });
  await page.unroute("**/api/observation/answers/*");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Javob yoqoldi. Keyin yana yozildi.");
  await expect.poll(stored, { timeout: 15_000 }).toContain("Keyin yana yozildi");
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await expect(shown(page, o.workspace.staleShort)).toHaveCount(0);
  await page.reload();
  await expect(summaryAnalysis(page)).toHaveValue(/Keyin yana yozildi/);


  // 3. Internet butunlay uzildi: saqlash xato beradi, matn brauzer zaxirasida va maydonda qoladi; internet qaytgach
  // «Qayta urinish» saqlaydi.
  await page.context().setOffline(true);
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Internet uzilganda yozildi.");
  await expect(shown(page, o.workspace.retry, true)).toBeVisible({ timeout: 15_000 });
  expect(await backup()).toContain("Internet uzilganda yozildi");
  expect(await stored()).not.toContain("Internet uzilganda yozildi");
  await page.context().setOffline(false);
  await shown(page, o.workspace.retry, true).click();
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await expect.poll(stored).toContain("Internet uzilganda yozildi");
  expect(await backup()).toBe("");

  // 4. Yozib, avtosaqlashni kutmasdan sahifani yangilash: matn yo'qolmaydi (chiqishdagi saqlash `keepalive` bilan yoki
  // brauzer zaxirasidan tiklanadi — qaysi biri tezroq bo'lsa).
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Darhol yangilandi.");
  await page.reload();
  await openSection(page, "summary");
  await expect(summaryAnalysis(page)).toHaveValue(/Darhol yangilandi/);
  await expect.poll(stored, { timeout: 15_000 }).toContain("Darhol yangilandi");

  // 5. Seans tugadi (cookie o'chdi): saqlash «seans tugagan» deb tushuntiradi, matn zaxirada; talaba shu oynada qayta
  // kiradi va darsni ochadi — javob tiklanadi va saqlanadi.
  await page.context().clearCookies();
  await openSection(page, "summary");
  await summaryAnalysis(page).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin. Seans tugaganda yozildi.");
  await expect(shown(page, o.workspace.signedOutTitle)).toBeVisible({ timeout: 15_000 });
  expect(await backup()).toContain("Seans tugaganda yozildi");
  await expectNoAxeViolations(page);
  await page.getByRole("link", { name: o.workspace.signIn }).click();
  await expect(page).toHaveURL(/\/uz\/login/);
  await logIn(page, learnerUsername);
  await page.goto(`/uz/observation/lessons/${lessonId}`);
  await expect(shown(page, o.workspace.restored)).toBeVisible();
  await expect(summaryAnalysis(page)).toHaveValue(/Seans tugaganda yozildi/);
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await expect.poll(stored).toContain("Seans tugaganda yozildi");
  expect(await backup()).toBe("");

  await page.getByRole("button", { name: o.workspace.submit }).click();
  await page.getByRole("button", { name: o.workspace.confirmYes }).click();
  await expect(page).toHaveURL(/\/uz\/observation\/results\/[0-9a-f-]{36}\?submitted=1$/);
  observationId = /results\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  await expect(shown(page, o.results.submittedMessage)).toBeVisible();
  await expect(shown(page, fill(o.results.awaiting, { attempt: 1 }))).toBeVisible();
  // Muvaffaqiyat xabari sahifa fonida — kontrast (WCAG 1.4.3) va boshqa qoidalar.
  await expectNoAxeViolations(page);
});

async function review(decision: "returned" | "graded", levels: [number, number], comment: string) {
  const page = adminPage;
  await page.goto("/uz/observation/review");
  await page.getByRole("link", { name: "Karimova Aziza" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: names.lesson })).toBeVisible();
  for (const [index, title] of criteria.entries()) {
    await page.getByRole("group", { name: title }).getByRole("radio", { name: new RegExp(`^${levels[index]} — `) }).check();
  }
  if (decision === "graded") await snapshot(page, "review");
  await page.getByLabel(decision === "returned" ? o.review.improvements : o.review.strengths, { exact: true }).fill(comment);
  await page.getByRole("button", { name: decision === "returned" ? o.review.return : o.review.grade, exact: true }).click();
  await expect(shown(page, decision === "returned" ? o.review.returnedMessage : o.review.gradedMessage)).toBeVisible();
  if (decision === "graded") await expectNoAxeViolations(page);
}

test("Admin qaytaradi, talaba tuzatib qayta topshiradi, Admin baholaydi; natija va tarix ko'rinadi", async () => {
  await review("returned", [2, 2], "Xulosani dalil bilan kengaytiring.");

  const page = learnerPage;
  await page.goto(`/uz/observation/lessons/${lessonId}`);
  await expect(shown(page, o.lesson.returnedTitle)).toBeVisible();
  await expect(shown(page, "Xulosani dalil bilan kengaytiring.")).toBeVisible();
  await openSection(page, "summary");
  await page.getByLabel(MAP.sections[1]!.analysis.prompt.uz).fill("Maqsadni dars oxirida qayta tekshirish odat bo'lsin: 0:03 dagi lahza buni ko'rsatdi.");
  await expect(shown(page, /^Saqlandi/)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: o.workspace.resubmit }).click();
  await page.getByRole("button", { name: o.workspace.confirmYes }).click();
  await expect(shown(page, fill(o.results.awaiting, { attempt: 2 }))).toBeVisible();

  await review("graded", [4, 3], "Dalillar aniq va vaqt belgisi bilan.");

  await page.goto(`/uz/observation/results/${observationId}`);
  // 60 × 4/4 + 40 × 3/4 = 90 → "Yuqori daraja" (≥ 88).
  await expect(shown(page, "90%")).toBeVisible();
  await expect(shown(page, "Yuqori daraja")).toBeVisible();
  await expect(shown(page, "Dalillar aniq va vaqt belgisi bilan.")).toBeVisible();
  await expect(page.getByRole("heading", { name: o.results.historyTitle })).toBeVisible();
  await expect(shown(page, fill(o.results.attempt, { attempt: 1 }))).toBeVisible();
  await expect(shown(page, o.results.aiNotice)).toBeVisible();
  await expectNoAxeViolations(page);
  await snapshot(page, "results");
});

/** Bitta sahifaning holati: sarlavha, «topilmadi», bo'sh asosiy qism, brauzer xatolari va sahifadagi ichki havolalar. */
interface PageAudit {
  url: string;
  finalUrl: string;
  h1: string;
  notFound: boolean;
  mainText: number;
  text: string;
  errors: string[];
  links: string[];
}

async function auditPage(page: Page, url: string): Promise<PageAudit> {
  const errors: string[] = [];
  const onError = (error: Error) => errors.push(`pageerror: ${error.message}`);
  const onConsole = (message: { type(): string; text(): string }) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  try {
    await page.goto(url);
    // Sahifa oqim bilan keladi: sarlavha chiqquncha kutiladi (video tarmoqni band qiladi — "networkidle" kutilmaydi).
    await page.locator("main h1").filter({ visible: true }).first().waitFor({ timeout: 15_000 }).catch(() => undefined);
    const main = page.locator("main").filter({ visible: true }).first();
    const h1 = (await page.locator("h1").filter({ visible: true }).first().textContent().catch(() => "")) ?? "";
    const links = await main.locator("a[href^='/']").evaluateAll((items) => items.map((item) => item.getAttribute("href") ?? ""));
    return {
      url,
      finalUrl: new URL(page.url()).pathname,
      h1: h1.trim(),
      notFound: h1.trim() === uz.NotFound.title,
      mainText: ((await main.textContent()) ?? "").trim().length,
      text: ((await main.innerText()) ?? "").replace(/\s+/g, " ").trim(),
      errors,
      links: [...new Set(links)].filter((href) => !href.startsWith("/api/auth/")),
    };
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
  }
}

test("audit: har bir P sahifasi har bir rol uchun — bo'sh sahifa, xato, singan havola yo'q; ruxsatlar kutilganidek", async ({ browser }) => {
  test.setTimeout(240_000);
  // Biriktirilgan Expert (talabaning muassasasi va guruhiga) va biriktirilmagan Expert.
  const learnerId = await accounts.userId(learnerUsername);
  const adminId = await accounts.userId(adminUsername);
  const [institution] = await accounts.query<{ id: string }>("select id::text from public.institutions where name->>'uz' = 'Namangan davlat universiteti'");
  await accounts.query("update public.profiles set institution_id = $2, group_name = 'BT-21' where id = $1", [learnerId, institution!.id]);
  expertUsername = await accounts.activeUser("po_exp");
  otherExpertUsername = await accounts.activeUser("po_exp2");
  for (const username of [expertUsername, otherExpertUsername]) {
    await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'expert')", [await accounts.userId(username)]);
  }
  await accounts.query(
    "insert into public.expert_assignments (expert_id, institution_id, group_name, module_code, assigned_by) values ($1, $2, 'bt-21', 'pedagogical_observation', $3)",
    [await accounts.userId(expertUsername), institution!.id, adminId],
  );
  expertPage = await signedIn(browser, expertUsername);
  otherExpertPage = await signedIn(browser, otherExpertUsername);

  const [submission] = await accounts.query<{ id: string }>(
    "select id::text from public.po_submissions where observation_id = $1 order by attempt desc limit 1",
    [observationId],
  );
  const [lessonRow] = await accounts.query<{ map_id: string; rubric_id: string }>("select map_id::text, rubric_id::text from public.po_lessons where id = $1", [lessonId]);
  const urls = {
    home: "/uz/observation",
    lesson: `/uz/observation/lessons/${lessonId}`,
    results: `/uz/observation/results/${observationId}`,
    review: "/uz/observation/review",
    reviewItem: `/uz/observation/review/${submission!.id}`,
    manage: "/uz/observation/manage",
    newLesson: "/uz/observation/manage/lessons/new",
    manageLesson: `/uz/observation/manage/lessons/${lessonId}`,
    versions: "/uz/observation/manage/versions",
    map: `/uz/observation/manage/versions/map/${lessonRow!.map_id}`,
    rubric: `/uz/observation/manage/versions/rubric/${lessonRow!.rubric_id}`,
  };
  const roles = { admin: adminPage, learner: learnerPage, expert: expertPage, otherExpert: otherExpertPage };
  const report: Record<string, Record<string, Omit<PageAudit, "links" | "url" | "text">>> = {};
  const texts: Record<string, string> = {};
  const allLinks = new Map<string, string>();
  for (const [role, page] of Object.entries(roles)) {
    report[role] = {};
    for (const [name, url] of Object.entries(urls)) {
      const { links, finalUrl, h1, notFound, mainText, errors, text } = await auditPage(page, url);
      report[role]![name] = { finalUrl, h1, notFound, mainText, errors };
      texts[`${role}:${name}`] = text;
      for (const link of links) allLinks.set(`${role} ${link}`, `${role}:${name}`);
    }
  }
  const out = process.env.OBSERVATION_AUDIT_OUT;
  if (out) (await import("node:fs")).writeFileSync(out, JSON.stringify({ report, texts, links: Object.fromEntries(allLinks) }, null, 2));

  // Brauzer xatosi yo'q, har sahifada sarlavha va mazmun bor.
  for (const [role, pages] of Object.entries(report)) {
    for (const [name, result] of Object.entries(pages)) {
      expect(result.errors, `${role} ${name}`).toEqual([]);
      expect(result.h1, `${role} ${name}: sarlavha`).not.toBe("");
      expect(result.mainText, `${role} ${name}: bo'sh sahifa`).toBeGreaterThan(40);
    }
  }
  // Ruxsatlar matritsasi: kutilgan sahifalar ochiladi, qolganlari «topilmadi» (ma'lumot oshkor qilinmaydi).
  const open: Record<keyof typeof roles, (keyof typeof urls)[]> = {
    admin: ["home", "lesson", "review", "reviewItem", "manage", "newLesson", "manageLesson", "versions", "map", "rubric"],
    learner: ["home", "lesson", "results"],
    expert: ["home", "lesson", "review", "reviewItem", "manage", "newLesson", "manageLesson", "versions", "map", "rubric"],
    otherExpert: ["home", "lesson", "review"],
  };
  for (const [role, pages] of Object.entries(report)) {
    for (const [name, result] of Object.entries(pages)) {
      const expected = open[role as keyof typeof roles].includes(name as keyof typeof urls);
      expect(result.notFound, `${role} ${name}: ${expected ? "ochilishi kerak" : "yopiq bo'lishi kerak"}`).toBe(!expected);
    }
  }
  // Biriktirilgan Expert talabaning ishini navbatda ko'radi; biriktirilmagani bo'sh navbat emas, sababini ko'radi.
  expect(texts["expert:review"]).toContain("Karimova Aziza");
  expect(texts["otherExpert:review"]).toContain(o.review.notAssignedTitle);
  expect(texts["otherExpert:review"]).not.toContain("Karimova");
  expect(texts["expert:review"]).not.toContain(o.review.notAssignedTitle);
  expect(texts["admin:review"]).not.toContain(o.review.notAssignedTitle);

  // Sahifalardagi har bir ichki havola o'sha rol seansi bilan brauzerda ochiladi: «topilmadi» emas, xato yo'q.
  // (HTTP holati yetarli emas: sahifa oqim bilan yuboriladi, «topilmadi» ham 200 bilan keladi.)
  for (const [key, source] of allLinks) {
    const [role, href] = key.split(" ") as [keyof typeof roles, string];
    const result = await auditPage(roles[role], href);
    expect(result.notFound, `${key} (${source}): topilmadi`).toBe(false);
    expect(result.errors, `${key} (${source})`).toEqual([]);
  }
});

/** Foydalanuvchi nomidan (aal1) baza funksiyasi; birinchi ustun qiymati qaytadi. */
async function asUserValue<T>(userId: string, sql: string, params: unknown[]): Promise<T> {
  await accounts.query("begin");
  try {
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal1" })]);
    await accounts.query("set local role authenticated");
    const rows = await accounts.query<{ value: T }>(sql, params);
    await accounts.query("commit");
    return rows[0]!.value;
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

test("biriktirilgan Expert baholaydi (D-64): navbatda faqat o'z guruhi; biriktirilmagan Expert ishni ochmaydi va baza rad etadi", async () => {
  // Ikkinchi talaba (o'sha muassasa, guruh nomi boshqa registrda — biriktirish katta-kichik harfga qaramaydi) ishini topshiradi.
  const learner = await accounts.activeUser("po_l2");
  const learnerId = await accounts.userId(learner);
  await accounts.query(
    "update public.profiles set institution_id = (select id from public.institutions where name->>'uz' = 'Namangan davlat universiteti'), group_name = 'BT-21', first_name = 'Dilnoza', last_name = 'Rasulova' where id = $1",
    [learnerId],
  );
  const observation = await asUserValue<string>(learnerId, "select public.po_start_observation($1::uuid)::text as value", [lessonId]);
  await asUserValue(learnerId, "select public.po_add_note($1::uuid, 3, $2, 'goal')::text as value", [observation, "O'qituvchi maqsadni doskaga yozdi."]);
  const answers = {
    goal: { indicators: { goal_i1: "observed", goal_i2: "partial" }, analysis: "Maqsad aytildi, lekin dars oxirida qayta tekshirilmadi (0:03)." },
    summary: { analysis: "Maqsadni yakunda qayta tekshirish tavsiya etiladi." },
  };
  const [{ revision }] = await accounts.query<{ revision: number }>("select answers_revision as revision from public.po_observations where id = $1", [observation]);
  await asUserValue(learnerId, "select public.po_save_observation($1::uuid, $2::jsonb, 0, $3) as value", [observation, answers, revision]);
  const submission = await asUserValue<string>(learnerId, "select public.po_submit_observation($1::uuid)::text as value", [observation]);

  // Biriktirilmagan Expert: navbatda yo'q, sahifasi «topilmadi», baza baholashni rad etadi.
  await otherExpertPage.goto(`/uz/observation/review/${submission}`);
  await expect(otherExpertPage.getByRole("heading", { name: uz.NotFound.title })).toBeVisible();
  const otherId = await accounts.userId(otherExpertUsername);
  await expect(
    asUserValue(otherId, "select public.po_review_submission($1::uuid, '{\"evidence\": 4, \"conclusion\": 4}'::jsonb, 'graded', 'x', null, null)::text as value", [submission]),
  ).rejects.toMatchObject({ code: "PL001" });

  // Biriktirilgan Expert navbatda ko'radi va brauzerda baholaydi.
  const page = expertPage;
  await page.goto("/uz/observation/review");
  await page.getByRole("link", { name: "Rasulova Dilnoza" }).click();
  await expect(page.getByRole("heading", { level: 1, name: names.lesson })).toBeVisible();
  for (const title of criteria) {
    await page.getByRole("group", { name: title }).getByRole("radio", { name: /^3 — / }).check();
  }
  await page.getByLabel(o.review.strengths, { exact: true }).fill("Dalil vaqt belgisi bilan berilgan.");
  await page.getByRole("button", { name: o.review.grade, exact: true }).click();
  await expect(shown(page, o.review.gradedMessage)).toBeVisible();
  await expectNoAxeViolations(page);
  const [saved] = await accounts.query<{ reviewer: string; percent: string; decision: string }>(
    "select reviewer_id::text as reviewer, percent::text, decision from public.po_reviews where submission_id = $1",
    [submission],
  );
  expect(saved).toMatchObject({ reviewer: await accounts.userId(expertUsername), decision: "graded" });
  // 60 × 3/4 + 40 × 3/4 = 75 → "Yaxshi daraja".
  expect(Number(saved!.percent)).toBe(75);
});

test("kirish nazorati: talaba boshqaruvga kira olmaydi; video faqat kirgan foydalanuvchiga Range bilan beriladi", async ({ browser }) => {
  const page = learnerPage;
  // Sahifa oqim bilan yuboriladi: "topilmadi" holati sahifa mazmunida (HTTP holati qobiq yuborilgach o'zgarmaydi).
  for (const path of ["/uz/observation/manage", "/uz/observation/review", "/uz/observation/manage/versions", `/uz/observation/manage/lessons/${lessonId}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: uz.NotFound.title })).toBeVisible();
    // Oqim boshlangach HTTP holati 200 bo'lib qoladi (Next.js 16): sahifa baribir indekslanmasligi kerak. Manba —
    // (app)/layout.tsx dagi `robots: { index: false }` (barcha shaxsiy sahifalar), Next.js ham oqim ichidagi 404 ga qo'shadi.
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
  await expect(page.getByRole("link", { name: o.nav.manage })).toHaveCount(0);
  const partial = await page.request.get(`/api/observation/lessons/${lessonId}/video`, { headers: { Range: "bytes=0-99" } });
  expect(partial.status()).toBe(206);
  expect(partial.headers()["content-range"]).toMatch(/^bytes 0-99\//);
  expect((await partial.body()).byteLength).toBe(100);

  const anonymous = await (await browser.newContext()).request.get(`/api/observation/lessons/${lessonId}/video`);
  expect(anonymous.status()).toBe(404);
  const anonymousPage = await (await browser.newContext()).newPage();
  await anonymousPage.goto("/uz/observation");
  await expect(anonymousPage).toHaveURL(/\/uz\/login$/);
});

/** Seans cookie'si (bitta yoki bo'laklangan `.0`, `.1`, …) → JSON va qaytadan (muddatni o'zgartirish uchun). */
async function sessionCookies(context: BrowserContext) {
  const all = (await context.cookies()).filter((cookie) => cookie.name === "pilla-session" || /^pilla-session\.\d+$/.test(cookie.name));
  all.sort((a, b) => Number(a.name.split(".")[1] ?? 0) - Number(b.name.split(".")[1] ?? 0));
  return all;
}
function sessionOf(cookies: Awaited<ReturnType<typeof sessionCookies>>) {
  const raw = cookies.map((cookie) => cookie.value).join("");
  const json = raw.startsWith("base64-") ? Buffer.from(raw.slice(7), "base64url").toString("utf8") : decodeURIComponent(raw);
  return JSON.parse(json) as { expires_at: number; access_token: string };
}
function withExpiredAccessToken(cookies: Awaited<ReturnType<typeof sessionCookies>>) {
  const session = sessionOf(cookies);
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  const value = `base64-${Buffer.from(JSON.stringify(session), "utf8").toString("base64url")}`;
  const base = cookies[0]!;
  // Bitta cookie sifatida (o'lchami chegaradan oshmaydi); bo'laklar o'rnini bosadi.
  return [{ name: "pilla-session", value, domain: base.domain, path: "/", httpOnly: true, sameSite: base.sameSite, secure: base.secure, expires: base.expires }];
}

test("D-68: video javobi — Range va Content-Range, Content-Type, maxfiy kesh, boshqa saytga joylashga taqiq", async () => {
  const request = learnerPage.request;
  const url = `/api/observation/lessons/${lessonId}/video`;
  const size = statSync(VIDEO).size;
  const first = await request.get(url, { headers: { Range: "bytes=0-99" } });
  expect(first.status()).toBe(206);
  const headers = first.headers();
  expect(headers["content-type"]).toBe("video/mp4");
  expect(headers["content-range"]).toBe(`bytes 0-99/${size}`);
  expect(headers["accept-ranges"]).toBe("bytes");
  expect(headers["cache-control"]).toBe("private, no-store");
  expect(headers["cross-origin-resource-policy"]).toBe("same-origin");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect((await first.body()).byteLength).toBe(100);
  // Oxirgi baytlar (suffix) va o'rtadagi oraliq.
  const tail = await request.get(url, { headers: { Range: "bytes=-100" } });
  expect(tail.status()).toBe(206);
  expect(tail.headers()["content-range"]).toBe(`bytes ${size - 100}-${size - 1}/${size}`);
  const middle = await request.get(url, { headers: { Range: "bytes=1000-1999" } });
  expect(middle.headers()["content-range"]).toBe(`bytes 1000-1999/${size}`);
  expect(Buffer.compare(await middle.body(), readFileSync(VIDEO).subarray(1000, 2000))).toBe(0);
  // Fayldan tashqari oraliq — 416; noto'g'ri sarlavha e'tiborsiz qoldiriladi (to'liq fayl).
  const outside = await request.get(url, { headers: { Range: `bytes=${size + 10}-` } });
  expect(outside.status()).toBe(416);
  // 416 tanasi bo'sh va video deb belgilanmagan (Storage'ning JSON xatosi uzatilmaydi).
  expect(outside.headers()["content-type"] ?? "").not.toContain("video/");
  expect((await outside.body()).byteLength).toBe(0);
  expect(outside.headers()["cache-control"]).toBe("private, no-store");
  // Bo'sh oraliq (`bytes=-`) e'tiborsiz qoldiriladi — to'liq fayl.
  expect((await request.get(url, { headers: { Range: "bytes=-" } })).status()).toBe(200);
  const full = await request.get(url, { headers: { Range: "bytes=0-1,5-9" } });
  expect(full.status()).toBe(200);
  expect((await full.body()).byteLength).toBe(size);
  const poster = await request.get(`/api/observation/lessons/${lessonId}/poster`);
  expect(poster.headers()["content-type"]).toBe("image/png");
  expect(poster.headers()["cache-control"]).toBe("private, no-store");

  // Talaba o'z tokeni bilan Storage'ga to'g'ridan-to'g'ri murojaat qilsa: faylni yuklab oladi (server yo'li ham shunday
  // ishlaydi), lekin imzolangan havola ololmaydi — u muddatsiz bo'lishi va rozilik bekor qilingandan keyin ham ishlashi
  // mumkin edi (Storage imzolangan havolada ruxsatni qayta tekshirmaydi).
  const token = sessionOf(await sessionCookies(learnerPage.context())).access_token;
  const [row] = await accounts.query<{ video_path: string }>("select video_path from public.po_lessons where id = $1", [lessonId]);
  const storage = `${process.env.SUPABASE_API_URL}/storage/v1/object`;
  const auth = { apikey: process.env.SUPABASE_PUBLISHABLE_KEY!, Authorization: `Bearer ${token}` };
  const direct = await fetch(`${storage}/authenticated/observation-media/${row!.video_path}`, { headers: { ...auth, Range: "bytes=0-9" } });
  expect(direct.status).toBe(206);
  await direct.body?.cancel();
  for (const [url, body] of [
    [`${storage}/sign/observation-media/${row!.video_path}`, { expiresIn: 315_360_000 }],
    [`${storage}/sign/observation-media`, { expiresIn: 60, paths: [row!.video_path] }],
  ] as const) {
    const sign = await fetch(url, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    expect(await sign.text(), url).not.toMatch(/signedURL"\s*:\s*"\//);
  }
});

test("D-68: seans — yaroqsiz cookie, muddati o'tgan (yangilanadi), bekor qilingan va bloklangan hisob", async ({ browser }) => {
  const url = `/api/observation/lessons/${lessonId}/video`;
  const viewer = await accounts.activeUser("po_viewer");
  const range = { headers: { Range: "bytes=0-9" } };

  const garbage = await browser.newContext();
  await garbage.addCookies([{ name: "pilla-session", value: "base64-eyJub3QiOiJhIHNlc3Npb24ifQ", url: test.info().project.use.baseURL! }]);
  expect((await garbage.request.get(url, range)).status()).toBe(404);

  // Muddati o'tgan access token: server refresh token bilan yangilaydi va yangi cookie qaytaradi.
  const a = (await signedIn(browser, viewer)).context();
  const expired = await browser.newContext();
  await expired.addCookies(withExpiredAccessToken(await sessionCookies(a)));
  const refreshed = await expired.request.get(url, range);
  expect(refreshed.status()).toBe(206);
  expect(refreshed.headersArray().some((header) => header.name.toLowerCase() === "set-cookie" && header.value.startsWith("pilla-session"))).toBe(true);

  // Chiqilgan (bekor qilingan) seansning muddati o'tgan nusxasi yangilanmaydi — 404.
  const bPage = await signedIn(browser, viewer);
  const revokedCopy = await browser.newContext();
  await revokedCopy.addCookies(withExpiredAccessToken(await sessionCookies(bPage.context())));
  const logout = await bPage.request.post("/api/auth/logout", { headers: { Origin: new URL(bPage.url()).origin }, maxRedirects: 0 });
  expect(logout.status()).toBeLessThan(400);
  expect((await revokedCopy.request.get(url, range)).status()).toBe(404);

  // Hisob bloklansa (faol emas), amaldagi seans bilan ham video berilmaydi.
  const viewerId = await accounts.userId(viewer);
  await accounts.query("update public.profiles set status = 'blocked' where id = $1", [viewerId]);
  expect((await a.request.get(url, range)).status()).toBe(404);
});

test("telefon (360 px): bosh sahifa, dars va natijalar; Admin boshqaruvi va dars sahifasi — gorizontal aylanmaydi (4 tilda)", async () => {
  const page = learnerPage;
  await page.setViewportSize({ width: 360, height: 780 });
  try {
    // Natijalar jadvalida daraja nomlari ru/en da uzunroq — har bir tilda tekshiriladi.
    const results = ["uz", "uz-Cyrl", "ru", "en"].map((locale) => `/${locale}/observation/results/${observationId}`);
    for (const path of ["/uz/observation", `/uz/observation/lessons/${lessonId}`, ...results]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true }).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
  } finally {
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  // Admin boshqaruvi (yangi maydon va bloklar: dars davomiyligi, ogohlantirish, bog'lanmagan fayllar) — 4 tilda.
  await adminPage.setViewportSize({ width: 360, height: 780 });
  try {
    for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
      for (const path of [`/${locale}/observation/manage`, `/${locale}/observation/manage/lessons/${lessonId}`]) {
        await adminPage.goto(path);
        await expect(adminPage.getByRole("heading", { level: 1 }).filter({ visible: true }).first()).toBeVisible();
        await expectNoHorizontalScroll(adminPage);
      }
    }
  } finally {
    await adminPage.setViewportSize({ width: 1280, height: 720 });
  }
});

test("modul 4 tilda ochiladi", async () => {
  const page = learnerPage;
  for (const [locale, messages] of [["ru", ru], ["en", en], ["uz-Cyrl", uzCyrl]] as const) {
    await page.goto(`/${locale}/observation`);
    await expect(page.getByRole("heading", { level: 1, name: messages.Observation.home.title })).toBeVisible();
    await expect(page.getByRole("heading", { name: messages.Observation.library.title })).toBeVisible();
  }
});

test("D-68 va B-05: «voyaga yetmaganlar ko'rinadi» deb belgilansa dars yopiladi — talabaga video yo'q, fayl va ish saqlanadi", async () => {
  await adminPage.goto(`/uz/observation/manage/lessons/${lessonId}`);
  await adminPage.getByRole("button", { name: o.manage.markMinors }).click();
  await expect(shown(adminPage, o.manage.minorsYes)).toBeVisible();
  await expect(shown(adminPage, o.lessonStatus.archived, true)).toBeVisible();
  const url = `/api/observation/lessons/${lessonId}/video`;
  expect((await learnerPage.request.get(url, { headers: { Range: "bytes=0-9" } })).status()).toBe(404);
  // Kontent tayyorlovchi faylni ko'ra oladi (o'chirilmagan).
  expect((await adminPage.request.get(url, { headers: { Range: "bytes=0-9" } })).status()).toBe(206);
  // Talabaning natijasi saqlangan.
  await learnerPage.goto(`/uz/observation/results/${observationId}`);
  await expect(shown(learnerPage, "90%")).toBeVisible();
});

test("TD-9: so'rovlar chegarasi — tsiklda yuborilgan saqlashlar 429 oladi, boshqa foydalanuvchiga ta'sir qilmaydi", async ({ browser }) => {
  const flooder = await signedIn(browser, await accounts.activeUser("po_rate"));
  const results = await flooder.evaluate(async () => {
    const body = JSON.stringify({ answers: {}, at: null, revision: 0, unacknowledged: [] });
    const statuses: { status: number; error?: string; retryAfter: string | null }[] = [];
    for (let index = 0; index < 125; index += 1) {
      const response = await fetch(`/api/observation/answers/${crypto.randomUUID()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
      const json = (await response.json()) as { error?: string };
      statuses.push({ status: response.status, error: json.error, retryAfter: response.headers.get("retry-after") });
    }
    return statuses;
  });
  // Chegara — daqiqasiga 120: birinchi 120 tasi bazagacha boradi (kuzatuv yo'q — «topilmadi»), qolganlari rad etiladi.
  expect(results.slice(0, 120).every((item) => item.status === 200 && item.error === "notFound")).toBe(true);
  expect(results.slice(120).every((item) => item.status === 429 && item.error === "rateLimited" && item.retryAfter === "60")).toBe(true);
  await flooder.context().close();
  // Boshqa foydalanuvchi (Admin) cheklanmagan.
  const other = await adminPage.evaluate(async () => (await fetch(`/api/observation/answers/${crypto.randomUUID()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: {}, revision: 0 }) })).status);
  expect(other).toBe(200);
});

test("TD-7: bog'lanmagan fayl — Admin ko'radi va tugma bilan o'chiradi; darsning joriy fayllari qoladi", async () => {
  const storage = createClient(process.env.SUPABASE_API_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } }).storage.from("observation-media");
  const orphan = `lessons/${lessonId}/video-${crypto.randomUUID()}.mp4`;
  const uploaded = await storage.upload(orphan, readFileSync(VIDEO), { contentType: "video/mp4" });
  expect(uploaded.error).toBeNull();
  // Yuklash va biriktirish orasidagi oraliq (24 soat) o'tgandek.
  await accounts.query("update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'observation-media' and name = $1", [orphan]);
  const [lesson] = await accounts.query<{ video_path: string; poster_path: string }>("select video_path, poster_path from public.po_lessons where id = $1", [lessonId]);
  const names = async () => ((await storage.list(`lessons/${lessonId}`)).data ?? []).map((entry) => `lessons/${lessonId}/${entry.name}`);
  expect(await names()).toEqual(expect.arrayContaining([orphan, lesson!.video_path, lesson!.poster_path]));

  const page = adminPage;
  const t = o.manage.orphans;
  await page.goto("/uz/observation/manage");
  await expect(page.getByRole("heading", { level: 2, name: t.title })).toBeVisible();
  await expect(page.getByRole("button", { name: t.clean })).toBeVisible();
  await page.getByRole("button", { name: t.clean }).click();
  await expect(shown(page, /fayl oʻchirildi\.$/)).toBeVisible({ timeout: 15_000 });
  await expect(shown(page, t.none)).toBeVisible();

  const after = await names();
  expect(after).not.toContain(orphan);
  expect(after).toEqual(expect.arrayContaining([lesson!.video_path, lesson!.poster_path]));
  const [audit] = await accounts.query<{ metadata: { requested: number; verified: number } }>("select metadata from public.audit_logs where action = 'po.media_cleanup' order by seq desc limit 1");
  expect(audit!.metadata.verified).toBeGreaterThanOrEqual(1);
  await expectNoAxeViolations(page);
});

test("Admin boshqaruvi: dars ma'lumotini tahrirlash, rozilikni bekor qilish va qayta tasdiqlash, arxivlash (ishlar saqlanadi); versiya nusxasi, JSON tahriri va tekshiruvi, foydalanishdan chiqarish", async () => {
  test.setTimeout(120_000);
  const m = o.manage;
  const page = adminPage;
  const [lessonRow] = await accounts.query<{ map_id: string }>("select map_id::text from public.po_lessons where id = $1", [lessonId]);

  // Dars ma'lumotini tahrirlash: saqlanadi va qayta ochilganda o'zgarish joyida.
  await page.goto(`/uz/observation/manage/lessons/${lessonId}`);
  const instructions = "Savoldan keyingi kutish vaqtini va o'quvchilar javobini qayd eting.";
  const instructionsField = page.getByRole("textbox", { name: new RegExp(`^${m.form.instructions}`) });
  await instructionsField.fill(instructions);
  await page.getByRole("button", { name: m.form.save, exact: true }).click();
  await expect(shown(page, m.form.saved)).toBeVisible();
  await page.reload();
  await expect(instructionsField).toHaveValue(instructions);
  const [saved] = await accounts.query<{ instructions: unknown }>("select instructions from public.po_lessons where id = $1", [lessonId]);
  expect(JSON.stringify(saved!.instructions)).toContain("kutish vaqtini");

  // Rozilik: bekor qilinadi (dars e'londan yopiladi) va qayta tasdiqlanadi.
  await page.getByRole("button", { name: m.revokeConsent, exact: true }).click();
  await expect(shown(page, m.consentMissing)).toBeVisible();
  await page.getByRole("button", { name: m.confirmConsent, exact: true }).click();
  await expect(shown(page, /^Rozilik tasdiqlangan:/)).toBeVisible();

  // B-05 testidan keyin dars yopiq: «voyaga yetmaganlar ko'rinmaydi» belgilanib, qayta e'lon qilinadi.
  const status = async () => (await accounts.query<{ status: string }>("select status from public.po_lessons where id = $1", [lessonId]))[0]!.status;
  if ((await status()) !== "published") {
    await page.getByRole("button", { name: m.markNoMinors, exact: true }).click();
    await expect(shown(page, m.minorsNo)).toBeVisible();
    await page.getByRole("button", { name: m.publish, exact: true }).click();
    await expect.poll(status).toBe("published");
  }
  // Arxivlash: kutubxonadan olinadi, talabaning natijasi saqlanadi; e'lon qilingan dars qoralamaga qaytmaydi.
  await page.reload();
  await page.getByRole("button", { name: m.archive, exact: true }).click();
  await expect.poll(status).toBe("archived");
  await page.reload();
  await expect(shown(page, o.lessonStatus.archived, true)).toBeVisible();
  await expect(page.getByRole("button", { name: m.toDraft })).toHaveCount(0);
  await learnerPage.goto(`/uz/observation/results/${observationId}`);
  await expect(shown(learnerPage, "90%")).toBeVisible();
  await expectNoAxeViolations(page);

  // Versiya: nusxadan yangi qoralama → JSON tahriri (tekshiruv xatoni ko'rsatadi) → saqlash.
  const v = m.versions;
  await page.goto(`/uz/observation/manage/versions/map/${lessonRow!.map_id}`);
  await page.getByRole("button", { name: v.clone, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/observation\/manage\/versions\/map\/[0-9a-f-]{36}\?created=1$/);
  await expect(shown(page, v.created)).toBeVisible();
  const draftId = new URL(page.url()).pathname.split("/").at(-1)!;
  expect(draftId).not.toBe(lessonRow!.map_id);
  const title = page.getByLabel(v.titleLabel, { exact: true });
  const structure = page.getByLabel(v.structureLabel, { exact: true });
  const original = await structure.inputValue();
  await structure.fill("{ buzilgan");
  await page.getByRole("button", { name: v.validate, exact: true }).click();
  await expect(page.locator("form [role=alert]")).toContainText(v.structureJson);
  await structure.fill(original);
  const newTitle = `${names.map} — v2`;
  await title.fill(JSON.stringify({ uz: newTitle }));
  await page.getByRole("button", { name: v.validate, exact: true }).click();
  await expect(page.locator("form [role=status]")).toHaveText(v.valid);
  await page.getByRole("button", { name: v.saveDraft, exact: true }).click();
  await expect(shown(page, v.saved)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: newTitle })).toBeVisible();
  await expectNoAxeViolations(page);

  // Eski tasdiqlangan versiya foydalanishdan chiqariladi.
  await page.goto(`/uz/observation/manage/versions/map/${lessonRow!.map_id}`);
  await page.getByRole("button", { name: v.retire, exact: true }).click();
  await expect(shown(page, o.versionStatus.retired, true)).toBeVisible();
  const [map] = await accounts.query<{ status: string }>("select status from public.po_maps where id = $1", [lessonRow!.map_id]);
  expect(map!.status).toBe("retired");
  await page.goto("/uz/observation/manage/versions");
  await expect(page.getByRole("link", { name: newTitle })).toBeVisible();
});
