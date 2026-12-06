import { deflateSync } from "node:zlib";
import { type Browser, expect, type Page, test } from "@playwright/test";
import uz from "../../messages/uz.json";
import { expectNoAxeViolations, expectNoHorizontalScroll } from "./support/axe";
import { TestAccounts } from "./support/accounts";

/**
 * L-1 mavzu materiallari (D-76) haqiqiy brauzerda, haqiqiy Storage va bazada: Admin qoralama mavzuga rasm (tavsif
 * majburiy) va PDF yuklaydi, soxta rasm rad etiladi, rasmdagi metama'lumot saqlanmaydi, tavsif tahrirlanadi. Talaba
 * mavzu chop etilmaguncha materialni ocha olmaydi (404), chop etilgach rasmni tavsifi bilan ko'radi va faylni yuklab
 * oladi. Chop etilgan mavzuda material o'zgartirilmaydi; qoralamaga qaytgach o'chiriladi (Storage'dan ham).
 * Qulaylik (axe) va 360 px. Kontent sun'iy sinov matni (FAQAT-SINOV).
 */
test.describe.configure({ mode: "serial" });

const L = uz.Linguistics;
const M = L.media;
let accounts: TestAccounts;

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
  await page.locator("#login-username").fill(username);
  await page.locator("#login-password").fill(accounts.password);
  await page.getByRole("button", { name: uz.Auth.login.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/uz\/app$/);
  return page;
}

/** 2×2 PNG, ichida «Author» matn bo'lagi (tEXt) — saqlashda olib tashlanishi kerak. */
function pngWithMetadata(): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes: Buffer) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(2, 0);
  header.writeUInt32BE(2, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  const rows = Buffer.from([0, 200, 30, 30, 30, 120, 200, 0, 250, 250, 250, 20, 20, 20]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("tEXt", Buffer.from("Author\0FAQAT-SINOV-MUALLIF", "latin1")),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "latin1");

test("Admin rasm va fayl yuklaydi, tahrirlaydi, o'chiradi; talaba faqat chop etilgan mavzu materialini ko'radi", async ({ browser }) => {
  test.setTimeout(180_000);
  const adminName = await accounts.admin();
  const studentName = await accounts.activeUser("lm_student");
  const adminId = await accounts.userId(adminName);
  await accounts.query("insert into public.user_roles (user_id, role_code) values ($1, 'student')", [await accounts.userId(studentName)]);
  const title = `FAQAT-SINOV: unli tovushlar ${accounts.suffix}`;
  const [lecture] = await accounts.query<{ id: string }>(
    "insert into public.lg_lectures (section, title, body, source_type, created_by, updated_by) values ('phonetics', $1, 'FAQAT-SINOV matni: unli tovushlar.', 'ai', $2, $2) returning id::text",
    [title, adminId],
  );
  const lectureId = lecture!.id;
  const editorUrl = `/uz/linguistics/manage/lectures/${lectureId}`;

  // --- Admin: yuklash ---
  const admin = await signedIn(browser, adminName);
  await admin.goto(editorUrl);
  const manager = admin.getByRole("region", { name: M.manageTitle, exact: true });
  await expect(manager.getByText(M.empty)).toBeVisible();
  const fileInput = manager.getByLabel(M.file, { exact: true });
  const submit = manager.getByRole("button", { name: M.upload, exact: true });

  // Rasm tavsifsiz — yuborilmaydi.
  await fileInput.setInputFiles({ name: "unlilar.png", mimeType: "image/png", buffer: pngWithMetadata() });
  await submit.click();
  await expect(manager.getByRole("alert")).toHaveText(M.errors.alt);
  // Tavsif bilan.
  await manager.getByLabel(new RegExp(`^${M.alt}`)).fill("FAQAT-SINOV: unli tovushlar jadvali");
  await submit.click();
  await expect(manager.getByRole("status")).toHaveText(M.uploaded);
  await expect(manager.getByRole("link", { name: "unlilar.png" })).toBeVisible();

  // PDF — tavsifsiz ham bo'ladi.
  await fileInput.setInputFiles({ name: "jadval.pdf", mimeType: "application/pdf", buffer: PDF });
  await submit.click();
  await expect(manager.getByRole("status")).toHaveText(M.uploaded);
  await expect(manager.getByRole("link", { name: "jadval.pdf" })).toBeVisible();

  // Soxta rasm (ichida matn) — imzo mos emas, rad etiladi va hech narsa saqlanmaydi.
  await fileInput.setInputFiles({ name: "soxta.png", mimeType: "image/png", buffer: Buffer.from("bu rasm emas") });
  await manager.getByLabel(new RegExp(`^${M.alt}`)).fill("Soxta");
  await submit.click();
  await expect(manager.getByRole("alert")).toHaveText(M.errors.type);

  const media = await accounts.query<{ id: string; file_name: string; object_path: string; mime_type: string; alt_text: string }>(
    "select id::text, file_name, object_path, mime_type, alt_text from public.lg_media where lecture_id = $1 order by created_at",
    [lectureId],
  );
  expect(media.map((row) => row.file_name)).toEqual(["unlilar.png", "jadval.pdf"]);
  const [image, pdf] = media as [(typeof media)[number], (typeof media)[number]];
  const stored = await accounts.query<{ name: string }>("select name from storage.objects where bucket_id = 'lg-media' and name like $1 order by name", [`${lectureId}/%`]);
  expect(stored.map((row) => row.name).sort()).toEqual([image.object_path, pdf.object_path].sort());
  // Rasmdagi metama'lumot saqlanmagan, rasm o'zi to'g'ri.
  const imageResponse = await admin.request.get(`/api/linguistics/media/${image.id}`);
  expect(imageResponse.status()).toBe(200);
  expect(imageResponse.headers()["content-type"]).toBe("image/png");
  expect(imageResponse.headers()["cache-control"]).toContain("no-store");
  const imageBytes = await imageResponse.body();
  expect(imageBytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  expect(imageBytes.includes(Buffer.from("FAQAT-SINOV-MUALLIF"))).toBe(false);
  expect(imageBytes.includes(Buffer.from("tEXt"))).toBe(false);

  // Tavsifni tahrirlash.
  // Tahrir rejimida havola o'rniga forma chiqadi — qator tartib bo'yicha (rasm birinchi yuklangan).
  const imageRow = manager.getByRole("listitem").first();
  await expect(imageRow.getByRole("link", { name: "unlilar.png" })).toBeVisible();
  await imageRow.getByRole("button", { name: new RegExp(`^${M.edit}`) }).click();
  await imageRow.getByLabel(M.alt, { exact: true }).fill("FAQAT-SINOV: oʻzbek tilidagi oltita unli");
  await imageRow.getByRole("button", { name: M.save, exact: true }).click();
  await expect(manager.getByRole("status")).toHaveText(M.saved);
  const [edited] = await accounts.query<{ alt_text: string }>("select alt_text from public.lg_media where id = $1", [image.id]);
  expect(edited!.alt_text).toBe("FAQAT-SINOV: oʻzbek tilidagi oltita unli");
  await expectNoAxeViolations(admin);

  // --- Talaba: qoralama mavzu materiali — yo'q ---
  const student = await signedIn(browser, studentName);
  expect((await student.request.get(`/api/linguistics/media/${image.id}`)).status()).toBe(404);
  expect((await student.request.get(`/api/linguistics/media/${pdf.id}?download=1`)).status()).toBe(404);
  // Talaba material qo'sha olmaydi va o'chira olmaydi.
  expect((await student.request.delete(`/api/linguistics/media/${pdf.id}`, { headers: { origin: new URL(student.url()).origin } })).status()).toBe(404);
  // Kirmagan foydalanuvchi.
  expect((await (await browser.newContext()).request.get(`${new URL(admin.url()).origin}/api/linguistics/media/${image.id}`)).status()).toBe(401);

  // --- Mavzu chop etiladi (sinov kontenti) — talaba ko'radi ---
  await accounts.query("update public.lg_lectures set status = 'published', published_at = now(), first_published_at = now(), published_by = $2 where id = $1", [lectureId, adminId]);
  await student.goto(`/uz/linguistics/lectures/${lectureId}`);
  const section = student.getByRole("region", { name: M.title, exact: true });
  const picture = section.getByRole("img", { name: "FAQAT-SINOV: oʻzbek tilidagi oltita unli" });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(2);
  const download = section.getByRole("link", { name: new RegExp(`^${M.download}.*jadval\\.pdf`) });
  await expect(download).toBeVisible();
  const pdfResponse = await student.request.get(`/api/linguistics/media/${pdf.id}?download=1`);
  expect(pdfResponse.status()).toBe(200);
  expect(pdfResponse.headers()["content-disposition"]).toMatch(/^attachment; filename="jadval\.pdf"/);
  expect((await pdfResponse.body()).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  await expectNoAxeViolations(student);
  await student.setViewportSize({ width: 360, height: 780 });
  await student.reload();
  await expect(section.getByRole("img", { name: "FAQAT-SINOV: oʻzbek tilidagi oltita unli" })).toBeVisible();
  await expectNoHorizontalScroll(student);

  // --- Chop etilgan mavzuda material o'zgartirilmaydi ---
  await admin.goto(editorUrl);
  await expect(manager.getByText(M.readOnly)).toBeVisible();
  await expect(manager.getByRole("button", { name: new RegExp(`^${M.delete}`) })).toHaveCount(0);
  await expect(manager.getByLabel(M.file, { exact: true })).toHaveCount(0);
  const origin = { origin: new URL(admin.url()).origin };
  expect((await admin.request.delete(`/api/linguistics/media/${pdf.id}`, { headers: origin })).status()).toBe(409);

  // --- Qoralamaga qaytadi — o'chiriladi (bazadan va Storage'dan) ---
  await accounts.query("update public.lg_lectures set status = 'draft' where id = $1", [lectureId]);
  await admin.goto(editorUrl);
  const pdfRow = manager.getByRole("listitem").filter({ has: admin.getByRole("link", { name: "jadval.pdf" }) });
  await pdfRow.getByRole("button", { name: new RegExp(`^${M.delete}`) }).click();
  await expect(manager.getByRole("status")).toHaveText(M.deleted);
  await expect(manager.getByRole("link", { name: "jadval.pdf" })).toHaveCount(0);
  expect(await accounts.query("select 1 from public.lg_media where id = $1", [pdf.id])).toHaveLength(0);
  await expect.poll(async () => (await accounts.query("select 1 from storage.objects where bucket_id = 'lg-media' and name = $1", [pdf.object_path])).length).toBe(0);
  expect((await student.request.get(`/api/linguistics/media/${pdf.id}`)).status()).toBe(404);
  const audit = await accounts.query<{ action: string }>("select action from public.audit_logs where entity_type = 'lg_media' and entity_id = any($1::text[]) order by seq", [[image.id, pdf.id]]);
  expect(audit.map((row) => row.action)).toEqual(["linguistics.media_attached", "linguistics.media_attached", "linguistics.media_updated", "linguistics.media_deleted"]);

  // Telefon ekrani: muharrir.
  await admin.setViewportSize({ width: 360, height: 780 });
  await admin.reload();
  await expect(manager.getByRole("link", { name: "unlilar.png" })).toBeVisible();
  await expectNoHorizontalScroll(admin);
});
