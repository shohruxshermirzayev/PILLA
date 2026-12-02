// Portfolio hujjatlarini Admin sahifasi orqali joylash (Playwright, ochiq brauzer oynasi).
//
//   node scripts/portfolio-upload.mts --manifest "<papka>/portfolio-manifest.json" [--base http://localhost:3000] [--dry-run]
//
// Qanday ishlaydi:
//   1. Manifest tekshiriladi (scripts/portfolio-plan.mts). Har bir PDF ning SHA-256 xeshi `forbidden` ro'yxatidagi
//      fayllar (asl, shaxsiy ma'lumotli nusxalar) bilan solishtiriladi: mos kelsa — hech narsa yuklanmaydi.
//   2. Chrome ochiladi. Admin o'zi kiradi va ikki bosqichli kirishni (TOTP) tasdiqlaydi: skript parol, kod yoki
//      kalitni ko'rmaydi va so'ramaydi. Brauzer profili manifest yonidagi `.browser-profile` papkasida qoladi.
//   3. Har bir hujjat uchun Admin sahifasidagi oddiy oqim: yuklash formasi → sahifa rasmlari brauzerda (pdf.js)
//      chiziladi → kerak bo'lsa burish va qayta chizish → e'lon qilish. Rasmga aylantirish chetlab o'tilmaydi.
//   4. Qayta ishga tushirish xavfsiz: hujjat nomi bo'yicha topiladi, faqat yetishmagan qadam bajariladi.
//   5. Har bir hujjatning birinchi sahifa rasmi tekshirish uchun manifest yonidagi `_tekshiruv/` ga saqlanadi.
//
// `--dry-run`: hech narsa o'zgartirmaydi, brauzer ishga tushmaydi va server kerak emas. Manifest, fayllar,
// taqiqlangan va chiqarib tashlangan nusxalar (SHA-256) hamda surat tekshiriladi; to'liq reja bo'sh portfolio uchun
// chiqariladi (mavjud holat haqiqiy yuklashda, Admin seansi bilan o'qiladi).

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { parseManifest, planDocument, type ExistingDocument, type ManifestDocument, type Rotation, type Step } from "./portfolio-plan.mts";

const { values: args } = parseArgs({
  options: {
    manifest: { type: "string" },
    base: { type: "string", default: "http://localhost:3000" },
    locale: { type: "string", default: "uz" },
    "dry-run": { type: "boolean", default: false },
  },
});
if (!args.manifest) {
  console.error('Foydalanish: node scripts/portfolio-upload.mts --manifest "<papka>/portfolio-manifest.json" [--dry-run]');
  process.exit(2);
}

const base = new URL(args.base!).origin;
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) {
  console.error(`To'xtatildi: faqat lokal server (${base} emas). Boshqa muhitga joylash egasining alohida ruxsati bilan.`);
  process.exit(2);
}
const locale = args.locale!;
const dryRun = args["dry-run"]!;
const manifestPath = path.resolve(args.manifest);
const manifestDir = path.dirname(manifestPath);

const parsed = parseManifest(JSON.parse(await readFile(manifestPath, "utf8")));
if (!parsed.ok) {
  console.error("Manifestda xato:\n  " + parsed.errors.join("\n  "));
  process.exit(1);
}
const manifest = parsed.manifest;
const docsDir = path.resolve(manifestDir, manifest.baseDir);

const sha256 = async (file: string) => createHash("sha256").update(await readFile(file)).digest("hex");
const resolveDoc = (file: string) => {
  const full = path.resolve(docsDir, file);
  if (!full.startsWith(docsDir + path.sep)) throw new Error(`Fayl hujjatlar papkasidan tashqarida: ${file}`);
  return full;
};

// 1. Fayllar bor va hech biri taqiqlangan yoki chiqarib tashlangan nusxa emas.
const forbiddenHashes = new Map<string, string>();
for (const file of [...manifest.forbidden, ...manifest.excluded.map((item) => item.file)]) {
  const full = resolveDoc(file);
  if (existsSync(full)) forbiddenHashes.set(await sha256(full), file);
}
for (const doc of manifest.documents) {
  const full = resolveDoc(doc.file);
  if (!existsSync(full)) throw new Error(`Fayl topilmadi: ${doc.file}`);
  const blocked = forbiddenHashes.get(await sha256(full));
  if (blocked) {
    console.error(`To'xtatildi: "${doc.file}" taqiqlangan fayl bilan bir xil (${blocked}). Hech narsa yuklanmadi.`);
    process.exit(1);
  }
}
const photoPath = manifest.photo ? path.resolve(manifestDir, manifest.photo) : null;
if (photoPath && !existsSync(photoPath)) throw new Error(`Surat topilmadi: ${manifest.photo}`);

const describe = (steps: Step[]) => (steps.length === 0 ? "o'zgarishsiz" : steps.map((step) => (step.kind === "rotate" ? `rotate(${step.rotation})` : step.kind)).join(" → "));
const toPublish = manifest.documents.filter((doc) => doc.publish);
const toDraft = manifest.documents.filter((doc) => !doc.publish);
console.log("=== Oldindan tekshiruv (brauzersiz) ===");
console.log(`Yuklanadi: ${manifest.documents.length} ta — e'lon qilinadi: ${toPublish.length}, qoralamada qoladi: ${toDraft.length}`);
console.log(`Chiqarib tashlangan (egasining qarori): ${manifest.excluded.length} ta`);
for (const item of manifest.excluded) console.log(`  - ${item.file} — ${item.reason}${existsSync(resolveDoc(item.file)) ? "" : " (diskda yo'q)"}`);
console.log(`Taqiqlangan (asl/shaxsiy nusxalar): ${manifest.forbidden.length} ta`);
for (const file of manifest.forbidden) console.log(`  - ${file}${existsSync(resolveDoc(file)) ? "" : " (diskda yo'q)"}`);
console.log(`Xesh tekshiruvi: manifestdagi ${manifest.documents.length} ta hujjatdan hech biri chiqarib tashlangan yoki taqiqlangan ${forbiddenHashes.size} ta fayl bilan bir xil emas (SHA-256).`);
console.log(`Surat: ${manifest.photo ?? "yo'q"}${photoPath ? " — fayl bor" : ""}`);

if (dryRun) {
  const rotationName: Record<number, string> = { 0: "—", 90: "90° soat mili bo'yicha", 180: "180°", 270: "90° soat miliga teskari" };
  console.log("\nTartib | Holat | Guruh | Turi | Sana | Burish | Fayl | Nomi");
  for (const doc of manifest.documents) {
    console.log(
      [doc.sortOrder, doc.publish ? "E'LON" : "QORALAMA", doc.section, doc.category, doc.issuedOn ?? "—", rotationName[doc.rotation], doc.file, doc.title].join(" | "),
    );
  }
  console.log("\nReja (bo'sh portfolio uchun; haqiqiy yuklashda mavjud holat Admin seansi bilan o'qiladi):");
  for (const doc of manifest.documents) console.log(`[${doc.sortOrder}] ${describe(planDocument(doc, null))}`);
  console.log("\nTekshiruv rejimi: brauzer ishga tushmadi, hech narsa o'zgarmadi.");
  process.exit(0);
}

// Tugma matnlari tarjima faylidan (interfeys bilan bir xil manba).
const messages = JSON.parse(await readFile(new URL(`../messages/${locale}.json`, import.meta.url), "utf8")) as {
  Portfolio: { admin: Record<string, string> };
};
const label = messages.Portfolio.admin;

const shotsDir = path.join(manifestDir, "_tekshiruv");
const profileDir = path.join(manifestDir, ".browser-profile");
await mkdir(shotsDir, { recursive: true, mode: 0o700 });

const context = await chromium.launchPersistentContext(profileDir, {
  channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
  headless: false,
  viewport: { width: 1280, height: 900 },
});
const page = context.pages()[0] ?? (await context.newPage());
page.setDefaultTimeout(30_000);

const listUrl = `${base}/${locale}/admin/portfolio`;
const itemUrl = (id: string) => `${listUrl}/${id}`;

/** Admin kirib, portfolio sahifasi ochilguncha kutish (20 daqiqagacha). */
async function waitForAdmin(): Promise<void> {
  await page.goto(listUrl);
  if (await page.locator("#portfolio-title").isVisible()) return;
  console.log("\n>>> Ochilgan brauzer oynasida Admin sifatida kiring va TOTP kodini tasdiqlang.");
  console.log(`>>> Kirgandan keyin ${listUrl} sahifasi ochilishini kuting (20 daqiqagacha kutiladi).\n`);
  const deadline = Date.now() + 20 * 60_000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(3000);
    const path = new URL(page.url()).pathname;
    // Kirish va TOTP tugagach hisob sahifasida Admin havolasi chiqadi — shunda portfolio bo'limiga o'zimiz o'tamiz.
    // Kirish yoki kod sahifasida hech narsa qilinmaydi (Admin yozayotgan bo'lishi mumkin).
    if (path === `/${locale}/app` && (await page.locator(`a[href="/${locale}/admin"]`).first().isVisible().catch(() => false))) {
      await page.goto(listUrl);
    }
    if (!page.url().startsWith(listUrl)) continue;
    if (await page.locator("#portfolio-title").isVisible().catch(() => false)) return;
  }
  throw new Error("Admin sahifasi ochilmadi (kirish yoki TOTP tasdiqlanmadi)");
}

/** Admin ro'yxatidagi hujjatlar: nom → id. */
async function listExisting(): Promise<Map<string, string>> {
  await page.goto(listUrl);
  const links = await page
    .locator('section[aria-labelledby="portfolio-title"] a[href*="/admin/portfolio/"]')
    .evaluateAll((nodes) => nodes.map((node) => ({ href: node.getAttribute("href") ?? "", title: (node.textContent ?? "").trim() })));
  const map = new Map<string, string>();
  for (const link of links) {
    const id = /\/admin\/portfolio\/([0-9a-f-]{36})$/.exec(link.href)?.[1];
    if (id) map.set(link.title.normalize("NFC"), id);
  }
  return map;
}

const statusBox = (target: Page) => target.locator("[data-preview-status]");

async function readExisting(id: string): Promise<ExistingDocument> {
  await page.goto(itemUrl(id));
  const box = statusBox(page);
  const form = page.locator("form").filter({ has: page.locator('input[name="title"]') });
  const value = (selector: string) => form.locator(selector).inputValue();
  const issuer = await value('input[name="issuer"]');
  const description = (await value('textarea[name="description"]')).normalize("NFC").trim();
  const issuedOn = await value('input[name="issuedOn"]');
  return {
    id,
    title: (await value('input[name="title"]')).normalize("NFC"),
    category: await value('select[name="category"]'),
    section: await value('select[name="section"]'),
    issuer: issuer === "" ? null : issuer,
    issuedOn: issuedOn === "" ? null : issuedOn,
    description: description === "" ? null : description,
    sortOrder: Number(await value('input[name="sortOrder"]')),
    rotation: Number(await box.getAttribute("data-rotation")) as Rotation,
    status: (await box.getAttribute("data-portfolio-status")) === "published" ? "published" : "draft",
    previewStatus: ((await box.getAttribute("data-preview-status")) ?? "pending") as ExistingDocument["previewStatus"],
  };
}

async function fillDetails(scope: ReturnType<Page["locator"]>, doc: ManifestDocument): Promise<void> {
  await scope.locator('input[name="title"]').fill(doc.title);
  await scope.locator('select[name="category"]').selectOption(doc.category);
  await scope.locator('select[name="section"]').selectOption(doc.section);
  await scope.locator('input[name="issuedOn"]').fill(doc.issuedOn ?? "");
  await scope.locator('input[name="issuer"]').fill(doc.issuer ?? "");
  await scope.locator('textarea[name="description"]').fill(doc.description ?? "");
  await scope.locator('input[name="sortOrder"]').fill(String(doc.sortOrder));
}

async function create(doc: ManifestDocument): Promise<string> {
  await page.goto(listUrl);
  const form = page.locator('form[action="/api/admin/portfolio"]');
  await fillDetails(form, doc);
  await form.locator('input[name="file"]').setInputFiles(resolveDoc(doc.file));
  await form.getByRole("button", { name: label.upload, exact: true }).click();
  await page.waitForURL((url) => /\/admin\/portfolio\/[0-9a-f-]{36}$/.test(url.pathname) || url.searchParams.has("error"), { timeout: 120_000 });
  const url = new URL(page.url());
  if (url.searchParams.has("error")) throw new Error(`Yuklash rad etildi: ${url.searchParams.get("error")}`);
  return url.pathname.split("/").pop()!;
}

/** Sahifa rasmlari tayyor bo'lishini kutish (chizish shu sahifada brauzerda boradi — sahifa qayta yuklanmaydi). */
async function renderPreviews(id: string): Promise<void> {
  if (!page.url().endsWith(id)) await page.goto(itemUrl(id));
  const box = statusBox(page);
  const rotation = Number(await box.getAttribute("data-rotation"));
  if ((await box.getAttribute("data-preview-status")) === "failed") {
    await page.getByRole("button", { name: label.regenerate, exact: true }).click();
    await page.waitForFunction(() => document.querySelector("[data-preview-status]")?.getAttribute("data-preview-status") === "pending");
  }
  await page.waitForFunction(
    (wanted) => {
      const node = document.querySelector("[data-preview-status]");
      const status = node?.getAttribute("data-preview-status");
      return node?.getAttribute("data-rotation") === wanted && (status === "ready" || status === "failed");
    },
    String(rotation),
    { timeout: 300_000, polling: 1000 },
  );
  if ((await box.getAttribute("data-preview-status")) === "failed") throw new Error("Sahifa rasmlarini yaratib bo'lmadi (Admin sahifasidagi xato matniga qarang)");
}

async function rotate(id: string, rotation: Rotation): Promise<void> {
  if (!page.url().endsWith(id)) await page.goto(itemUrl(id));
  const form = page.locator("form").filter({ has: page.locator('select[name="rotation"]') });
  await form.locator('select[name="rotation"]').selectOption(String(rotation));
  await form.getByRole("button", { name: label.rotate, exact: true }).click();
  await page.waitForFunction((wanted) => document.querySelector("[data-preview-status]")?.getAttribute("data-rotation") === wanted, String(rotation));
}

async function setStatus(id: string, publish: boolean): Promise<void> {
  if (!page.url().endsWith(id)) await page.goto(itemUrl(id));
  await page.getByRole("button", { name: publish ? label.publish : label.unpublish, exact: true }).click();
  await page.waitForFunction(
    (wanted) => document.querySelector("[data-portfolio-status]")?.getAttribute("data-portfolio-status") === wanted,
    publish ? "published" : "draft",
  );
}

async function updateDetails(id: string, doc: ManifestDocument): Promise<void> {
  await page.goto(itemUrl(id));
  const form = page.locator("form").filter({ has: page.locator('input[name="title"]') });
  await fillDetails(form, doc);
  await form.getByRole("button", { name: label.save, exact: true }).click();
  await page.waitForLoadState("networkidle");
}

/** Birinchi sahifa rasmini tekshirish uchun saqlash (Admin seansi bilan, server manzili orqali). */
async function saveFirstPage(id: string, doc: ManifestDocument): Promise<string | null> {
  await page.goto(itemUrl(id));
  const src = await page.locator(`img[src^="/api/portfolio/${id}/"]`).first().getAttribute("src").catch(() => null);
  if (!src) return null;
  const response = await page.request.get(base + src);
  if (!response.ok()) return null;
  const file = path.join(shotsDir, `${String(doc.sortOrder).padStart(3, "0")}.jpg`);
  await writeFile(file, await response.body(), { mode: 0o600 });
  return file;
}

async function ensurePhoto(): Promise<string> {
  if (!photoPath) return "manifestda yo'q";
  await page.goto(listUrl);
  // Sahifa (oqim bilan) to'liq chizilishini kutish: surat bo'limidagi yuklash maydoni ko'ringach holat aniq.
  // Maydon yorlig'i surat bor-yo'qligini bildiradi ("Surat yuklash" yoki "Suratni almashtirish").
  const fileLabel = page.locator('label[for="owner-photo-file"]');
  await fileLabel.waitFor({ state: "visible" });
  const labelText = (await fileLabel.textContent())?.trim();
  if (labelText === label.photoReplace) return "allaqachon yuklangan";
  if (labelText !== label.photoUpload) throw new Error("Surat bo'limining holatini aniqlab bo'lmadi");
  const form = page.locator('form[action="/api/admin/portfolio/photo"]').filter({ has: page.locator('input[type="file"]') });
  await form.locator('input[type="file"]').setInputFiles(photoPath);
  await form.getByRole("button", { name: label.photoSave, exact: true }).click();
  await page.waitForURL((url) => url.searchParams.has("photo") || url.searchParams.has("photoError"));
  const url = new URL(page.url());
  if (url.searchParams.has("photoError")) throw new Error(`Surat rad etildi: ${url.searchParams.get("photoError")}`);
  return "yuklandi";
}


const summary: { order: number; title: string; result: string }[] = [];
try {
  await waitForAdmin();
  const existing = await listExisting();
  console.log(`\nAdmin ro'yxatida ${existing.size} ta hujjat bor. Manifestda ${manifest.documents.length} ta.\n`);

  for (const doc of manifest.documents) {
    const foundId = existing.get(doc.title) ?? null;
    const current = foundId ? await readExisting(foundId) : null;
    const steps = planDocument(doc, current);
    console.log(`[${doc.sortOrder}] ${doc.title.slice(0, 70)} — ${describe(steps)}`);
    try {
      let id = foundId;
      for (const step of steps) {
        if (step.kind === "create") id = await create(doc);
        else if (step.kind === "updateDetails") await updateDetails(id!, doc);
        else if (step.kind === "renderPreviews") await renderPreviews(id!);
        else if (step.kind === "rotate") await rotate(id!, step.rotation);
        else if (step.kind === "publish") await setStatus(id!, true);
        else if (step.kind === "unpublish") await setStatus(id!, false);
      }
      const shot = id ? await saveFirstPage(id, doc) : null;
      summary.push({ order: doc.sortOrder, title: doc.title, result: `${describe(steps)}${shot ? ` · rasm: ${path.basename(shot)}` : ""}` });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`   XATO: ${message}`);
      summary.push({ order: doc.sortOrder, title: doc.title, result: `XATO: ${message}` });
    }
  }

  const photo = await ensurePhoto();
  console.log("\n=== Natija ===");
  for (const row of summary) console.log(`${String(row.order).padStart(3)}  ${row.result}`);
  console.log(`Surat: ${photo}`);
  console.log(`Birinchi sahifa rasmlari: ${shotsDir}`);
  if (summary.some((row) => row.result.startsWith("XATO"))) process.exitCode = 1;
} finally {
  await context.close();
}
