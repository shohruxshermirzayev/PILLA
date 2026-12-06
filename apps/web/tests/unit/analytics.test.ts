import { describe, expect, it } from "vitest";
import { csvCell, parseQuery, querySearch, rpcFilters, shiftDate, tashkentToday, toCsv, topShares } from "@/lib/analytics/shared";
import { buildXlsx, crc32 } from "@/lib/analytics/xlsx";

const TODAY = "2026-12-06";

describe("Analitika so'rovi (URL parametrlari)", () => {
  it("standart davr — so'nggi 30 kun, bo'lak avtomatik, filtrsiz", () => {
    expect(parseQuery({}, TODAY)).toEqual({ preset: "30d", from: "2026-11-07", to: TODAY, bucket: null, filters: {} });
  });

  it("tayyor davrlar bugundan orqaga sanaladi, «butun davr» boshlanishni bazaga qoldiradi", () => {
    expect(parseQuery({ period: "7d" }, TODAY).from).toBe("2026-11-30");
    expect(parseQuery({ period: "365d" }, TODAY).from).toBe("2025-12-07");
    expect(parseQuery({ period: "all" }, TODAY)).toMatchObject({ preset: "all", from: null, to: TODAY });
  });

  it("o'z davri: to'g'ri sanalar qabul qilinadi, noto'g'risi 30 kunga qaytadi", () => {
    expect(parseQuery({ period: "custom", from: "2026-01-01", to: "2026-03-31" }, TODAY)).toMatchObject({ preset: "custom", from: "2026-01-01", to: "2026-03-31" });
    // Boshlanish tugashdan keyin, kelajak sanasi, noto'g'ri format, 10 yildan uzun davr.
    for (const bad of [
      { from: "2026-03-01", to: "2026-01-01" },
      { from: "2026-12-01", to: "2026-12-31" },
      { from: "2026-1-1", to: "2026-02-01" },
      { from: "2010-01-01", to: "2026-01-01" },
    ]) {
      expect(parseQuery({ period: "custom", ...bad }, TODAY)).toMatchObject({ preset: "30d", from: "2026-11-07", to: TODAY });
    }
  });

  it("filtrlar: faqat ruxsat etilgan qiymatlar, matn kesiladi, noma'lum kalit e'tiborsiz", () => {
    const q = parseQuery(
      new URLSearchParams({
        bucket: "week",
        institution: "6F1C2D3E-4A5B-4C6D-8E7F-901234567890",
        faculty: "  Filologiya  ",
        course: "3",
        studyForm: "full_time",
        module: "linguistics",
        group: "x".repeat(500),
        unknown: "1",
      }),
      TODAY,
    );
    expect(q.bucket).toBe("week");
    expect(q.filters).toMatchObject({ institution: "6f1c2d3e-4a5b-4c6d-8e7f-901234567890", faculty: "Filologiya", course: 3, studyForm: "full_time", module: "linguistics" });
    expect(q.filters.group!.length).toBeLessThan(500);
    expect(q.filters).not.toHaveProperty("unknown");

    const rejected = parseQuery({ bucket: "hour", institution: "not-a-uuid", course: "9", studyForm: "night", module: "chat" }, TODAY);
    expect(rejected.bucket).toBeNull();
    expect(rejected.filters).toEqual({});
  });

  it("tanlov URL orqali aynan qayta tiklanadi (sahifa, taqdimot, hisobot va eksport bir xil)", () => {
    const original = parseQuery({ period: "custom", from: "2026-02-01", to: "2026-05-31", bucket: "month", faculty: "Tarix", course: "2", studyForm: "evening", module: "practice" }, TODAY);
    const restored = parseQuery(new URLSearchParams(querySearch(original)), TODAY);
    expect(restored).toEqual(original);
    expect(rpcFilters(original.filters)).toEqual({ faculty: "Tarix", course: 2, study_form: "evening", module: "practice" });
  });

  it("sana yordamchilari: Toshkent kuni (UTC+5) va kun siljitish", () => {
    expect(tashkentToday(new Date("2026-12-05T19:30:00Z"))).toBe("2026-12-06");
    expect(tashkentToday(new Date("2026-12-05T18:59:00Z"))).toBe("2026-12-05");
    expect(shiftDate("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("taqsimotda kichik guruhlar «Boshqalar»ga yig'iladi, jami saqlanadi", () => {
    const items = [5, 4, 3, 2, 1].map((n, i) => ({ label: `g${i}`, n }));
    const top = topShares(items, 3, "Boshqalar");
    // Ko'pi bilan 3 qator: 2 ta eng katta guruh + «Boshqalar» (3 + 2 + 1).
    expect(top).toEqual([{ label: "g0", n: 5 }, { label: "g1", n: 4 }, { label: "Boshqalar", n: 6 }]);
    expect(top.reduce((sum, s) => sum + s.n, 0)).toBe(15);
    expect(topShares(items, 5, "Boshqalar")).toEqual(items);
  });
});

describe("CSV eksport", () => {
  it("formula sifatida o'qiladigan matn zararsizlantiriladi, qo'shtirnoq ikkilanadi", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    for (const lead of ["+", "-", "@", "\t"]) expect(csvCell(`${lead}1`).startsWith(`"'`)).toBe(true);
    expect(csvCell(-5)).toBe('"-5"');
    expect(csvCell("Filologiya")).toBe('"Filologiya"');
  });

  it("bir nechta jadval: BOM, CRLF, bo'limlar orasida bo'sh qator", () => {
    const csv = toCsv([
      { name: "Umumiy", rows: [["Ko'rsatkich", "Qiymat"], ["Jami", 12]] },
      { name: "Modullar", rows: [["L-1", 3]] },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split("\r\n")).toEqual(['"Umumiy"', '"Ko\'rsatkich","Qiymat"', '"Jami","12"', "", '"Modullar"', '"L-1","3"', ""]);
  });
});

/** ZIP (STORED) ichidagi fayllarni o'qiydi: nom, CRC va mazmun. */
function unzip(bytes: Uint8Array): Map<string, { crc: number; data: Uint8Array }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = new Map<string, { crc: number; data: Uint8Array }>();
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    expect(view.getUint16(offset + 8, true)).toBe(0); // STORED
    const crc = view.getUint32(offset + 14, true);
    const size = view.getUint32(offset + 18, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extra = view.getUint16(offset + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
    const start = offset + 30 + nameLength + extra;
    files.set(name, { crc, data: bytes.subarray(start, start + size) });
    offset = start + size;
  }
  expect(view.getUint32(offset, true)).toBe(0x02014b50); // markaziy katalog
  return files;
}

describe("Excel (XLSX) eksport", () => {
  it("CRC-32 standart nazorat qiymati", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });

  it("to'g'ri tuzilma: har varaq alohida, CRC mos, matn XML uchun xavfsiz, sonlar son sifatida", () => {
    const xlsx = buildXlsx([
      { name: "Umumiy", rows: [["Ko'rsatkich", "Qiymat"], ["<b>&\"", 42]] },
      { name: "Bo'laklar/[1]", rows: [["Boshlanish"], ["2026-12-01"]] },
    ]);
    const files = unzip(xlsx);
    for (const name of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) {
      expect(files.has(name), name).toBe(true);
    }
    for (const [name, file] of files) expect(crc32(file.data), name).toBe(file.crc);

    const text = (name: string) => new TextDecoder().decode(files.get(name)!.data);
    const sheet1 = text("xl/worksheets/sheet1.xml");
    expect(sheet1).toContain("&lt;b&gt;&amp;&quot;");
    expect(sheet1).not.toContain("<b>");
    expect(sheet1).toMatch(/<c r="B2"[^>]*><v>42<\/v><\/c>/);
    // Varaq nomida Excel taqiqlagan belgilar ([ ] / \ ? * :) bo'lmaydi.
    expect(text("xl/workbook.xml")).not.toMatch(/name="[^"]*[[\]/\\?*:][^"]*"/);
  });
});
