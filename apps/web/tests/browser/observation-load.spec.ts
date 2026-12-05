import { execSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { TestAccounts } from "./support/accounts";

/**
 * P moduli, D-68 resurs o'lchovi (faqat lokal, qo'lda): katta videoni server orqali yuklash va bir vaqtda bir necha
 * marta to'liq yuklab olish paytida server xotirasi (RSS) fayl hajmiga qarab o'smasligini tekshiradi — oqim
 * xotiraga yig'ilmaydi. CI'da o'tkazib yuboriladi (katta fayl va vaqt talab qiladi).
 *
 *   OBSERVATION_LOAD_FILE=/yo'l/katta.mp4 pnpm test:browser tests/browser/observation-load.spec.ts
 *
 * Fayl — sintetik sinov tasviri (masalan, ffmpeg testsrc2); haqiqiy odam tasviri ishlatilmaydi.
 */
const FILE = process.env.OBSERVATION_LOAD_FILE ?? "";
test.skip(!FILE, "OBSERVATION_LOAD_FILE berilmagan (faqat lokal resurs o'lchovi)");
test.describe.configure({ mode: "serial" });

const PORT = Number(process.env.PILLA_BROWSER_PORT ?? 3210);
const rssMb = () => {
  const pid = execSync(`lsof -ti tcp:${PORT} -sTCP:LISTEN`).toString().trim().split("\n")[0];
  return Number(execSync(`ps -o rss= -p ${pid}`).toString().trim()) / 1024;
};

let accounts: TestAccounts;
let lessonId = "";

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

async function asUser(userId: string, sql: string, params: unknown[]) {
  await accounts.query("begin");
  try {
    await accounts.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal2" })]);
    await accounts.query("set local role authenticated");
    const rows = await accounts.query<{ v: string }>(sql, params);
    await accounts.query("commit");
    return rows[0]?.v;
  } catch (error) {
    await accounts.query("rollback");
    throw error;
  }
}

test("katta video: yuklash va 4 ta parallel to'liq yuklab olishda server xotirasi fayl hajmiga bog'liq emas", async ({ browser }) => {
  test.setTimeout(240_000);
  accounts = await TestAccounts.connect();
  const adminName = await accounts.admin();
  const learnerName = await accounts.activeUser("po_load");
  const adminId = await accounts.userId(adminName);
  const s = accounts.suffix;
  const map = { sections: [{ code: "goal", group: "observation", title: { uz: "M" }, indicators: [], analysis: { prompt: { uz: "T" }, required: false, minChars: 0 }, evidence: { required: false, min: 0 } }] };
  const rubric = {
    levels: [1, 2, 3, 4].map((value) => ({ value, label: { uz: String(value) } })),
    criteria: [{ code: "only", title: { uz: "M" }, weight: 100 }],
    bands: [{ min: 0, label: { uz: "B" } }],
  };
  const review = "Yuklama sinovi: ekspert koʻrigi oʻrniga sinov yozuvi.";
  const mapId = await asUser(adminId, "select public.po_create_map_version($1, $2, $3) as v", [`load_map_${s}`, { uz: "Yuklama" }, map]);
  const rubricId = await asUser(adminId, "select public.po_create_rubric_version($1, $2, $3) as v", [`load_rubric_${s}`, { uz: "Yuklama" }, rubric]);
  await asUser(adminId, "select public.po_set_map_status($1, 'approved', $2)", [mapId, review]);
  await asUser(adminId, "select public.po_set_rubric_status($1, 'approved', $2)", [rubricId, review]);
  lessonId = (await asUser(adminId, "select public.po_save_lesson(null, 'Yuklama sinovi', 'Ona tili', 1, 'Mavzu', 'combined', 'Yuklama sinovi maqsadi', null, null, $1, $2) as v", [mapId, rubricId]))!;

  const login = async (username: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.goto("/uz/login");
    await page.getByLabel(uz.Auth.fields.username.label, { exact: true }).fill(username);
    await page.getByLabel(uz.Auth.fields.password.label, { exact: true }).fill(accounts.password);
    await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
    await expect(page).toHaveURL(/\/uz\/app$/);
    return page;
  };
  const admin = await login(adminName);
  const size = statSync(FILE).size;
  const before = rssMb();
  const started = Date.now();
  const upload = await admin.request.post(`/api/observation/manage/lessons/${lessonId}/media?kind=video`, {
    headers: { "Content-Type": "video/mp4", Origin: new URL(admin.url()).origin },
    data: readFileSync(FILE),
    timeout: 120_000,
  });
  expect(upload.status()).toBe(200);
  const uploadSeconds = (Date.now() - started) / 1000;
  const afterUpload = rssMb();
  // Ikkinchi yuklash (isinishdan keyin; qoralama videosi almashtiriladi): xotira fayl hajmicha o'smasligi kerak.
  let uploadPeak = afterUpload;
  const uploadSampler = setInterval(() => (uploadPeak = Math.max(uploadPeak, rssMb())), 50);
  const second = await admin.request.post(`/api/observation/manage/lessons/${lessonId}/media?kind=video`, {
    headers: { "Content-Type": "video/mp4", Origin: new URL(admin.url()).origin },
    data: readFileSync(FILE),
    timeout: 120_000,
  });
  clearInterval(uploadSampler);
  expect(second.status()).toBe(200);
  await asUser(adminId, "select public.po_set_lesson_consent($1, true)", [lessonId]);
  await asUser(adminId, "select public.po_set_lesson_minors($1, false)", [lessonId]);
  await asUser(adminId, "select public.po_set_lesson_status($1, 'published')", [lessonId]);

  const learner = await login(learnerName);
  const url = `/api/observation/lessons/${lessonId}/video`;
  const cookie = (await learner.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  const base = new URL(learner.url()).origin;
  const download = async () => {
    const response = await learner.request.get(url, { timeout: 120_000 });
    expect(response.status()).toBe(200);
    expect((await response.body()).byteLength).toBe(size);
  };
  const measure = async (work: () => Promise<unknown>) => {
    const start = rssMb();
    let peak = start;
    const sampler = setInterval(() => (peak = Math.max(peak, rssMb())), 50);
    const t0 = Date.now();
    await work();
    clearInterval(sampler);
    return { startMb: Math.round(start), peak: Math.round(peak), growthMb: Math.round(peak - start), seconds: (Date.now() - t0) / 1000 };
  };
  // Isinish: birinchi yuklab olish (kod yuklanadi, buferlar ajratiladi).
  await download();
  const warm = rssMb();
  const one = await measure(download);
  const four = await measure(() => Promise.all(Array.from({ length: 4 }, download)));
  // Sekin mijoz: 1 MB o'qib, 4 soniya to'xtaydi. Server faylni xotiraga yig'sa, RSS shu vaqtda fayl hajmicha o'sadi.
  const slow = await measure(async () => {
    const response = await fetch(`${base}${url}`, { headers: { cookie } });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    let read = 0;
    while (read < 1024 * 1024) read += (await reader.read()).value?.byteLength ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await reader.cancel();
  });
  const after = rssMb();
  const report = {
    fileMb: Math.round(size / 1024 / 1024),
    rssBeforeMb: Math.round(before),
    rssAfterUploadMb: Math.round(afterUpload),
    rssPeakSecondUploadMb: Math.round(uploadPeak),
    uploadSeconds,
    rssWarmMb: Math.round(warm),
    oneDownload: one,
    fourParallelDownloads: four,
    slowClientPaused4s: slow,
    rssAfterMb: Math.round(after),
  };
  console.log(`[observation-load] ${JSON.stringify(report)}`);
  test.info().annotations.push({ type: "load", description: JSON.stringify(report) });
  // Sekin mijoz to'xtab turganda server faylni yig'masligi kerak (orqa bosim); 4 ta parallel yuklab olishda o'sish
  // 4 × fayl hajmidan ancha kichik (to'liq nusxalar xotiraga yig'ilmaydi).
  const mb = size / 1024 / 1024;
  expect(slow.growthMb).toBeLessThan(mb / 2);
  expect(four.growthMb).toBeLessThan(2 * mb);
});
