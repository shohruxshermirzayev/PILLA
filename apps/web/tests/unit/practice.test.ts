import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import uz from "../../messages/uz.json";
import {
  assessmentPercent,
  cleanFileName,
  csvCell,
  extensionForMime,
  FILE_TYPES,
  isCrossSiteRequest,
  isIsoDate,
  isModuleSource,
  isUuid,
  mapDatabaseError,
  MODULE_SOURCES,
  mimeForFileName,
  PERIOD_TRANSITIONS,
  pickText,
  type PracticeError,
  type RubricCriterion,
} from "@/lib/practice/shared";
import { inspectUpload, signatureMatches } from "@/lib/practice/storage";

/** A — Amaliyot moduli: umumiy qoidalar bazadagi bilan bir xil, fayl tekshiruvi, CSV himoyasi, xato kodlari. */
const MIGRATION = readFileSync(new URL("../../../../supabase/migrations/20261206100000_practice_portfolio.sql", import.meta.url), "utf8");

const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46];
const MP4 = [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32];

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

describe("A: ro'yxatlar bazadagi bilan bir xil", () => {
  it("fayl turlari — pp_mime_for_ext bilan aynan teng (mp4 bilan)", () => {
    const body = /function private\.pp_mime_for_ext[\s\S]*?case p_ext([\s\S]*?)end/.exec(MIGRATION)![1]!;
    const pairs = Object.fromEntries([...body.matchAll(/when '([a-z0-9]+)' then '([^']+)'/g)].map((match) => [match[1], match[2]]));
    expect(pairs).toEqual(FILE_TYPES);
  });

  it("davr holati o'tishlari — pp_set_period_status bilan bir xil", () => {
    const body = /function public\.pp_set_period_status[\s\S]*?if not \(([\s\S]*?)\) then/.exec(MIGRATION)![1]!;
    const pairs = new Set<string>();
    for (const match of body.matchAll(/v_old = '([a-z]+)' and p_status (?:= '([a-z]+)'|in \(([^)]*)\))/g)) {
      const targets = match[2] ? [match[2]] : [...match[3]!.matchAll(/'([a-z]+)'/g)].map((m) => m[1]!);
      for (const target of targets) pairs.add(`${match[1]}>${target}`);
    }
    const ours = new Set(Object.entries(PERIOD_TRANSITIONS).flatMap(([from, list]) => list.map((to) => `${from}>${to}`)));
    expect(ours).toEqual(pairs);
  });

  it("portfolio manba modullari — bazadagi ro'yxat bilan bir xil", () => {
    const list = /module_code in \(([^)]*)\)/.exec(MIGRATION)![1]!;
    expect([...MODULE_SOURCES]).toEqual([...list.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]));
    expect(isModuleSource("project_learning")).toBe(true);
    expect(isModuleSource("practice_portfolio")).toBe(false);
    expect(isModuleSource(null)).toBe(false);
  });

  it("bazadagi har bir hodisa turining tarjimasi bor", () => {
    const events = new Set([...MIGRATION.matchAll(/insert into public\.pp_events[\s\S]*?values \([^;]*?'([a-z_]+)'/g)].map((match) => match[1]!));
    for (const match of MIGRATION.matchAll(/private\.pp_log\([^;]*?'([a-z_]+)'/g)) events.add(match[1]!);
    expect(events.size).toBeGreaterThan(5);
    for (const event of events) expect(Object.keys(uz.Practice.events)).toContain(event);
  });

  it("9 mezonli boshlang'ich to'plam: vaznlar yig'indisi 100", () => {
    const weights = [...MIGRATION.matchAll(/jsonb_build_object\('code', '([a-z_]+)', 'weight', (\d+)/g)].map((match) => Number(match[2]));
    expect(weights).toHaveLength(9);
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBe(100);
  });
});

describe("A: bazadagi xatolar → interfeys kodlari", () => {
  it("PL001 va ruxsat yo'qligi — topilmadi; PL003 — o'z ishi", () => {
    expect(mapDatabaseError("PL001")).toBe("notFound");
    expect(mapDatabaseError("42501")).toBe("notFound");
    expect(mapDatabaseError("PL003")).toBe("own");
  });

  it("PL002 hintlari: revision → stale; ma'lumlari o'zi; noma'lum — invalidState", () => {
    expect(mapDatabaseError("PL002", "revision")).toBe("stale");
    for (const hint of ["status", "period", "task", "quota", "uploads", "video", "attached", "portfolio", "report", "rate", "attempts", "hidden", "duplicate"]) {
      expect(mapDatabaseError("PL002", hint)).toBe(hint);
    }
    expect(mapDatabaseError("PL002", "something")).toBe("invalidState");
    expect(mapDatabaseError("PL002", null)).toBe("invalidState");
  });

  it("migratsiyadagi har bir PL002 hinti ma'lum (entryDate — sana takrori → invalidState)", () => {
    const hints = new Set([...MIGRATION.matchAll(/errcode = 'PL002', hint = '([A-Za-z]+)'/g)].map((match) => match[1]!));
    expect(hints.size).toBeGreaterThan(5);
    for (const hint of hints) {
      const mapped = mapDatabaseError("PL002", hint);
      if (hint === "entryDate") expect(mapped).toBe("invalidState");
      else expect(mapped, hint).not.toBe("invalidState");
    }
  });

  it("22023: incomplete alohida, qolgani invalid; boshqa kodlar — failed", () => {
    expect(mapDatabaseError("22023", "incomplete")).toBe("incomplete");
    expect(mapDatabaseError("22023", "title")).toBe("invalid");
    expect(mapDatabaseError("23505")).toBe("invalid");
    expect(mapDatabaseError("XX000")).toBe("failed");
    expect(mapDatabaseError(undefined)).toBe("failed");
  });

  it("har bir interfeys xato kodining tarjimasi bor", () => {
    const codes: PracticeError[] = [
      "notFound", "invalidState", "stale", "invalid", "own", "failed", "signedOut", "rateLimited", "duplicate", "status", "period",
      "task", "incomplete", "quota", "uploads", "video", "attached", "portfolio", "report", "rate", "attempts", "hidden", "transition",
    ];
    for (const code of codes) expect(Object.keys(uz.Practice.errors)).toContain(code);
  });

  it("22023 hintlarining maydon nomi tarjimasi bor (xato matnida maydon ko'rsatiladi)", () => {
    const hints = new Set([...MIGRATION.matchAll(/errcode = '22023', hint = '([A-Za-z]+)'/g)].map((match) => match[1]!));
    const skip = new Set(["incomplete", "direction", "decision", "maxFile", "maxVideo", "maxFiles", "meta", "group", "type"]);
    const missing = [...hints].filter((hint) => !skip.has(hint) && !(hint in uz.Practice.fields));
    expect(missing).toEqual([]);
  });
});

describe("A: baholash foizi (pp_assessment_percent bilan bir xil)", () => {
  const criteria: RubricCriterion[] = [
    { code: "a", weight: 60, title: { uz: "A" }, levels: [] },
    { code: "b", weight: 40, title: { uz: "B" }, levels: [] },
  ];

  it("Σ vazn × ball / 4, ikki xona", () => {
    expect(assessmentPercent(criteria, { a: 4, b: 4 })).toBe(100);
    expect(assessmentPercent(criteria, { a: 3, b: 2 })).toBe(65);
    expect(assessmentPercent(criteria, { a: 1, b: 1 })).toBe(25);
    expect(assessmentPercent([{ ...criteria[0]!, weight: 33 }, { ...criteria[1]!, weight: 67 }], { a: 3, b: 1 })).toBe(41.5);
  });

  it("biror mezon baholanmagan bo'lsa — null (rasmiy natija yo'q)", () => {
    expect(assessmentPercent(criteria, { a: 4 })).toBeNull();
  });
});

describe("A: fayl tekshiruvi", () => {
  it("imzo: PDF, Office (ZIP), PNG, JPEG, MP4 (ftyp 4–7 baytda)", () => {
    expect(signatureMatches("pdf", new Uint8Array(PDF))).toBe(true);
    expect(signatureMatches("docx", new Uint8Array(ZIP))).toBe(true);
    expect(signatureMatches("pptx", new Uint8Array(ZIP))).toBe(true);
    expect(signatureMatches("png", new Uint8Array(PNG))).toBe(true);
    expect(signatureMatches("jpg", new Uint8Array(JPG))).toBe(true);
    expect(signatureMatches("mp4", new Uint8Array(MP4))).toBe(true);
    expect(signatureMatches("mp4", new Uint8Array([0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]))).toBe(false);
    expect(signatureMatches("pdf", new TextEncoder().encode("<html><script>"))).toBe(false);
    expect(signatureMatches("png", new Uint8Array(JPG))).toBe(false);
  });

  it("to'g'ri fayl o'zgarishsiz o'tadi; SHA-256 server tomonida (bo'lak chegarasidan qat'i nazar)", async () => {
    const bytes = [...PDF, ...new Array(40).fill(0x41)];
    const { out, digest } = await run("pdf", [bytes.slice(0, 3), bytes.slice(3, 11), bytes.slice(11)], bytes.length);
    expect(out).toEqual(bytes);
    expect(digest).toBe(createHash("sha256").update(new Uint8Array(bytes)).digest("hex"));
  });

  it("noto'g'ri imzo, e'londan katta yoki kichik tana — rad etiladi", async () => {
    await expect(run("png", [PDF], PDF.length)).rejects.toThrow();
    await expect(run("pdf", [[...PDF, 1, 2]], PDF.length)).rejects.toThrow();
    await expect(run("pdf", [PDF], PDF.length + 5)).rejects.toThrow();
    await expect(run("mp4", [PDF.slice(0, 4)], 4)).rejects.toThrow();
  });

  it("MIME va nom: .jpeg → jpg, noma'lum tur — null, nom tozalanadi va kengaytma saqlanadi", () => {
    expect(mimeForFileName("Rasm.JPEG")).toBe("image/jpeg");
    expect(mimeForFileName("dars.mp4")).toBe("video/mp4");
    expect(mimeForFileName("skript.html")).toBeNull();
    expect(extensionForMime("video/mp4")).toBe("mp4");
    expect(extensionForMime("text/html")).toBeNull();
    expect(cleanFileName("../yo'l\\nomi\u0000.pdf")).toBe(".._yo'l_nomi.pdf");
    expect(cleanFileName("   ")).toBeNull();
    const long = cleanFileName(`${"a".repeat(300)}.pdf`)!;
    expect(long).toHaveLength(200);
    expect(long.endsWith(".pdf")).toBe(true);
  });
});

describe("A: CSV va yordamchilar", () => {
  it("CSV katakchasi formula in'ektsiyasidan himoyalangan", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+998")).toBe(`"'+998"`);
    expect(csvCell("-1")).toBe(`"'-1"`);
    expect(csvCell("@cmd")).toBe(`"'@cmd"`);
    expect(csvCell("Oddiy matn")).toBe(`"Oddiy matn"`);
    expect(csvCell(null)).toBe(`""`);
    expect(csvCell(42)).toBe(`"42"`);
  });

  it("matn tanlash: o'z tili, bo'lmasa uz; kirill — lotindan o'giriladi", () => {
    expect(pickText({ uz: "Reja", ru: "План" }, "ru")).toBe("План");
    expect(pickText({ uz: "Reja" }, "en")).toBe("Reja");
    expect(pickText({ uz: "Reja" }, "uz-Cyrl")).toBe("Режа");
    expect(pickText(null, "uz")).toBe("");
  });

  it("audit yozadigan GET boshqa saytdan ochilmaydi (Sec-Fetch-Site)", () => {
    expect(isCrossSiteRequest(new Headers({ "sec-fetch-site": "cross-site" }))).toBe(true);
    for (const value of ["same-origin", "same-site", "none"]) expect(isCrossSiteRequest(new Headers({ "sec-fetch-site": value }))).toBe(false);
    expect(isCrossSiteRequest(new Headers())).toBe(false);
  });

  it("UUID va sana tekshiruvi", () => {
    expect(isUuid("00000000-0000-0000-0000-000000000000")).toBe(true);
    expect(isUuid("1; drop table")).toBe(false);
    expect(isIsoDate("2026-12-05")).toBe(true);
    expect(isIsoDate("2026-13-45")).toBe(false);
    expect(isIsoDate("05.12.2026")).toBe(false);
  });
});
