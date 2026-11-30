import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { freePort, type NextServer, spawnNext, startNext } from "../support/next-server";

/**
 * Salomatlik manzili — yig'ilgan ilova haqiqiy server sifatida (`next start`).
 *
 * Eski server testlarining (apps/api/test/health.e2e-spec.ts) o'rni; moslik: tools/ci/parity-manifest.json.
 * Supabase o'rnida kichik soxta server turadi: baza "ishlayotgan" va "ishlamayotgan" holatlar shu orqali
 * yaratiladi. Haqiqiy Supabase bilan tekshiruv CI'da alohida (tools/ci/web-health-check.sh).
 */
const KEY = "sb_publishable_namuna_kalit_0123456789";

describe("Salomatlik tekshiruvi (veb-server)", () => {
  let supabase: FakeSupabase;
  let supabasePort: number;
  let server: NextServer;

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    supabasePort = Number(new URL(supabase.url).port);
    server = await startNext({ SUPABASE_URL: supabase.url, SUPABASE_PUBLISHABLE_KEY: KEY });
  });

  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  describe("baza ishlayotganda", () => {
    it('GET /api/health — 200, holat "ok", baza "up"', async () => {
      const response = await fetch(`${server.url}/api/health`);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ status: "ok", service: "pilla-web", checks: { database: "up" } });
    });

    it("/health va eski /api/v1/health manzillari topilmaydi", async () => {
      // /health til prefiksiga yo'naltiriladi va u yerda sahifa yo'q.
      expect((await fetch(`${server.url}/health`)).status).toBe(404);
      expect((await fetch(`${server.url}/api/v1/health`)).status).toBe(404);
    });

    it("javob sarlavhalarida server dasturi oshkor qilinmaydi", async () => {
      for (const path of ["/api/health", "/uz"]) {
        const response = await fetch(`${server.url}${path}`);
        expect(response.headers.get("x-powered-by"), path).toBeNull();
      }
    });

    it("javob keshlanmaydi va har bir so'rovda qaytadan tekshiriladi", async () => {
      const before = supabase.requests.length;
      const first = await fetch(`${server.url}/api/health`);
      expect(first.headers.get("cache-control")).toBe("no-store");
      const firstBody = (await first.json()) as { time: string };
      await new Promise((resolve) => setTimeout(resolve, 20));
      const secondBody = (await (await fetch(`${server.url}/api/health`)).json()) as { time: string };
      expect(secondBody.time).not.toBe(firstBody.time);
      expect(supabase.requests.length - before).toBe(2);
    });

    it("so'rov Supabase'ga faqat ochiq kalit bilan ketadi", async () => {
      await fetch(`${server.url}/api/health`);
      expect(supabase.requests.at(-1)).toEqual({ method: "POST", path: "/rest/v1/rpc/health", apikey: KEY });
    });

    it("faqat GET qabul qilinadi", async () => {
      expect((await fetch(`${server.url}/api/health`, { method: "POST" })).status).toBe(405);
    });
  });

  describe("baza ishlamayotganda", () => {
    it('GET /api/health — 503, holat "degraded", sabab oshkor qilinmaydi', async () => {
      supabase.setMode("error");
      const failing = await fetch(`${server.url}/api/health`);
      expect(failing.status).toBe(503);
      const failingBody = await failing.text();
      expect(JSON.parse(failingBody)).toMatchObject({ status: "degraded", checks: { database: "down" } });
      // Soxta server xato matnida ichki manzil qaytaradi; u javobga chiqmasligi kerak.
      expect(failingBody).not.toContain("10.0.0.5");
      expect(failingBody).not.toContain("connection to server");

      // Ulanishning o'zi rad etilganda ham xuddi shunday.
      await supabase.stop();
      const refused = await fetch(`${server.url}/api/health`);
      expect(refused.status).toBe(503);
      const refusedBody = await refused.text();
      expect(JSON.parse(refusedBody)).toMatchObject({ status: "degraded", checks: { database: "down" } });
      for (const leak of ["ECONNREFUSED", "fetch failed", String(supabasePort), KEY]) {
        expect(refusedBody, leak).not.toContain(leak);
      }

      // Baza qaytgach holat tiklanadi (server qayta ishga tushirilmasdan).
      supabase = await startFakeSupabase(supabasePort);
      const recovered = await fetch(`${server.url}/api/health`);
      expect(recovered.status).toBe(200);
    });
  });
});

describe("Server muhit sozlanmagan bo'lsa (ishchi rejim)", () => {
  it("ishga tushmaydi: chiqish kodi 1, xabarda o'zgaruvchi nomlari bor, qiymatlar yo'q", async () => {
    const port = await freePort();
    const started = spawnNext(port, { SUPABASE_URL: "noto'g'ri-manzil", SUPABASE_PUBLISHABLE_KEY: KEY });
    const timer = setTimeout(() => started.child.kill("SIGKILL"), 30_000);
    const code = await started.exited;
    clearTimeout(timer);

    expect(code).toBe(1);
    expect(started.output()).toContain("SUPABASE_URL");
    expect(started.output()).not.toContain("SUPABASE_PUBLISHABLE_KEY");
    expect(started.output()).not.toContain(KEY);
    expect(started.output()).not.toContain("noto'g'ri-manzil");
  });
});
