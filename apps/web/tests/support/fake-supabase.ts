import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Supabase REST API o'rnini bosuvchi kichik HTTP server: faqat salomatlik funksiyasi chaqiruvini
 * (`POST /rest/v1/rpc/health`) biladi. Testlar baza "ishlayotgan" va "ishlamayotgan" holatlarini
 * Docker'siz yaratishi uchun.
 */
export type FakeMode = "ok" | "error" | "wrong" | "slow";

export interface FakeSupabase {
  url: string;
  /** Kelgan so'rovlar: usul, manzil va `apikey` sarlavhasi. */
  requests: { method: string; path: string; apikey: string | undefined }[];
  setMode(mode: FakeMode): void;
  /** Serverni to'xtatadi: shundan keyin ulanish rad etiladi (baza "ishlamayapti"). */
  stop(): Promise<void>;
}

export async function startFakeSupabase(port = 0): Promise<FakeSupabase> {
  let mode: FakeMode = "ok";
  const requests: FakeSupabase["requests"] = [];

  const server: Server = createServer((request, response) => {
    requests.push({
      method: request.method ?? "",
      path: request.url ?? "",
      apikey: request.headers.apikey as string | undefined,
    });
    request.resume();
    if (request.method !== "POST" || request.url !== "/rest/v1/rpc/health") {
      response.writeHead(404, { "Content-Type": "application/json" }).end('{"message":"not found"}');
      return;
    }
    if (mode === "slow") return; // javob berilmaydi: so'rov vaqt chegarasiga yetadi
    if (mode === "error") {
      response
        .writeHead(500, { "Content-Type": "application/json" })
        .end('{"code":"XX000","message":"connection to server at 10.0.0.5 failed"}');
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json" }).end(mode === "ok" ? '"ok"' : '"nope"');
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    setMode: (next) => {
      mode = next;
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
