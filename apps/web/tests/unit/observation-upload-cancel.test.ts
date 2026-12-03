import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * P moduli, media yuklash: Admin «Bekor qilish» bosganda yoki aloqa uzilganda (so'rov signali) Storage'ga yuklash to'xtaydi
 * va natija `aborted` — route faylni darsga biriktirmaydi. Aks holda bekor qilingan, lekin serverga yetib bo'lgan yuklash
 * keyinroq tugab, undan keyin yuklangan yangi videoning o'rnini egallashi mumkin edi (brauzer testida kuzatilgan).
 */
let uploadObject: typeof import("@/lib/observation/storage").uploadObject;
const session = { auth: { getSession: async () => ({ data: { session: { access_token: "namuna-token" } } }) } } as never;
const body = () => new ReadableStream<Uint8Array>({ start: (controller) => controller.enqueue(new Uint8Array([0, 0, 0, 24])) });

beforeAll(async () => {
  vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:59999");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_namuna_kalit_0123456789");
  ({ uploadObject } = await import("@/lib/observation/storage"));
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("P moduli: yuklashni bekor qilish (so'rov signali)", () => {
  it("signal allaqachon bekor qilingan — Storage'ga so'rov yuborilmaydi, natija `aborted`", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const controller = new AbortController();
    controller.abort();
    expect(await uploadObject(session, "lessons/x/video-1.mp4", body(), "video/mp4", 4, controller.signal)).toBe("aborted");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("yuklash davomida bekor qilindi — signal Storage so'roviga uzatiladi, natija `aborted`, xato jurnali yo'q", async () => {
    const controller = new AbortController();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let received: AbortSignal | undefined;
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
      received = init.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        controller.abort();
      });
    });
    expect(await uploadObject(session, "lessons/x/video-2.mp4", body(), "video/mp4", 4, controller.signal)).toBe("aborted");
    expect(received).toBe(controller.signal);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("signal berilmagan yoki bekor qilinmagan — avvalgidek (`ok` / `failed`)", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
    expect(await uploadObject(session, "lessons/x/video-3.mp4", body(), "video/mp4", 4)).toBe("ok");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    expect(await uploadObject(session, "lessons/x/video-4.mp4", body(), "video/mp4", 4, new AbortController().signal)).toBe("failed");
    log.mockRestore();
  });
});
