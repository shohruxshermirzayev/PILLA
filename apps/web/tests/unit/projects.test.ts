import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanFileName,
  extensionForMime,
  FILE_TYPES,
  formatUzs,
  isIdempotencyKey,
  isKind,
  isUuid,
  KINDS,
  mapDatabaseError,
  mimeForFileName,
} from "@/lib/projects/shared";
import { inspectUpload, signatureMatches } from "@/lib/projects/storage";

/** L-2 — Loyihalar moduli: umumiy qoidalar, fayl tekshiruvi va to'lov sinov qulfi. */
const MIGRATION = readFileSync(new URL("../../../../supabase/migrations/20261205130000_project_learning.sql", import.meta.url), "utf8");

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46];

async function run(ext: Parameters<typeof inspectUpload>[0], chunks: number[][], declared: number) {
  const { stream, digest } = inspectUpload(ext, declared);
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new Uint8Array(chunk));
      controller.close();
    },
  });
  const out: number[] = [];
  const reader = source.pipeThrough(stream).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    out.push(...value);
  }
  return { out, digest: digest() };
}

describe("L-2: ro'yxatlar bazadagi bilan bir xil", () => {
  it("yo'nalishlar — migratsiyadagi pj_kinds bilan aynan teng (tartib bilan)", () => {
    const body = /function private\.pj_kinds\(\)[\s\S]*?array\[([\s\S]*?)\]/.exec(MIGRATION)![1]!;
    expect([...KINDS]).toEqual([...body.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]));
  });

  it("fayl turlari — pj_mime_for_ext bilan aynan teng", () => {
    const body = /function private\.pj_mime_for_ext[\s\S]*?case p_ext([\s\S]*?)end;/.exec(MIGRATION)![1]!;
    const pairs = Object.fromEntries([...body.matchAll(/when '([a-z]+)' then '([^']+)'/g)].map((match) => [match[1], match[2]]));
    expect(pairs).toEqual(FILE_TYPES);
  });

  it("isKind faqat ro'yxatdagi qiymatni qabul qiladi", () => {
    expect(isKind("e_module")).toBe(true);
    expect(isKind("E_MODULE")).toBe(false);
    expect(isKind(undefined)).toBe(false);
  });
});

describe("L-2: fayl nomi va turi", () => {
  it("MIME fayl nomidan; .jpeg → image/jpeg; boshqa tur — null", () => {
    expect(mimeForFileName("Hisobot.PDF")).toBe("application/pdf");
    expect(mimeForFileName("rasm.jpeg")).toBe("image/jpeg");
    expect(mimeForFileName("rasm.jpg")).toBe("image/jpeg");
    expect(mimeForFileName("skript.exe")).toBeNull();
    expect(mimeForFileName("sahifa.html")).toBeNull();
    expect(mimeForFileName("nomsiz")).toBeNull();
  });

  it("kengaytma MIME'dan; noma'lum MIME — null", () => {
    expect(extensionForMime("application/pdf")).toBe("pdf");
    expect(extensionForMime("image/jpeg")).toBe("jpg");
    expect(extensionForMime("text/html")).toBeNull();
  });

  it("fayl nomi: yo'l va boshqaruv belgilari olib tashlanadi, uzun nom oxiri saqlanadi", () => {
    expect(cleanFileName("../../etc/passwd")).toBe(".._.._etc_passwd");
    expect(cleanFileName("a\\b\u0000c\u001f.pdf")).toBe("a_bc.pdf");
    expect(cleanFileName("   ")).toBeNull();
    const long = `${"x".repeat(300)}.pdf`;
    const cleaned = cleanFileName(long)!;
    expect(cleaned).toHaveLength(200);
    expect(cleaned.endsWith(".pdf")).toBe(true);
  });
});

describe("L-2: fayl imzosi va yuklash oqimi", () => {
  it("imzo turga mos kelishi shart (HTML'ni PDF deb yuklab bo'lmaydi)", () => {
    expect(signatureMatches("pdf", new Uint8Array(PDF))).toBe(true);
    expect(signatureMatches("docx", new Uint8Array(ZIP))).toBe(true);
    expect(signatureMatches("png", new Uint8Array(PNG))).toBe(true);
    expect(signatureMatches("jpg", new Uint8Array(JPG))).toBe(true);
    expect(signatureMatches("pdf", new TextEncoder().encode("<html><script>"))).toBe(false);
    expect(signatureMatches("png", new Uint8Array(JPG))).toBe(false);
    expect(signatureMatches("xlsx", new Uint8Array(PDF))).toBe(false);
  });

  it("to'g'ri fayl o'zgarishsiz o'tadi; xesh server tomonida hisoblanadi (bo'lak chegarasi muhim emas)", async () => {
    const bytes = [...PDF, 1, 2, 3, 4, 5];
    const { out, digest } = await run("pdf", [bytes.slice(0, 3), bytes.slice(3, 6), bytes.slice(6)], bytes.length);
    expect(out).toEqual(bytes);
    expect(digest).toBe(createHash("sha256").update(new Uint8Array(bytes)).digest("hex"));
  });

  it("noto'g'ri imzo — oqim to'xtaydi", async () => {
    await expect(run("pdf", [[...PNG, 1, 2]], 10)).rejects.toThrow(/signature/);
  });

  it("e'lon qilinganidan katta yoki kichik tana — oqim to'xtaydi", async () => {
    await expect(run("pdf", [[...PDF, 1, 2, 3]], 9)).rejects.toThrow(/larger/);
    await expect(run("pdf", [[...PDF, 1]], 20)).rejects.toThrow(/small/);
  });
});

describe("L-2: bazadagi xato → interfeys kodi", () => {
  it.each([
    ["PL001", null, "notFound"],
    ["42501", null, "notFound"],
    ["PL003", null, "own"],
    ["PL002", "revision", "stale"],
    ["PL002", "payment", "payment"],
    ["PL002", "owned", "owned"],
    ["PL002", "provider", "provider"],
    ["PL002", "noma'lum", "invalidState"],
    ["22023", "username", "username"],
    ["22023", "title", "invalid"],
    ["23514", null, "invalid"],
    ["XX000", null, "failed"],
    [undefined, null, "failed"],
  ] as const)("%s / %s → %s", (code, hint, expected) => {
    expect(mapDatabaseError(code, hint)).toBe(expected);
  });
});

describe("L-2: to'lov kaliti va narx", () => {
  it("takrorlanishdan himoya kaliti formati bazadagi bilan bir xil", () => {
    expect(isIdempotencyKey(crypto.randomUUID().replaceAll("-", ""))).toBe(true);
    expect(isIdempotencyKey("qisqa")).toBe(false);
    expect(isIdempotencyKey("a".repeat(65))).toBe(false);
    expect(isIdempotencyKey("abc def ghi jkl mno")).toBe(false);
    expect(MIGRATION).toContain("^[A-Za-z0-9_-]{16,64}$");
  });

  it("standart yuklab olish narxi 10 000 so'm (bazada)", () => {
    expect(MIGRATION).toMatch(/download_price_uzs integer not null default 10000/);
    expect(formatUzs(10000, "en").replace(/\D/g, "")).toBe("10000");
  });

  it("isUuid", () => {
    expect(isUuid(crypto.randomUUID())).toBe(true);
    expect(isUuid("1; drop table")).toBe(false);
  });
});

describe("L-2: sinov to'lovi qulfi (server)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function allowed(env: Record<string, string>) {
    vi.resetModules();
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_namuna_kalit_0123456789");
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    const { testPaymentsAllowed, activeProvider, paymentProviders } = await import("@/lib/projects/payments");
    return { allowed: testPaymentsAllowed(), active: activeProvider(), providers: paymentProviders() };
  }

  it("faqat PAYMENTS_TEST_MODE=on va lokal Supabase bo'lsa yoqiladi", async () => {
    expect((await allowed({ SUPABASE_URL: "http://127.0.0.1:55621", PAYMENTS_TEST_MODE: "on" })).allowed).toBe(true);
    expect((await allowed({ SUPABASE_URL: "http://localhost:54321", PAYMENTS_TEST_MODE: "on" })).allowed).toBe(true);
    expect((await allowed({ SUPABASE_URL: "http://127.0.0.1:55621", PAYMENTS_TEST_MODE: "off" })).allowed).toBe(false);
    expect((await allowed({ SUPABASE_URL: "http://127.0.0.1:55621", PAYMENTS_TEST_MODE: "" })).allowed).toBe(false);
    expect((await allowed({ SUPABASE_URL: "https://abcdefgh.supabase.co", PAYMENTS_TEST_MODE: "on" })).allowed).toBe(false);
  });

  it("Click va Payme ulanmagan: hech qachon faol provayder emas", async () => {
    const off = await allowed({ SUPABASE_URL: "https://abcdefgh.supabase.co", PAYMENTS_TEST_MODE: "on" });
    expect(off.active).toBeNull();
    expect(off.providers.filter((provider) => provider.configured)).toEqual([]);
    const local = await allowed({ SUPABASE_URL: "http://127.0.0.1:55621", PAYMENTS_TEST_MODE: "on" });
    expect(local.active).toEqual({ id: "test", configured: true, test: true });
  });
});
