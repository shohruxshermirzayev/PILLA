import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * L-2 fayl manzillari (yig'ilgan ilova, `next start`): yuklash POST /api/projects/{id}/files va yuklab olish
 * GET /api/projects/files/{fileId}. Bu yerda so'rov tekshiruvi — boshqa sayt, tur, o'lcham, nom, seanssiz so'rov.
 * Ruxsat, to'lov va Storage haqiqiy baza bilan baza testlarida (supabase/tests/project-learning.test.ts) va brauzer
 * testlarida (tests/browser/projects.spec.ts) sinaladi.
 */
const ID = "11111111-2222-4333-8444-555555555555";
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);

describe("L-2: loyiha fayllari manzillari (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;
  const upload = (path: string, headers: Record<string, string> = {}, body: BodyInit = PDF) =>
    fetch(`${server.url}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "x-file-name": encodeURIComponent("hisobot.pdf"), ...headers },
      body,
    });
  const touched = () => supabase.requests.filter((request) => request.path.startsWith("/storage/") || request.path.startsWith("/rest/v1/rpc/pj_"));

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

  it("boshqa saytdan yuklash rad etiladi (403)", async () => {
    expect((await upload(`/api/projects/${ID}/files`, { Origin: "https://evil.example" })).status).toBe(403);
  });

  it("identifikator UUID emas — 400 (yuklash) va 404 (yuklab olish)", async () => {
    expect((await upload("/api/projects/not-a-uuid/files")).status).toBe(400);
    expect((await fetch(`${server.url}/api/projects/files/not-a-uuid`)).status).toBe(404);
  });

  it("ruxsat etilmagan tur — 415 (HTML, SVG, bajariluvchi fayl)", async () => {
    for (const type of ["text/html", "image/svg+xml", "application/x-msdownload", "application/octet-stream"]) {
      expect((await upload(`/api/projects/${ID}/files`, { "Content-Type": type })).status).toBe(415);
    }
  });

  it("bo'sh, noto'g'ri yoki turga mos kelmaydigan nom — 400 (virus.exe PDF sifatida o'tmaydi)", async () => {
    for (const name of ["", "%E0%A4%A", encodeURIComponent("virus.exe"), encodeURIComponent("hisobot.pdf.exe"), encodeURIComponent("rasm.png"), encodeURIComponent("nomsiz")]) {
      expect((await upload(`/api/projects/${ID}/files`, { "x-file-name": name })).status).toBe(400);
    }
    expect(touched()).toHaveLength(0);
  });

  it("seanssiz yuklash va yuklab olish — 401; Storage va bazaga murojaat yo'q", async () => {
    const before = touched().length;
    const response = await upload(`/api/projects/${ID}/files`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "signedOut" });
    const download = await fetch(`${server.url}/api/projects/files/${ID}`);
    expect(download.status).toBe(401);
    expect(download.headers.get("cache-control")).toBe("no-store");
    expect(touched().length).toBe(before);
  });
});
