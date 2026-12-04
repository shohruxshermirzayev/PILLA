import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * POST /api/observation/answers/{id} — P moduli avtosaqlash manzili (yig'ilgan ilova, `next start`). Bu yerda tana va
 * so'rov tekshiruvi: boshqa sayt, noto'g'ri tur, buzilgan yoki katta tana, seanssiz so'rov. Ruxsat va saqlash haqiqiy
 * baza bilan brauzer testlarida (tests/browser/observation.spec.ts) va baza testlarida sinaladi.
 */
const ID = "11111111-2222-4333-8444-555555555555";
const body = JSON.stringify({ answers: { goal: { analysis: "Matn" } }, at: 3, revision: 0, unacknowledged: null });

describe("P moduli: javoblarni saqlash manzili (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;
  const post = (path: string, init: RequestInit = {}) =>
    fetch(`${server.url}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body, ...init });
  const saves = () => supabase.requests.filter((request) => request.path === "/rest/v1/rpc/po_save_observation");

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    server = await startNext({
      SUPABASE_URL: supabase.url,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789",
      SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789",
    });
  });

  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  it("boshqa saytdan yuborilgan so'rov rad etiladi (403)", async () => {
    const response = await post(`/api/observation/answers/${ID}`, { headers: { "Content-Type": "application/json", Origin: "https://evil.example" } });
    expect(response.status).toBe(403);
  });

  it("identifikator UUID emas — 404; GET ruxsat etilmagan", async () => {
    expect((await post("/api/observation/answers/not-a-uuid")).status).toBe(404);
    expect((await fetch(`${server.url}/api/observation/answers/${ID}`)).status).toBe(405);
  });

  it("tana turi JSON emas — 415; buzilgan JSON va noto'g'ri shakl — 400", async () => {
    expect((await post(`/api/observation/answers/${ID}`, { headers: { "Content-Type": "text/plain" } })).status).toBe(415);
    expect((await post(`/api/observation/answers/${ID}`, { body: "{buzilgan" })).status).toBe(400);
    expect((await post(`/api/observation/answers/${ID}`, { body: JSON.stringify({ answers: [], revision: 0 }) })).status).toBe(400);
    expect((await post(`/api/observation/answers/${ID}`, { body: JSON.stringify({ answers: {}, revision: -1 }) })).status).toBe(400);
  });

  it("juda katta tana — 413 (bazaga so'rov yo'q)", async () => {
    const big = JSON.stringify({ answers: { goal: { analysis: "a".repeat(500_000) } }, revision: 0 });
    const response = await post(`/api/observation/answers/${ID}`, { body: big });
    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("seanssiz so'rov — «seans tugagan», hech narsa yozilmaydi", async () => {
    const response = await post(`/api/observation/answers/${ID}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: false, error: "signedOut" });
    expect(saves()).toHaveLength(0);
  });
});
