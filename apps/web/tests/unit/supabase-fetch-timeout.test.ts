import { describe, expect, it } from "vitest";
import { fetchWithTimeout, SUPABASE_FETCH_TIMEOUT_MS } from "../../src/lib/supabase/fetch-timeout";

/** Javob bermaydigan server: so'rov faqat `signal` bekor qilinganda tugaydi (baza `docker pause` holatidagidek). */
const hanging: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
  });

describe("Supabase so'rovlari vaqt chegarasi (audit M1)", () => {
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
});
