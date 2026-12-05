import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * GET /api/auth/username-available — yig'ilgan ilova haqiqiy server sifatida (`next start`).
 * Supabase o'rnida soxta server; haqiqiy Supabase bilan baza funksiyalari `supabase/tests` da sinaladi.
 */
const PUBLISHABLE = "sb_publishable_namuna_kalit_0123456789";
const SECRET = "sb_secret_namuna_kalit_0123456789";
const LIMIT = 60;

describe("username bandligi (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;
  let address = 0;

  /** Har bir test o'z manzilidan "keladi": urinishlar hisobi testlar orasida aralashmaydi. */
  const nextAddress = () => `203.0.113.${(address += 1)}`;
  const check = (username: string, forwardedFor = nextAddress()) =>
    fetch(`${server.url}/api/auth/username-available?username=${encodeURIComponent(username)}`, {
      headers: { "X-Forwarded-For": forwardedFor },
    });
  const functionCalls = (name: string) => supabase.requests.filter((request) => request.path === `/rest/v1/rpc/${name}`);

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    supabase.takenUsernames.add("band_username");
    server = await startNext({
      SUPABASE_URL: supabase.url,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
      SUPABASE_SECRET_KEY: SECRET,
    });
  });

  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  it("bo'sh username: mavjud; javob keshlanmaydi", async () => {
    const response = await check("aziza_k");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ available: true });
  });

  it("band username: sababi bilan", async () => {
    const response = await check("band_username");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ available: false, reason: "taken" });
  });

  it("baza funksiyasi maxfiy kalit bilan va me'yorlashtirilgan username bilan chaqiriladi", async () => {
    const before = functionCalls("username_available").length;
    await check("  Aziza_K ");
    const calls = functionCalls("username_available").slice(before);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ apikey: SECRET, body: { p_username: "aziza_k" } });
  });

  it.each([
    ["ab", "too_short"],
    ["", "too_short"],
    ["a".repeat(31), "too_long"],
    ["9aziza", "invalid_start"],
    ["aziza karimova", "invalid_chars"],
    ["admin", "reserved"],
  ])("qoidaga mos kelmaydigan username %j: sabab %s; bazaga so'rov yuborilmaydi", async (username, reason) => {
    const before = supabase.requests.length;
    const response = await check(username);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ available: false, reason });
    expect(supabase.requests.length).toBe(before);
  });

  it("username ko'rsatilmagan so'rov ham xatosiz javob oladi", async () => {
    const response = await fetch(`${server.url}/api/auth/username-available`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ available: false, reason: "too_short" });
  });

  it("javobda username bandligidan boshqa hech narsa yo'q", async () => {
    const body = (await (await check("band_username")).json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(["available", "reason"]);
  });

  it(`bitta manzildan daqiqasiga ${LIMIT} ta so'rov; undan keyingisi rad etiladi, boshqa manzil esa ishlayveradi`, async () => {
    const busy = nextAddress();
    for (let attempt = 1; attempt <= LIMIT; attempt += 1) {
      const response = await check("aziza_k", busy);
      expect(response.status, `${attempt}-so'rov`).toBe(200);
    }
    const blocked = await check("aziza_k", busy);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: { code: "RATE_LIMITED" } });
    const retryAfter = Number(blocked.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);

    // Rad etilgan so'rovda username tekshirilmagan.
    const checksBefore = functionCalls("username_available").length;
    await check("aziza_k", busy);
    expect(functionCalls("username_available").length).toBe(checksBefore);

    expect((await check("aziza_k")).status).toBe(200);
  });

  it("mijoz sarlavhaga yozgan soxta manzil hisobga olinmaydi: faqat oxirgi (proksi qo'shgan) yozuv", async () => {
    const real = nextAddress();
    const before = functionCalls("rate_limit_hit").length;
    await check("aziza_k", `10.0.0.1, ${real}`);
    await check("aziza_k", `10.9.9.9, ${real}`);
    const keys = functionCalls("rate_limit_hit")
      .slice(before)
      .map((call) => call.body?.p_key);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(String(keys[0])).toMatch(/^[0-9a-f]{64}$/);
  });

  it("boshqa usullar qabul qilinmaydi", async () => {
    const response = await fetch(`${server.url}/api/auth/username-available?username=aziza_k`, { method: "POST" });
    expect(response.status).toBe(405);
  });

  describe("baza ishlamayotganda", () => {
    afterAll(() => {
      supabase.setFunctionFailing("username_available", false);
      supabase.setFunctionFailing("rate_limit_hit", false);
    });

    it("username tekshirilmasa: 503; javobda sabab yo'q", async () => {
      supabase.setFunctionFailing("username_available", true);
      const response = await check("aziza_k");
      expect(response.status).toBe(503);
      const text = await response.text();
      expect(JSON.parse(text)).toEqual({ error: { code: "UNAVAILABLE" } });
      expect(text).not.toContain("10.0.0.5");
      supabase.setFunctionFailing("username_available", false);
    });

    it("urinishlar hisoblagichi ishlamasa: 503 va username tekshirilmaydi", async () => {
      supabase.setFunctionFailing("rate_limit_hit", true);
      const before = functionCalls("username_available").length;
      const response = await check("aziza_k");
      expect(response.status).toBe(503);
      expect(functionCalls("username_available").length).toBe(before);
    });
  });
});

describe("username bandligi: maxfiy kalit sozlanmagan server", () => {
  let supabase: FakeSupabase;
  let server: NextServer;

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    // Kalit aniq bo'sh: lokal `apps/web/.env.local` dagi qiymat bu holatni buzmasin (Next.js mavjud
    // o'zgaruvchini fayldan to'ldirmaydi; bo'sh qiymat ilovada "berilmagan" deb hisoblanadi).
    server = await startNext({ SUPABASE_URL: supabase.url, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE, SUPABASE_SECRET_KEY: "" });
  });

  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  it("503 qaytaradi; ochiq kalit bilan so'rov yuborilmaydi", async () => {
    const response = await fetch(`${server.url}/api/auth/username-available?username=aziza_k`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: { code: "UNAVAILABLE" } });
    expect(supabase.requests.filter((request) => request.path.includes("username_available"))).toEqual([]);
    expect(server.output()).toContain("SUPABASE_SECRET_KEY");
  });

  it("sozlama xatosi faqat server jurnalida: kalit qiymati u yerda ham yo'q", () => {
    expect(server.output()).not.toContain(PUBLISHABLE);
  });
});
