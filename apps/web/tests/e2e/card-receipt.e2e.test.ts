import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * Karta orqali to'lov cheki manzillari (yig'ilgan ilova, `next start`): yuklash POST /api/projects/{id}/card-receipt va
 * Admin uchun fayl GET /api/projects/receipts/{id}. Bu yerda so'rov tekshiruvi — boshqa sayt, tur, o'lcham, kalit,
 * seanssiz so'rov, karta sozlanmagan server. Hech biri bazaga yoki Storage'ga yetmaydi. Ruxsat, takroriy chek va qarorlar —
 * baza testlarida (supabase/tests/card-payments.test.ts) va brauzer testida (tests/browser/card-payments.spec.ts).
 */
const ID = "11111111-2222-4333-8444-555555555555";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const KEY = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6";
// Faqat soxta rekvizitlar (Luhn bo'yicha to'g'ri sinov raqami).
const CARD = { PAYMENT_CARD_NUMBER: "4111111111111111", PAYMENT_CARD_HOLDER: "PILLA TEST", PAYMENT_ADMIN_PHONE: "+998900000000" };

describe("karta orqali to'lov: chek manzillari (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;
  let plain: NextServer;
  const upload = (base: NextServer, path: string, headers: Record<string, string> = {}, body: BodyInit = PNG) =>
    fetch(`${base.url}${path}`, { method: "POST", headers: { "Content-Type": "image/png", "x-idempotency-key": KEY, ...headers }, body });
  const touched = () => supabase.requests.filter((request) => request.path.startsWith("/storage/") || request.path.startsWith("/rest/v1/rpc/pj_"));

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    const env = { SUPABASE_URL: supabase.url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789", SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789" };
    [server, plain] = await Promise.all([startNext({ ...env, ...CARD }), startNext(env)]);
  });

  afterAll(async () => {
    await Promise.all([server?.stop(), plain?.stop()]);
    await supabase?.stop();
  });

  it("boshqa saytdan yuklash rad etiladi (403)", async () => {
    expect((await upload(server, `/api/projects/${ID}/card-receipt`, { Origin: "https://evil.example" })).status).toBe(403);
  });

  it("identifikator UUID emas — 404", async () => {
    expect((await upload(server, "/api/projects/not-a-uuid/card-receipt")).status).toBe(404);
    expect((await fetch(`${server.url}/api/projects/receipts/not-a-uuid`)).status).toBe(404);
  });

  it("ruxsat etilmagan tur — 415 (HTML, SVG, GIF, bajariluvchi fayl)", async () => {
    for (const type of ["text/html", "image/svg+xml", "image/gif", "application/x-msdownload", "application/octet-stream"]) {
      const response = await upload(server, `/api/projects/${ID}/card-receipt`, { "Content-Type": type });
      expect(response.status).toBe(415);
      expect(await response.json()).toEqual({ error: "type" });
    }
  });

  it("5 MB dan katta — 413 (tana o'qilmaydi); noto'g'ri takrorlanmaslik kaliti — 400", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    const response = await upload(server, `/api/projects/${ID}/card-receipt`, {}, big);
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "tooLarge" });
    for (const key of ["", "qisqa", "x".repeat(65), "kalit bo'sh joy bilan 0123456789"]) {
      expect((await upload(server, `/api/projects/${ID}/card-receipt`, { "x-idempotency-key": key })).status).toBe(400);
    }
    expect(touched()).toHaveLength(0);
  });

  it("serverda karta sozlanmagan — 409 «provider»; bazaga murojaat yo'q", async () => {
    const response = await upload(plain, `/api/projects/${ID}/card-receipt`);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "provider" });
    expect(touched()).toHaveLength(0);
  });

  it("seanssiz yuklash — 401, seanssiz chek fayli — 404; Storage va bazaga murojaat yo'q", async () => {
    const response = await upload(server, `/api/projects/${ID}/card-receipt`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "signedOut" });
    const file = await fetch(`${server.url}/api/projects/receipts/${ID}`);
    expect(file.status).toBe(404);
    expect(file.headers.get("cache-control")).toBe("no-store");
    expect(touched()).toHaveLength(0);
  });

  it("karta raqami sahifa va API javoblarida yo'q (seanssiz)", async () => {
    for (const path of ["/uz/projects/catalog/" + ID, "/api/health"]) {
      const text = await (await fetch(`${server.url}${path}`, { redirect: "manual" })).text();
      expect(text).not.toContain("4111111111111111");
      expect(text).not.toContain("4111 1111 1111 1111");
    }
  });
});
