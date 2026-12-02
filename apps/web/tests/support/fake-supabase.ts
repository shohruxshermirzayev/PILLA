import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * Supabase REST API o'rnini bosuvchi kichik HTTP server. Testlar baza "ishlayotgan" va "ishlamayotgan"
 * holatlarini Docker'siz yaratishi uchun. Biladigan chaqiruvlari:
 *   - `POST /rest/v1/rpc/health` — salomatlik funksiyasi (`setMode` bilan boshqariladi);
 *   - `POST /rest/v1/rpc/username_available` — `takenUsernames` ro'yxatiga qarab javob beradi;
 *   - `POST /rest/v1/rpc/rate_limit_hit` — xotiradagi hisoblagich (bazadagi funksiya kabi);
 *   - `POST /rest/v1/rpc/published_portfolio_achievements` — `portfolio` ro'yxati (ochiq portfolio sahifasi).
 * Haqiqiy Supabase bilan xuddi shu yo'llar `tests/integration` va CI'da sinaladi.
 */
export type FakeMode = "ok" | "error" | "wrong" | "slow";

export interface FakeSupabase {
  url: string;
  /** Kelgan so'rovlar: usul, manzil, `apikey` sarlavhasi va (funksiya chaqiruvlarida) yuborilgan qiymatlar. */
  requests: { method: string; path: string; apikey: string | undefined; body?: Record<string, unknown> }[];
  /** Band deb javob beriladigan username'lar. */
  takenUsernames: Set<string>;
  /** Ochiq portfolio ro'yxati (bazadagi funksiya qaytaradigan qatorlar ko'rinishida). */
  portfolio: Record<string, unknown>[];
  setMode(mode: FakeMode): void;
  /** Ko'rsatilgan funksiya bundan keyin ichki xato qaytaradi (yoki yana ishlaydi). */
  setFunctionFailing(name: string, failing: boolean): void;
  /** Serverni to'xtatadi: shundan keyin ulanish rad etiladi (baza "ishlamayapti"). */
  stop(): Promise<void>;
}

const readJson = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
};

export async function startFakeSupabase(port = 0): Promise<FakeSupabase> {
  let mode: FakeMode = "ok";
  const requests: FakeSupabase["requests"] = [];
  const takenUsernames = new Set<string>();
  const portfolio: Record<string, unknown>[] = [];
  const failing = new Set<string>();
  const counters = new Map<string, number>();

  const server: Server = createServer((request, response) => {
    const entry: FakeSupabase["requests"][number] = {
      method: request.method ?? "",
      path: request.url ?? "",
      apikey: request.headers.apikey as string | undefined,
    };
    requests.push(entry);
    const json = (status: number, body: unknown) =>
      response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

    const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(request.url ?? "")?.[1];
    if (request.method !== "POST" || !rpc) {
      request.resume();
      json(404, { message: "not found" });
      return;
    }

    if (rpc === "health") {
      request.resume();
      if (mode === "slow") return; // javob berilmaydi: so'rov vaqt chegarasiga yetadi
      if (mode === "error") return void json(500, { code: "XX000", message: "connection to server at 10.0.0.5 failed" });
      return void json(200, mode === "ok" ? "ok" : "nope");
    }

    void readJson(request).then((body) => {
      entry.body = body;
      if (failing.has(rpc)) return void json(500, { code: "XX000", message: "connection to server at 10.0.0.5 failed" });
      if (rpc === "username_available") return void json(200, !takenUsernames.has(String(body.p_username)));
      if (rpc === "published_portfolio_achievements") return void json(200, portfolio);
      if (rpc === "rate_limit_hit") {
        const key = `${String(body.p_key)}|${String(body.p_window_seconds)}`;
        const next = (counters.get(key) ?? 0) + Number(body.p_cost ?? 1);
        counters.set(key, next);
        return void json(200, next);
      }
      json(404, { code: "PGRST202", message: "function not found" });
    });
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    takenUsernames,
    portfolio,
    setMode: (next) => {
      mode = next;
    },
    setFunctionFailing: (name, value) => {
      if (value) failing.add(name);
      else failing.delete(name);
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
