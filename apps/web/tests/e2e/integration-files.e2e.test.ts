import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * I moduli fayl manzillari (yig'ilgan ilova, `next start`): yuklash POST /api/integration/{id}/files, ochish va
 * yuklab olish GET /api/integration/files/{fileId}, olib tashlash DELETE. Bu yerda so'rov tekshiruvi — boshqa sayt, tur,
 * o'lcham, nom, seanssiz so'rov. Ruxsat va Storage haqiqiy baza bilan baza testlarida (supabase/tests/integration-files.test.ts).
 */
const ID = "11111111-2222-4333-8444-555555555555";
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a]);

describe("I moduli: dars rejasi fayllari manzillari (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;
  const upload = (path: string, headers: Record<string, string> = {}, body: BodyInit = PDF) =>
    fetch(`${server.url}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/pdf", "x-file-name": encodeURIComponent("dars-ishlanmasi.pdf"), ...headers },
      body,
    });
  const touched = () => supabase.requests.filter((request) => request.path.startsWith("/storage/") || request.path.startsWith("/rest/v1/rpc/il_"));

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

  it("boshqa saytdan yuklash va o'chirish rad etiladi (403)", async () => {
    expect((await upload(`/api/integration/${ID}/files`, { Origin: "https://evil.example" })).status).toBe(403);
    const removed = await fetch(`${server.url}/api/integration/files/${ID}`, { method: "DELETE", headers: { Origin: "https://evil.example" } });
    expect(removed.status).toBe(403);
  });

  it("identifikator UUID emas — 400 (yuklash, o'chirish) va 404 (yuklab olish)", async () => {
    expect((await upload("/api/integration/not-a-uuid/files")).status).toBe(400);
    expect((await fetch(`${server.url}/api/integration/files/not-a-uuid`)).status).toBe(404);
    expect((await fetch(`${server.url}/api/integration/files/not-a-uuid`, { method: "DELETE" })).status).toBe(400);
  });

  it("ruxsat etilmagan tur — 415 (HTML, SVG, bajariluvchi fayl, arxiv, audio)", async () => {
    for (const type of ["text/html", "image/svg+xml", "application/x-msdownload", "application/zip", "application/octet-stream", "audio/mpeg"]) {
      expect((await upload(`/api/integration/${ID}/files`, { "Content-Type": type })).status).toBe(415);
    }
  });

  it("bo'sh, noto'g'ri yoki turga mos kelmaydigan nom — 400 (virus.exe PDF sifatida o'tmaydi)", async () => {
    for (const name of ["", "%E0%A4%A", encodeURIComponent("virus.exe"), encodeURIComponent("reja.pdf.exe"), encodeURIComponent("rasm.png"), encodeURIComponent("nomsiz")]) {
      expect((await upload(`/api/integration/${ID}/files`, { "x-file-name": name })).status).toBe(400);
    }
    expect(touched()).toHaveLength(0);
  });

  it("seanssiz yuklash, yuklab olish va o'chirish — 401; Storage va bazaga murojaat yo'q", async () => {
    const before = touched().length;
    const response = await upload(`/api/integration/${ID}/files`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "signedOut" });
    const download = await fetch(`${server.url}/api/integration/files/${ID}?inline=1`);
    expect(download.status).toBe(401);
    expect(download.headers.get("cache-control")).toBe("no-store");
    expect((await fetch(`${server.url}/api/integration/files/${ID}`, { method: "DELETE" })).status).toBe(401);
    expect(touched().length).toBe(before);
  });
});
