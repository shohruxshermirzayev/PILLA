import { beforeEach, describe, expect, it } from "vitest";
import { fetchWithTimeout, resetSupabaseCircuit, SUPABASE_CIRCUIT_MS, SUPABASE_FETCH_TIMEOUT_MS } from "../../src/lib/supabase/fetch-timeout";

/** Javob bermaydigan server: so'rov faqat `signal` bekor qilinganda tugaydi (baza `docker pause` holatidagidek). */
const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
  });

describe("Supabase so'rovlari vaqt chegarasi (audit M1)", () => {
  beforeEach(() => resetSupabaseCircuit());

  it("javob bo'lmasa chegara o'tgach xato bilan tugaydi (sahifa osilib qolmaydi)", async () => {
    const started = Date.now();
    await expect(fetchWithTimeout(hanging, 50)("http://supabase.test/rest/v1/rpc/health")).rejects.toMatchObject({ name: "TimeoutError" });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("chaqiruvchining o'z signali ham ishlaydi", async () => {
    const controller = new AbortController();
    const pending = fetchWithTimeout(hanging, 60_000)("http://supabase.test/auth/v1/user", { signal: controller.signal });
    controller.abort(new DOMException("bekor", "AbortError"));
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("tez javob o'zgarishsiz qaytadi; so'rov parametrlari saqlanadi", async () => {
    let seen: RequestInit | undefined;
    const ok: typeof fetch = async (_input, init) => {
      seen = init;
      return new Response("[]", { status: 200 });
    };
    const response = await fetchWithTimeout(ok)("http://supabase.test/rest/v1/x", { method: "POST", headers: { apikey: "k" }, body: "{}" });
    expect(response.status).toBe(200);
    expect(seen).toMatchObject({ method: "POST", headers: { apikey: "k" }, body: "{}" });
    expect(seen?.signal).toBeInstanceOf(AbortSignal);
  });

  it("standart chegara PostgREST statement_timeout (8 s) dan katta, lekin 15 s dan kichik", () => {
    expect(SUPABASE_FETCH_TIMEOUT_MS).toBeGreaterThan(8000);
    expect(SUPABASE_FETCH_TIMEOUT_MS).toBeLessThan(15_000);
  });

  it("bir so'rov vaqti o'tsa, keyingilari qisqa muddat darhol xato beradi (sahifa ketma-ket kutib qolmaydi)", async () => {
    let now = 1_000_000;
    let calls = 0;
    const counting: typeof fetch = (input, init) => {
      calls += 1;
      return hanging(input, init);
    };
    const client = fetchWithTimeout(counting, 30, () => now);
    await expect(client("http://supabase.test/a")).rejects.toMatchObject({ name: "TimeoutError" });
    const started = Date.now();
    await expect(client("http://supabase.test/b")).rejects.toMatchObject({ name: "TimeoutError" });
    expect(Date.now() - started).toBeLessThan(20);
    expect(calls).toBe(1);
    // Tanaffus tugagach yana haqiqiy so'rov yuboriladi.
    now += SUPABASE_CIRCUIT_MS + 1;
    await expect(client("http://supabase.test/c")).rejects.toMatchObject({ name: "TimeoutError" });
    expect(calls).toBe(2);
  });

  it("chaqiruvchi bekor qilgan so'rov va oddiy HTTP xatolar (4xx, 500) tanaffusni yoqmaydi", async () => {
    const controller = new AbortController();
    const client = fetchWithTimeout(hanging, 60_000);
    const pending = client("http://supabase.test/x", { signal: controller.signal });
    controller.abort(new DOMException("bekor", "AbortError"));
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    for (const status of [400, 401, 404, 409, 500]) {
      const failing = fetchWithTimeout(async () => new Response("{}", { status }));
      expect((await failing("http://supabase.test/y")).status).toBe(status);
      expect((await failing("http://supabase.test/z")).status).toBe(status);
    }
  });

  it("shlyuz xatosi (502/503/504 — baza yoki xizmat javob bermayapti) ham tanaffusni yoqadi", async () => {
    for (const status of [502, 503, 504]) {
      resetSupabaseCircuit();
      let calls = 0;
      const gateway = fetchWithTimeout(async () => {
        calls += 1;
        return new Response("{}", { status });
      });
      expect((await gateway("http://supabase.test/a")).status).toBe(status);
      await expect(gateway("http://supabase.test/b")).rejects.toMatchObject({ name: "TimeoutError" });
      expect(calls).toBe(1);
    }
  });
});
