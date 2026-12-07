import { createServer, type AddressInfo, type Server } from "node:net";
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { parseReply, scanBytes } from "@/lib/files/antivirus";
import { type PrepareUploadDeps, prepareUpload, streamOf } from "@/lib/files/image-metadata";
import { cleanOoxml } from "@/lib/files/ooxml-metadata";

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Sinov uchun oddiy ZIP yozuvchi (tozalovchidan mustaqil). `encrypted` — 0-bit bayrog'i. */
function zip(files: Record<string, string>, options: { encrypted?: boolean; store?: boolean } = {}): Uint8Array {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const plain = Buffer.from(text, "utf8");
    const data = options.store ? plain : deflateRawSync(plain);
    const method = options.store ? 0 : 8;
    const nameBytes = Buffer.from(name, "utf8");
    const flags = options.encrypted ? 1 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc32(plain), 14);
    local.writeUInt32LE(data.byteLength, 18);
    local.writeUInt32LE(plain.byteLength, 22);
    local.writeUInt16LE(nameBytes.byteLength, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc32(plain), 16);
    central.writeUInt32LE(data.byteLength, 20);
    central.writeUInt32LE(plain.byteLength, 24);
    central.writeUInt16LE(nameBytes.byteLength, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += local.byteLength + nameBytes.byteLength + data.byteLength;
  }
  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuffer.byteLength, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, centralBuffer, end]));
}

/** Sinov uchun mustaqil o'quvchi: markaziy katalog → nom va matn; CRC tekshiriladi. */
function unzip(bytes: Uint8Array): Record<string, string> {
  const buffer = Buffer.from(bytes);
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buffer.readUInt16LE(end + 10);
  let position = buffer.readUInt32LE(end + 16);
  const out: Record<string, string> = {};
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(position + 10);
    const crc = buffer.readUInt32LE(position + 16);
    const size = buffer.readUInt32LE(position + 20);
    const nameLength = buffer.readUInt16LE(position + 28);
    const extra = buffer.readUInt16LE(position + 30);
    const comment = buffer.readUInt16LE(position + 32);
    const local = buffer.readUInt32LE(position + 42);
    const name = buffer.subarray(position + 46, position + 46 + nameLength).toString("utf8");
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    const plain = method === 8 ? inflateRawSync(data) : data;
    expect(crc32(plain)).toBe(crc);
    out[name] = plain.toString("utf8");
    position += 46 + nameLength + extra + comment;
  }
  return out;
}

const TYPES_DOCX =
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const DOCX_FILES = {
  "[Content_Types].xml": TYPES_DOCX,
  "_rels/.rels": "<Relationships/>",
  "docProps/core.xml": "<cp:coreProperties><dc:creator>Ali Valiyev</dc:creator><cp:lastModifiedBy>Vali</cp:lastModifiedBy></cp:coreProperties>",
  "docProps/app.xml": "<Properties><Company>Maktab 5</Company><Manager>Direktor</Manager></Properties>",
  "docProps/custom.xml": "<Properties><property name='passport'>AA1234567</property></Properties>",
  "word/document.xml": "<w:document>Salom dunyo</w:document>",
};

describe("Office hujjati metama'lumotini tozalash (cleanOoxml)", () => {
  it("muallif, tashkilot va maxsus xususiyatlar olib tashlanadi; hujjat mazmuni va fayllar ro'yxati saqlanadi", () => {
    for (const store of [false, true]) {
      const cleaned = cleanOoxml(zip(DOCX_FILES, { store }));
      expect(cleaned).toBeInstanceOf(Uint8Array);
      const files = unzip(cleaned as Uint8Array);
      expect(Object.keys(files)).toEqual(Object.keys(DOCX_FILES));
      expect(files["word/document.xml"]).toBe(DOCX_FILES["word/document.xml"]);
      expect(files["[Content_Types].xml"]).toBe(TYPES_DOCX);
      const props = files["docProps/core.xml"]! + files["docProps/app.xml"] + files["docProps/custom.xml"];
      for (const secret of ["Ali Valiyev", "Vali", "Maktab 5", "Direktor", "AA1234567"]) expect(props).not.toContain(secret);
      expect(files["docProps/core.xml"]).toContain("coreProperties");
      expect(dec.decode(cleaned as Uint8Array)).not.toContain("Ali Valiyev");
    }
  });

  it("makrosli hujjat (.docm ichki tuzilishi) rad etiladi", () => {
    expect(cleanOoxml(zip({ ...DOCX_FILES, "word/vbaProject.bin": "VBA" }))).toBe("macro");
    const macroTypes = TYPES_DOCX.replace("document.main+xml", "document.macroEnabled.main+xml");
    expect(cleanOoxml(zip({ ...DOCX_FILES, "[Content_Types].xml": macroTypes }))).toBe("macro");
  });

  it("Office arxivi emas, shifrlangan yoki buzuq — null", () => {
    expect(cleanOoxml(enc.encode("%PDF-1.7 bu zip emas"))).toBeNull();
    expect(cleanOoxml(zip({ "a.txt": "salom" }))).toBeNull(); // [Content_Types].xml yo'q
    expect(cleanOoxml(zip(DOCX_FILES, { encrypted: true }))).toBeNull();
    const broken = zip(DOCX_FILES);
    expect(cleanOoxml(broken.subarray(0, broken.byteLength - 30))).toBeNull();
  });
});

/** Soxta clamd: INSTREAM protokolini o'qiydi; mazmunida «VIRUS» bo'lsa FOUND, `reply` berilsa shuni qaytaradi. */
let server: Server | undefined;
async function fakeClamd(reply?: string): Promise<{ port: number; received: () => string }> {
  let received = Buffer.alloc(0);
  server = createServer((socket) => {
    let buffer = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      const command = "zINSTREAM\0";
      if (buffer.byteLength < command.length) return;
      expect(buffer.subarray(0, command.length).toString()).toBe(command);
      let position = command.length;
      const parts: Buffer[] = [];
      while (position + 4 <= buffer.byteLength) {
        const size = buffer.readUInt32BE(position);
        if (size === 0) {
          received = Buffer.concat(parts);
          socket.end(reply ?? (received.includes("VIRUS") ? "stream: Test.Virus FOUND\0" : "stream: OK\0"));
          return;
        }
        if (position + 4 + size > buffer.byteLength) return;
        parts.push(buffer.subarray(position + 4, position + 4 + size));
        position += 4 + size;
      }
    });
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as AddressInfo).port, received: () => received.toString() };
}
afterEach(() => new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve())));

describe("antivirus (clamd INSTREAM)", () => {
  it("toza fayl, virus, chegaradan katta va xizmat yo'q holatlari", async () => {
    const clamd = await fakeClamd();
    const config = { host: "127.0.0.1", port: clamd.port, timeoutMs: 5000 };
    const big = new Uint8Array(200 * 1024).fill(65); // bir necha bo'lak
    expect(await scanBytes(big, config)).toBe("clean");
    expect(clamd.received().length).toBe(big.byteLength);
    expect(await scanBytes(enc.encode("xx VIRUS xx"), config)).toBe("infected");
    expect(await scanBytes(enc.encode("x"), { host: "127.0.0.1", port: 1, timeoutMs: 2000 })).toBe("unavailable");
    expect(await scanBytes(enc.encode("x"), null)).toBe("skipped");
  });

  it("clamd javoblari", () => {
    expect(parseReply("stream: OK\0")).toBe("clean");
    expect(parseReply("stream: Eicar-Test-Signature FOUND\0")).toBe("infected");
    expect(parseReply("INSTREAM size limit exceeded. ERROR\0")).toBe("unavailable");
    expect(parseReply("")).toBe("unavailable");
  });
});

describe("prepareUpload — yuklash tanasini tayyorlash", () => {
  const read = async (stream: ReadableStream<Uint8Array>) => new Uint8Array(await new Response(stream).arrayBuffer());
  const deps = (verdict: "clean" | "infected" | "unavailable", scanning = true) => {
    const logs: string[] = [];
    const scanned: number[] = [];
    const value: PrepareUploadDeps = {
      scanning,
      scan: async (bytes) => {
        scanned.push(bytes.byteLength);
        return verdict;
      },
      log: (message) => logs.push(message),
    };
    return { value, logs, scanned };
  };

  it("DOCX tozalanadi va antivirusdan o'tkaziladi", async () => {
    const docx = zip(DOCX_FILES);
    const d = deps("clean");
    const prepared = await prepareUpload("docx", streamOf(docx), docx.byteLength, d.value);
    if (typeof prepared !== "object" || !prepared) throw new Error("tayyorlanmadi");
    const files = unzip(await read(prepared.body));
    expect(files["docProps/core.xml"]).not.toContain("Ali Valiyev");
    expect(d.scanned).toEqual([prepared.size]);
  });

  it("makros yoki virus — blocked; antivirus javob bermadi — scanUnavailable; jurnalda faqat sabab", async () => {
    const macro = zip({ ...DOCX_FILES, "word/vbaProject.bin": "VBA" });
    const m = deps("clean");
    expect(await prepareUpload("docx", streamOf(macro), macro.byteLength, m.value)).toBe("blocked");
    expect(m.logs).toEqual(["upload.blocked reason=macro ext=docx"]);

    const pdf = enc.encode("%PDF-1.7 VIRUS");
    const v = deps("infected");
    expect(await prepareUpload("pdf", streamOf(pdf), pdf.byteLength, v.value)).toBe("blocked");
    expect(v.logs).toEqual(["upload.blocked reason=malware ext=pdf"]);

    const u = deps("unavailable");
    expect(await prepareUpload("pdf", streamOf(pdf), pdf.byteLength, u.value)).toBe("scanUnavailable");
  });

  it("antivirus o'chiq: PDF oqim holida (o'qilmaydi); video doim oqim holida", async () => {
    const pdf = enc.encode("%PDF-1.7");
    const off = deps("clean", false);
    const stream = streamOf(pdf);
    const prepared = await prepareUpload("pdf", stream, pdf.byteLength, off.value);
    expect(prepared).toEqual({ body: stream, size: pdf.byteLength });
    const on = deps("clean");
    const video = streamOf(new Uint8Array(16));
    expect(await prepareUpload("mp4", video, 16, on.value)).toEqual({ body: video, size: 16 });
    expect(on.scanned).toEqual([]);
  });

  it("Office hujjati 50 MB dan katta — o'qilmaydi", async () => {
    expect(await prepareUpload("xlsx", streamOf(new Uint8Array(1)), 50 * 1024 * 1024 + 1, deps("clean").value)).toBe("tooLarge");
  });
});
