import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * Office hujjatlari (DOCX, PPTX, XLSX) metama'lumotini tozalash va makroslarni rad etish — yuklashda, saqlashdan oldin.
 *
 * Office fayli — ZIP arxivi. Hujjat xususiyatlari alohida fayllarda turadi:
 * - `docProps/core.xml` — muallif, oxirgi tahrirlagan, yaratilgan/o'zgartirilgan vaqt, sarlavha, kalit so'zlar;
 * - `docProps/app.xml` — tashkilot, menejer, shablon, dastur va tahrir vaqti;
 * - `docProps/custom.xml` — ixtiyoriy maxsus xususiyatlar.
 * Ular bo'sh (lekin to'g'ri) XML bilan almashtiriladi: arxivdagi havolalar buzilmaydi, hujjat odatdagidek ochiladi.
 * Qolgan fayllar bayt-ma-bayt ko'chiriladi (qayta siqilmaydi).
 *
 * Rad etiladi (`"macro"`): makros loyihasi (`vbaProject.bin`) yoki `macroEnabled` tur — bunday fayl kengaytmasi
 * .docx bo'lsa ham aslida .docm/.pptm/.xlsm. Buzuq, shifrlangan, ZIP64 yoki g'ayrioddiy arxiv — `null` (tur xatosi).
 *
 * Tozalanmaydi (hujjat mazmunining bir qismi): izohlar va tahrir izlari mualliflari (`word/comments.xml`,
 * `ppt/commentAuthors.xml`, `w:ins/w:del` dagi `w:author`), ichiga joylangan rasmlarning o'z metama'lumoti.
 * docs/deploy/UPLOAD-SECURITY.md ga qarang.
 */
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MAX_ENTRIES = 10_000;

const CORE_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
  'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
  'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"/>';
const APP_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
  'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>';
const CUSTOM_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" ' +
  'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>';

const REPLACEMENTS: Record<string, string> = {
  "docprops/core.xml": CORE_XML,
  "docprops/app.xml": APP_XML,
  "docprops/custom.xml": CUSTOM_XML,
};

export const isOoxmlKind = (ext: string): ext is "docx" | "pptx" | "xlsx" => ext === "docx" || ext === "pptx" || ext === "xlsx";

interface Entry {
  name: string;
  /** Markaziy katalog yozuvining boshi (maydonlarni ko'chirish uchun). */
  central: number;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  dataStart: number;
}

const decoder = new TextDecoder("utf-8", { fatal: false });

function readEntries(bytes: Uint8Array, view: DataView): Entry[] | null {
  // EOCD — oxirdan izlanadi (izoh 65535 baytgacha bo'lishi mumkin).
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 22 - 65_535); i--) {
    if (view.getUint32(i, true) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  // Ko'p diskli va ZIP64 arxivlar qabul qilinmaydi (50 MB gacha hujjatda kerak emas).
  if (view.getUint16(eocd + 4, true) !== 0 || view.getUint16(eocd + 6, true) !== 0) return null;
  if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff || count > MAX_ENTRIES) return null;
  if (centralOffset + centralSize > eocd) return null;

  const entries: Entry[] = [];
  let position = centralOffset;
  for (let index = 0; index < count; index++) {
    if (position + 46 > eocd || view.getUint32(position, true) !== CENTRAL) return null;
    const flags = view.getUint16(position + 8, true);
    if (flags & 0x1) return null; // shifrlangan
    const method = view.getUint16(position + 10, true);
    if (method !== 0 && method !== 8) return null;
    const compressedSize = view.getUint32(position + 20, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true);
    const commentLength = view.getUint16(position + 32, true);
    const localOffset = view.getUint32(position + 42, true);
    if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) return null;
    const name = decoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
    if (localOffset + 30 > centralOffset || view.getUint32(localOffset, true) !== LOCAL) return null;
    const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true) + view.getUint16(localOffset + 28, true);
    if (dataStart + compressedSize > centralOffset) return null;
    entries.push({ name, central: position, method, crc: view.getUint32(position + 16, true), compressedSize, size, dataStart });
    position += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Tozalangan arxiv, `"macro"` (makrosli hujjat — rad etiladi) yoki `null` (Office arxivi emas yoki buzuq).
 * Tozalanadigan narsa bo'lmasa ham arxiv qayta yoziladi (qo'shimcha maydonlar va izohlar tushib qoladi).
 */
export function cleanOoxml(bytes: Uint8Array): Uint8Array | "macro" | null {
  if (bytes.byteLength < 22) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = readEntries(bytes, view);
  if (!entries) return null;
  const names = new Set(entries.map((entry) => entry.name.toLowerCase()));
  if (!names.has("[content_types].xml")) return null;
  if ([...names].some((name) => name.endsWith("vbaproject.bin") || name.endsWith("vbadata.xml"))) return "macro";
  const types = entries.find((entry) => entry.name.toLowerCase() === "[content_types].xml")!;
  const typesXml = readEntryText(bytes, types);
  if (typesXml === null) return null;
  if (/macroEnabled/i.test(typesXml)) return "macro";

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const replacement = REPLACEMENTS[entry.name.toLowerCase()];
    const nameBytes = bytes.subarray(entry.central + 46, entry.central + 46 + view.getUint16(entry.central + 28, true));
    let data: Uint8Array;
    let method = entry.method;
    let crc = entry.crc;
    let size = entry.size;
    if (replacement !== undefined) {
      const plain = encoder.encode(replacement);
      data = deflateRawSync(plain);
      method = 8;
      crc = crc32(plain);
      size = plain.byteLength;
    } else {
      data = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
    }
    const flags = view.getUint16(entry.central + 8, true) & ~0x8 & 0xffff; // ma'lumot tavsifi kerak emas: o'lchamlar sarlavhada
    const versionNeeded = view.getUint16(entry.central + 6, true);
    const time = view.getUint16(entry.central + 12, true);
    const date = view.getUint16(entry.central + 14, true);

    const local = new Uint8Array(30 + nameBytes.byteLength);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, LOCAL, true);
    lv.setUint16(4, versionNeeded, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.byteLength, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const record = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(record.buffer);
    cv.setUint32(0, CENTRAL, true);
    cv.setUint16(4, view.getUint16(entry.central + 4, true), true);
    cv.setUint16(6, versionNeeded, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.byteLength, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    // extra, izoh, disk, ichki/tashqi atributlar — nol (tashqi atributlarda Unix huquqlari bo'lishi mumkin — kerak emas).
    cv.setUint32(42, offset, true);
    record.set(nameBytes, 46);

    chunks.push(local, data);
    central.push(record);
    offset += local.byteLength + data.byteLength;
  }
  const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, EOCD, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + end.byteLength);
  let position = 0;
  for (const part of [...chunks, ...central, end]) {
    out.set(part, position);
    position += part.byteLength;
  }
  return out;
}

function readEntryText(bytes: Uint8Array, entry: Entry): string | null {
  // Faqat kichik XML (tur ro'yxati) o'qiladi; siqilgani ochiladi.
  if (entry.size > 1_000_000) return null;
  const data = bytes.subarray(entry.dataStart, entry.dataStart + entry.compressedSize);
  try {
    const plain = entry.method === 8 ? inflateRawSync(data, { maxOutputLength: 1_000_000 }) : data;
    return decoder.decode(plain);
  } catch {
    return null;
  }
}
