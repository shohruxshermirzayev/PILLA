import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type NextServer, startNext } from "../support/next-server";

/**
 * P moduli, media yuklash: Admin «Bekor qilish» bosganda yoki aloqa uzilganda, fayl serverga to'liq yetib bo'lgan bo'lsa
 * ham, darsga biriktirilmaydi (`po_attach_lesson_media` chaqirilmaydi) va Storage'dagi nusxa o'chiriladi. Aks holda
 * bekor qilingan yuklash keyinroq tugab, undan keyin yuklangan yangi videoning o'rnini egallashi mumkin edi.
 *
 * Yig'ilgan ilova (`next start`) + shu testning o'z soxta Supabase serveri: Auth (`/auth/v1/user`), rollar, Storage
 * (javob ataylab kechiktiriladi — mijoz shu paytda uziladi), `po_attach_lesson_media` va o'chirish chaqiruvlari qayd etiladi.
 */
const VIDEO = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../browser/fixtures/sample-lesson.mp4"));
const LESSON = "11111111-2222-4333-8444-555555555555";
const USER = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const STORAGE_DELAY_MS = 1500;

const base64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");
function sessionCookie(): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({ sub: USER, role: "authenticated", aud: "authenticated", aal: "aal1", iat: now, exp: now + 3600, session_id: randomUUID() }));
  const signature = createHmac("sha256", "namuna-sinov-siri").update(`${header}.${payload}`).digest("base64url");
  const user = { id: USER, aud: "authenticated", role: "authenticated", email: "admin@users.pilla.invalid", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const session = { access_token: `${header}.${payload}.${signature}`, refresh_token: "namuna-yangilash", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user };
  return `pilla-session=base64-${base64url(JSON.stringify(session))}`;
}

interface Fake {
  url: string;
  attachCalls: number;
  removed: string[];
  uploads: string[];
  storageBodyReceived: Promise<void>;
  resetStorageSignal(): void;
  stop(): Promise<void>;
}

async function startFake(): Promise<Fake> {
  let release: () => void = () => {};
  const fake = { attachCalls: 0, removed: [] as string[], uploads: [] as string[] } as Fake;
  fake.resetStorageSignal = () => {
    fake.storageBodyReceived = new Promise<void>((resolve) => (release = resolve));
  };
  fake.resetStorageSignal();
  const readBody = (request: IncomingMessage) =>
    new Promise<Buffer>((resolve) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => resolve(Buffer.concat(chunks)));
      request.on("error", () => resolve(Buffer.concat(chunks)));
    });
  const send = (response: ServerResponse, status: number, body: unknown) => {
    if (response.destroyed) return;
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  const server: Server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://fake");
    const route = `${request.method} ${url.pathname}`;
    if (route === "GET /auth/v1/user") return send(response, 200, { id: USER, aud: "authenticated", role: "authenticated", email: "admin@users.pilla.invalid" });
    if (route === "GET /rest/v1/user_roles") return send(response, 200, [{ role_code: "admin" }]);
    if (route === "GET /rest/v1/expert_assignments") return send(response, 200, []);
    if (request.method === "POST" && url.pathname.startsWith("/storage/v1/object/observation-media/")) {
      const body = await readBody(request);
      fake.uploads.push(`${url.pathname.replace("/storage/v1/object/observation-media/", "")}:${body.length}`);
      release();
      // Storage sekin javob beradi: mijoz shu paytda uziladi (fayl serverga to'liq yetib bo'lgan).
      await new Promise((resolve) => setTimeout(resolve, STORAGE_DELAY_MS));
      return send(response, 200, { Key: url.pathname });
    }
    if (route === "POST /rest/v1/rpc/po_attach_lesson_media") {
      await readBody(request);
      fake.attachCalls += 1;
      return send(response, 200, null);
    }
    if (route === "DELETE /storage/v1/object/observation-media") {
      const body = JSON.parse((await readBody(request)).toString() || "{}") as { prefixes?: string[] };
      fake.removed.push(...(body.prefixes ?? []));
      return send(response, 200, []);
    }
    await readBody(request);
    return send(response, 404, { message: `soxta serverda yo'q: ${route}` });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  fake.url = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  fake.stop = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return fake;
}

describe("P moduli: bekor qilingan video yuklash darsga biriktirilmaydi (veb-server)", () => {
  let fake: Fake;
  let server: NextServer;

  beforeAll(async () => {
    fake = await startFake();
    server = await startNext({
      SUPABASE_URL: fake.url,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789",
      SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789",
    });
  });

  afterAll(async () => {
    await server?.stop();
    await fake?.stop();
  });

  /** Videoni yuboradi; `abortAfterStorage` bo'lsa, Storage tanani to'liq olgach (javobdan oldin) mijoz uziladi. */
  function upload(abortAfterStorage: boolean): Promise<number | "aborted"> {
    return new Promise((resolve, reject) => {
      const target = new URL(`/api/observation/manage/lessons/${LESSON}/media?kind=video`, server.url);
      const request = httpRequest(target, {
        method: "POST",
        headers: { "Content-Type": "video/mp4", "Content-Length": String(VIDEO.length), "x-duration-seconds": "6", Origin: server.url, Cookie: sessionCookie() },
      });
      request.on("response", (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      request.on("error", (error) => (abortAfterStorage ? resolve("aborted") : reject(error)));
      request.end(VIDEO);
      if (abortAfterStorage) void fake.storageBodyReceived.then(() => request.destroy());
    });
  }

  it("nazorat: uzilishsiz yuklash darsga biriktiriladi (sinov muhiti to'g'ri ishlaydi)", async () => {
    fake.resetStorageSignal();
    expect(await upload(false)).toBe(200);
    expect(fake.attachCalls).toBe(1);
    expect(fake.uploads.at(-1)).toMatch(new RegExp(`^lessons/${LESSON}/video-[0-9a-f-]{36}\\.mp4:${VIDEO.length}$`));
  });

  it("fayl Storage'ga yetgach mijoz uzildi — biriktirilmaydi, Storage'dagi nusxa o'chiriladi", async () => {
    fake.resetStorageSignal();
    const attachBefore = fake.attachCalls;
    const removedBefore = fake.removed.length;
    expect(await upload(true)).toBe("aborted");
    // Server Storage javobini (yoki uzilishni) qayta ishlashiga vaqt.
    await expect.poll(() => fake.removed.length, { timeout: STORAGE_DELAY_MS + 5_000 }).toBeGreaterThan(removedBefore);
    await new Promise((resolve) => setTimeout(resolve, STORAGE_DELAY_MS));
    expect(fake.attachCalls).toBe(attachBefore);
    const uploaded = fake.uploads.at(-1)!.split(":")[0]!;
    expect(fake.removed).toContain(uploaded);
  });
});
