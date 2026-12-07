import { connect } from "node:net";

/**
 * Antivirus tekshiruvi: ClamAV (`clamd`) bilan INSTREAM protokoli orqali (docs/deploy/UPLOAD-SECURITY.md).
 *
 * Sozlama: `CLAMAV_HOST` (masalan `clamav` — compose'dagi `antivirus` profili), `CLAMAV_PORT` (standart 3310).
 * `CLAMAV_HOST` berilmasa tekshiruv o'chiq (`"skipped"`). Berilgan, lekin xizmat javob bermasa — `"unavailable"`:
 * yuklash rad etiladi (antivirus yoqilgan serverda tekshirilmagan fayl jim o'tib ketmasligi kerak).
 *
 * Fayl mazmuni, nomi va foydalanuvchi jurnalga yozilmaydi — faqat natija turi.
 */
export type ScanResult = "clean" | "infected" | "unavailable" | "skipped";

export interface ClamConfig {
  host: string;
  port: number;
  timeoutMs: number;
}

export function clamConfig(env: Record<string, string | undefined> = process.env): ClamConfig | null {
  const host = env.CLAMAV_HOST?.trim();
  if (!host) return null;
  const port = Number(env.CLAMAV_PORT?.trim() || "3310");
  if (!Number.isInteger(port) || port < 1 || port > 65_535) return null;
  return { host, port, timeoutMs: 60_000 };
}

/** clamd'ga bir bo'lakda yuboriladigan eng katta hajm (protokol: 4 baytli uzunlik + ma'lumot). */
const CHUNK = 64 * 1024;

/**
 * Baytlarni clamd'ga yuboradi. Javob: `stream: OK` → `"clean"`, `stream: <nom> FOUND` → `"infected"`,
 * boshqasi (`INSTREAM size limit exceeded`, ulanish xatosi, vaqt tugashi) → `"unavailable"`.
 */
export function scanBytes(bytes: Uint8Array, config: ClamConfig | null = clamConfig()): Promise<ScanResult> {
  if (!config) return Promise.resolve("skipped");
  return new Promise((resolve) => {
    let reply = "";
    let settled = false;
    const finish = (result: ScanResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    const socket = connect({ host: config.host, port: config.port });
    socket.setTimeout(config.timeoutMs, () => finish("unavailable"));
    socket.on("error", () => finish("unavailable"));
    socket.on("data", (data) => {
      reply += data.toString("utf8");
      if (reply.includes("\0")) finish(parseReply(reply));
    });
    socket.on("end", () => finish(parseReply(reply)));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      for (let offset = 0; offset < bytes.byteLength; offset += CHUNK) {
        const chunk = bytes.subarray(offset, Math.min(offset + CHUNK, bytes.byteLength));
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.byteLength, 0);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4)); // tugadi
    });
  });
}

export function parseReply(reply: string): ScanResult {
  const text = reply.replace(/\0/g, "").trim();
  if (/^stream: OK$/.test(text)) return "clean";
  if (/^stream: .+ FOUND$/.test(text)) return "infected";
  return "unavailable";
}
