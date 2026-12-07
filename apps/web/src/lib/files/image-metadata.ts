import { clamConfig, scanBytes, type ScanResult } from "./antivirus";
import { cleanOoxml, isOoxmlKind } from "./ooxml-metadata";

/**
 * Rasm metama'lumotlarini olib tashlash (EXIF/XMP/IPTC, matn bo'laklari): GPS joylashuv, qurilma, muallif, sana va
 * izohlar saqlanmaydi. Talabalar maktab amaliyotidan (bolalar ham bor) rasm yuklaydi — joylashuv oshkor bo'lmasligi kerak.
 *
 * Tasvirning o'zi qayta kodlanmaydi (sifat va hajm o'zgarmaydi), faqat metama'lumot bo'laklari chiqariladi:
 * - JPEG: APP1 (Exif, XMP), APP13 (IPTC), APP2 MPF, APP3–APP15 (ICC rang profili — APP2 — qoladi) va COM; asosiy
 *   tasvir oxiridan (EOI) keyingi hamma narsa (MPF ikkinchi rasmlari) olib tashlanadi; progressiv skanlar orasi ham tekshiriladi. Telefon rasmi to'g'ri
 *   aylanib ko'rinishi uchun faqat EXIF «Orientation» qiymati yangi, minimal EXIF bo'lagida qoldiriladi.
 * - PNG: tEXt, zTXt, iTXt, eXIf, tIME.
 * - WebP: EXIF va XMP bo'laklari (VP8X bayroqlari va RIFF hajmi yangilanadi).
 *
 * Tuzilishi kutilmagan fayl uchun `null` qaytadi — chaqiruvchi uni rad etadi (metama'lumot bilan saqlanmaydi).
 */
export type ImageKind = "jpg" | "png" | "webp";

export function stripImageMetadata(kind: ImageKind, bytes: Uint8Array): Uint8Array | null {
  if (kind === "jpg") return stripJpeg(bytes);
  if (kind === "png") return stripPng(bytes);
  return stripWebp(bytes);
}

const concat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
};

// ---------------------------------------------------------------------------------------------
// JPEG
// ---------------------------------------------------------------------------------------------

const APP1 = 0xe1;
const APP13 = 0xed;
const COM = 0xfe;
const SOS = 0xda;
const EOI = 0xd9;

/** EXIF (APP1 tanasi, «Exif\0\0» dan keyin) ichidan IFD0 dagi Orientation (0x0112) qiymati, 1–8. */
export function readExifOrientation(exif: Uint8Array): number | null {
  if (exif.byteLength < 14) return null;
  const tiff = exif.subarray(6);
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const order = String.fromCharCode(tiff[0]!, tiff[1]!);
  if (order !== "II" && order !== "MM") return null;
  const little = order === "II";
  if (view.getUint16(2, little) !== 42) return null;
  const ifd = view.getUint32(4, little);
  if (ifd + 2 > tiff.byteLength) return null;
  const count = view.getUint16(ifd, little);
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > tiff.byteLength) return null;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** Faqat Orientation yozuvi bo'lgan minimal EXIF APP1 bo'lagi (marker bilan). */
export function orientationSegment(orientation: number): Uint8Array {
  const body = [
    ...[0x45, 0x78, 0x69, 0x66, 0x00, 0x00], // "Exif\0\0"
    ...[0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08], // TIFF: big-endian, IFD0 — 8-baytda
    ...[0x00, 0x01], // 1 ta yozuv
    ...[0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00], // Orientation, SHORT, 1 ta
    ...[0x00, 0x00, 0x00, 0x00], // keyingi IFD yo'q
  ];
  const length = body.length + 2;
  return Uint8Array.from([0xff, APP1, length >> 8, length & 0xff, ...body]);
}

const isExif = (body: Uint8Array) => body.byteLength >= 6 && body[0] === 0x45 && body[1] === 0x78 && body[2] === 0x69 && body[3] === 0x66 && body[4] === 0 && body[5] === 0;

const APP2 = 0xe2;
const isMpf = (body: Uint8Array) => body.byteLength >= 4 && body[0] === 0x4d && body[1] === 0x50 && body[2] === 0x46 && body[3] === 0;

/**
 * Skan (entropiya bilan kodlangan) ma'lumoti oxiri: keyingi haqiqiy marker joyi. 0xFF00 — ma'lumot ichidagi bayt,
 * 0xFFD0–D7 — RST, 0xFF 0xFF — to'ldiruvchi; ular skan ichida qoladi.
 */
function scanEnd(bytes: Uint8Array, from: number): number | null {
  for (let index = from; index + 1 < bytes.byteLength; index += 1) {
    if (bytes[index] !== 0xff) continue;
    const next = bytes[index + 1]!;
    if (next === 0x00 || next === 0xff || (next >= 0xd0 && next <= 0xd7)) continue;
    return index;
  }
  return null;
}

function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let orientation: number | null = null;
  let position = 2;
  let ended = false;
  while (!ended) {
    if (position >= bytes.byteLength || bytes[position] !== 0xff) return null;
    // To'ldiruvchi 0xFF baytlar.
    while (position < bytes.byteLength && bytes[position] === 0xff) position += 1;
    if (position >= bytes.byteLength) return null;
    const marker = bytes[position]!;
    position += 1;
    if (marker === EOI) {
      // Asosiy tasvir shu yerda tugaydi. Undan keyingi hamma narsa (MPF ikkinchi rasmlari — o'z EXIF/GPS i bilan,
      // ilova qo'shimchalari) saqlanmaydi.
      kept.push(Uint8Array.from([0xff, EOI]));
      ended = true;
      break;
    }
    // Uzunliksiz markerlar (RSTn, TEM).
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(Uint8Array.from([0xff, marker]));
      continue;
    }
    if (position + 2 > bytes.byteLength) return null;
    const length = (bytes[position]! << 8) | bytes[position + 1]!;
    if (length < 2 || position + length > bytes.byteLength) return null;
    const segment = bytes.subarray(position - 2, position + length);
    const body = bytes.subarray(position + 2, position + length);
    position += length;
    if (marker === SOS) {
      // Skan ma'lumoti o'zgarishsiz; undan keyin (progressiv JPEG) yana jadval, skan yoki metama'lumot bo'lishi mumkin —
      // ular ham shu tsiklda tekshiriladi.
      const end = scanEnd(bytes, position);
      if (end === null) return null;
      kept.push(segment, bytes.subarray(position, end));
      position = end;
      continue;
    }
    if (marker === APP1) {
      if (orientation === null && isExif(body)) orientation = readExifOrientation(body);
      continue;
    }
    if (marker === APP2 && isMpf(body)) continue; // MPF: ikkinchi rasmlar ko'rsatkichi (ular olib tashlanadi).
    if (marker === COM || marker === APP13 || (marker >= 0xe3 && marker <= 0xef)) continue;
    kept.push(segment); // APP0 (JFIF), APP2 (ICC), DQT, SOF, DHT, DRI va boshqalar.
  }
  // Orientation SOI va APP0 (JFIF) dan keyin qo'yiladi.
  if (orientation !== null && orientation !== 1) {
    const jfif = kept[1] && kept[1][1] === 0xe0 ? 2 : 1;
    kept.splice(jfif, 0, orientationSegment(orientation));
  }
  return concat(kept);
}

// ---------------------------------------------------------------------------------------------
// PNG
// ---------------------------------------------------------------------------------------------

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_DROP = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

function stripPng(bytes: Uint8Array): Uint8Array | null {
  if (bytes.byteLength < 8 || !PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept: Uint8Array[] = [bytes.subarray(0, 8)];
  let position = 8;
  let ended = false;
  while (position < bytes.byteLength) {
    if (position + 12 > bytes.byteLength) return null;
    const length = view.getUint32(position);
    const end = position + 12 + length;
    if (end > bytes.byteLength) return null;
    const type = String.fromCharCode(...bytes.subarray(position + 4, position + 8));
    if (!PNG_DROP.has(type)) kept.push(bytes.subarray(position, end));
    position = end;
    if (type === "IEND") {
      ended = true;
      break;
    }
  }
  return ended ? concat(kept) : null;
}

// ---------------------------------------------------------------------------------------------
// WebP
// ---------------------------------------------------------------------------------------------

function stripWebp(bytes: Uint8Array): Uint8Array | null {
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (bytes.byteLength < 20 || tag(0) !== "RIFF" || tag(8) !== "WEBP") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const declared = view.getUint32(4, true) + 8;
  if (declared > bytes.byteLength) return null;
  const kept: Uint8Array[] = [];
  let position = 12;
  while (position < declared) {
    if (position + 8 > declared) return null;
    const type = tag(position);
    const size = view.getUint32(position + 4, true);
    const end = position + 8 + size + (size % 2);
    if (end > declared) return null;
    if (type === "VP8X") {
      const chunk = bytes.slice(position, end);
      chunk[8] = chunk[8]! & ~(0x08 | 0x04); // EXIF va XMP bayroqlari
      kept.push(chunk);
    } else if (type !== "EXIF" && type !== "XMP ") {
      kept.push(bytes.subarray(position, end));
    }
    position = end;
  }
  const payload = concat(kept);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, payload.byteLength + 4, true);
  return concat([header, payload]);
}

/** Oqimni to'liq o'qiydi (e'lon qilingan hajmdan oshsa yoki kam bo'lsa — `null`). */
export async function readExactly(body: ReadableStream<Uint8Array>, expected: number): Promise<Uint8Array | null> {
  const out = new Uint8Array(expected);
  let offset = 0;
  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > expected) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      out.set(value, offset);
      offset += value.byteLength;
    }
  } catch {
    // Ulanish uzildi (foydalanuvchi bekor qildi) — chaqiruvchi `request.signal` orqali ajratadi.
    return null;
  }
  return offset === expected ? out : null;
}

export const streamOf = (bytes: Uint8Array) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });

export const isImageKind = (ext: string): ext is ImageKind => ext === "jpg" || ext === "png" || ext === "webp";

/** Rasm uchun yuqori chegara: tozalash uchun rasm xotirada to'liq o'qiladi, shuning uchun hajm cheklanadi. */
export const IMAGE_MAX_BYTES = 20 * 1024 * 1024;

/** Office hujjati va PDF uchun yuqori chegara (tozalash/antivirus uchun xotirada to'liq o'qiladi; bucket chegarasi ham 50 MB). */
export const DOCUMENT_MAX_BYTES = 50 * 1024 * 1024;

export type PreparedUpload = { body: ReadableStream<Uint8Array>; size: number };

export interface PrepareUploadDeps {
  scan: (bytes: Uint8Array) => Promise<ScanResult>;
  /** Antivirus sozlanganmi (`CLAMAV_HOST`): sozlanmagan bo'lsa PDF oqim holida o'tadi. */
  scanning: boolean;
  log: (message: string) => void;
}

const defaultDeps = (): PrepareUploadDeps => ({
  scan: (bytes) => scanBytes(bytes),
  scanning: clamConfig() !== null,
  log: (message) => console.error(`[pilla-web] ${message}`),
});

/**
 * Yuklash tanasini tayyorlash (docs/deploy/UPLOAD-SECURITY.md):
 * - rasm (jpg/png/webp) — to'liq o'qiladi, metama'lumotdan (GPS, qurilma, muallif) tozalanadi;
 * - Office (docx/pptx/xlsx) — to'liq o'qiladi, hujjat xususiyatlari (muallif, tashkilot, vaqtlar) tozalanadi,
 *   makrosli hujjat rad etiladi (`"blocked"`);
 * - PDF — antivirus yoqilgan bo'lsa to'liq o'qiladi, aks holda oqim holida;
 * - video (mp4) — doim oqim holida (antivirus tekshiruvisiz: 500 MB gacha; tur imzosi saqlashda tekshiriladi).
 * Antivirus (`CLAMAV_HOST`) yoqilgan bo'lsa o'qilgan fayl tekshiriladi: virus — `"blocked"`, xizmat javob bermadi —
 * `"scanUnavailable"` (fayl qabul qilinmaydi).
 * `"tooLarge"` — xotirada o'qiladigan tur uchun chegaradan katta (o'qishdan oldin); `null` — tana e'lon qilingan hajmga
 * mos emas, ulanish uzildi yoki fayl tuzilishi buzuq.
 */
export async function prepareUpload(
  ext: string,
  body: ReadableStream<Uint8Array>,
  length: number,
  deps: PrepareUploadDeps = defaultDeps(),
): Promise<PreparedUpload | "tooLarge" | "blocked" | "scanUnavailable" | null> {
  const image = isImageKind(ext);
  const office = isOoxmlKind(ext);
  const buffered = image || office || (ext === "pdf" && deps.scanning);
  if (!buffered) return { body, size: length };
  if (length > (image ? IMAGE_MAX_BYTES : DOCUMENT_MAX_BYTES)) {
    await body.cancel().catch(() => undefined);
    return "tooLarge";
  }
  const raw = await readExactly(body, length);
  if (!raw) return null;
  let clean: Uint8Array | null = raw;
  if (image) clean = stripImageMetadata(ext, raw);
  else if (office) {
    const result = cleanOoxml(raw);
    if (result === "macro") {
      deps.log(`upload.blocked reason=macro ext=${ext}`);
      return "blocked";
    }
    clean = result;
  }
  if (!clean) return null;
  if (deps.scanning) {
    const verdict = await deps.scan(clean);
    if (verdict === "infected") {
      deps.log(`upload.blocked reason=malware ext=${ext}`);
      return "blocked";
    }
    if (verdict !== "clean") {
      deps.log(`upload.scan_unavailable ext=${ext}`);
      return "scanUnavailable";
    }
  }
  return { body: streamOf(clean), size: clean.byteLength };
}
