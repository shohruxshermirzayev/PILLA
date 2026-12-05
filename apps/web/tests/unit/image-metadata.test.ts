import { describe, expect, it } from "vitest";
import { IMAGE_MAX_BYTES, orientationSegment, prepareUpload, readExifOrientation, readExactly, streamOf, stripImageMetadata } from "@/lib/files/image-metadata";

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 0xff, ...body];
const contains = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(Buffer.from(text, "latin1"));

/** EXIF tanasi: IFD0 da Orientation va «GPS» belgili satr (joylashuvni ifodalaydi). */
function exifBody(orientation: number, little: boolean): number[] {
  const u16 = (value: number) => (little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff]);
  const u32 = (value: number) => (little ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, value >>> 24] : [value >>> 24, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
  const marker = ascii("GPS 41.0;69.2 Canon Toshkent maktab");
  return [
    ...ascii("Exif"), 0, 0,
    ...(little ? ascii("II") : ascii("MM")), ...u16(42), ...u32(8),
    ...u16(2),
    ...u16(0x010f), ...u16(2), ...u32(marker.length), ...u32(8 + 2 + 24 + 4), // Make (matn — IFD dan keyin)
    ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0,
    ...u32(0),
    ...marker,
  ];
}

const SCAN = [0x01, 0x02, 0x03, 0xff, 0x00, 0x04];
function jpeg(parts: number[][]): Uint8Array {
  return Uint8Array.from([0xff, 0xd8, ...parts.flat(), ...segment(0xda, [0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), ...SCAN, 0xff, 0xd9]);
}
const APP0 = segment(0xe0, [...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const ICC = segment(0xe2, [...ascii("ICC_PROFILE"), 0, 1, 1, 9, 9]);
const DQT = segment(0xdb, [0x00, ...Array.from({ length: 64 }, () => 1)]);

describe("rasm metama'lumotini olib tashlash", () => {
  it("JPEG: EXIF (GPS, qurilma), XMP, IPTC va izoh olinadi; JFIF, ICC, jadval va skan o'zgarmaydi; Orientation qoladi", () => {
    for (const little of [true, false]) {
      const input = jpeg([
        APP0,
        segment(0xe1, exifBody(6, little)),
        segment(0xe1, [...ascii("http://ns.adobe.com/xap/1.0/"), 0, ...ascii("<x:xmpmeta>GPS muallif</x:xmpmeta>")]),
        ICC,
        segment(0xed, [...ascii("Photoshop 3.0"), 0, ...ascii("IPTC Toshkent")]),
        segment(0xfe, ascii("izoh: Aziza Karimova")),
        DQT,
      ]);
      expect(contains(input, "GPS")).toBe(true);
      const output = stripImageMetadata("jpg", input)!;
      expect(output).not.toBeNull();
      for (const secret of ["GPS", "Canon", "Toshkent", "xmpmeta", "Photoshop", "Aziza"]) expect(contains(output, secret), secret).toBe(false);
      expect(Array.from(output)).toEqual([0xff, 0xd8, ...APP0, ...orientationSegment(6), ...ICC, ...DQT, ...segment(0xda, [0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), ...SCAN, 0xff, 0xd9]);
      // Qayta tozalash hech narsani o'zgartirmaydi; yangi EXIF dan Orientation o'qiladi.
      expect(Array.from(stripImageMetadata("jpg", output)!)).toEqual(Array.from(output));
      expect(readExifOrientation(orientationSegment(6).subarray(4))).toBe(6);
    }
  });

  it("JPEG: Orientation = 1 yoki yo'q bo'lsa EXIF umuman qolmaydi; buzuq fayl — null", () => {
    expect(Array.from(stripImageMetadata("jpg", jpeg([APP0, segment(0xe1, exifBody(1, true))]))!)).toEqual(Array.from(jpeg([APP0])));
    expect(Array.from(stripImageMetadata("jpg", jpeg([segment(0xfe, ascii("salom"))]))!)).toEqual(Array.from(jpeg([])));
    expect(stripImageMetadata("jpg", Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40, 1, 2]))).toBeNull(); // uzunlik fayldan katta
    expect(stripImageMetadata("jpg", Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(stripImageMetadata("jpg", Uint8Array.from([0xff, 0xd8, 0x00, 0x00]))).toBeNull();
  });

  it("JPEG: EOI dan keyingi MPF ikkinchi rasmi (o'z EXIF/GPS i bilan) va MPF ko'rsatkichi olib tashlanadi", () => {
    const MPF = segment(0xe2, [...ascii("MPF"), 0, ...ascii("MM"), 0, 0x2a, 0, 0, 0, 8]);
    const second = jpeg([segment(0xe1, exifBody(6, true))]); // ikkinchi rasm: GPS belgili EXIF
    const input = Uint8Array.from([...jpeg([APP0, MPF, DQT]), ...second]);
    expect(contains(input, "GPS")).toBe(true);
    const output = stripImageMetadata("jpg", input)!;
    expect(contains(output, "GPS")).toBe(false);
    expect(contains(output, "MPF")).toBe(false);
    expect(Array.from(output)).toEqual(Array.from(jpeg([APP0, DQT])));
  });

  it("progressiv JPEG: skanlar orasidagi izoh va APP bo'laklari ham olinadi, skan ma'lumoti (0xFF00, RST) o'zgarmaydi", () => {
    const sos = segment(0xda, [0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]);
    const scan1 = [0x11, 0xff, 0x00, 0x22, 0xff, 0xd0, 0x33];
    const scan2 = [0x44, 0x55];
    const dht = segment(0xc4, [0x00, ...Array.from({ length: 16 }, () => 0)]);
    const input = Uint8Array.from([0xff, 0xd8, ...APP0, ...DQT, ...sos, ...scan1, ...segment(0xfe, ascii("GPS izoh")), ...segment(0xeb, ascii("GPS app11")), ...dht, ...sos, ...scan2, 0xff, 0xd9]);
    const output = stripImageMetadata("jpg", input)!;
    expect(contains(output, "GPS")).toBe(false);
    expect(Array.from(output)).toEqual([0xff, 0xd8, ...APP0, ...DQT, ...sos, ...scan1, ...dht, ...sos, ...scan2, 0xff, 0xd9]);
    // EOI siz tugagan skan — buzuq fayl.
    expect(stripImageMetadata("jpg", Uint8Array.from([0xff, 0xd8, ...sos, ...scan1]))).toBeNull();
  });

  const chunk = (type: string, data: number[]) => {
    const length = data.length;
    return [(length >>> 24) & 0xff, (length >> 16) & 0xff, (length >> 8) & 0xff, length & 0xff, ...ascii(type), ...data, 0, 0, 0, 0];
  };
  const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

  it("PNG: tEXt/zTXt/iTXt/eXIf/tIME olinadi, tasvir bo'laklari qoladi; IEND siz — null", () => {
    const IHDR = chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
    const IDAT = chunk("IDAT", [1, 2, 3]);
    const IEND = chunk("IEND", []);
    const input = Uint8Array.from([
      ...PNG_SIG, ...IHDR, ...chunk("tEXt", ascii("Author\0Aziza")), ...chunk("eXIf", ascii("GPS")), ...chunk("iTXt", ascii("XML:com.adobe.xmp\0GPS")),
      ...chunk("tIME", [7, 234, 12, 5, 10, 0, 0]), ...IDAT, ...chunk("zTXt", ascii("Comment\0\0x")), ...IEND,
    ]);
    const output = stripImageMetadata("png", input)!;
    expect(Array.from(output)).toEqual([...PNG_SIG, ...IHDR, ...IDAT, ...IEND]);
    expect(stripImageMetadata("png", Uint8Array.from([...PNG_SIG, ...IHDR, ...IDAT]))).toBeNull();
  });

  it("WebP: EXIF va XMP bo'laklari olinadi, VP8X bayroqlari va RIFF hajmi yangilanadi", () => {
    const riffChunk = (type: string, data: number[]) => [...ascii(type), data.length & 0xff, (data.length >> 8) & 0xff, 0, 0, ...data, ...(data.length % 2 ? [0] : [])];
    const vp8x = riffChunk("VP8X", [0x08 | 0x04 | 0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const image = riffChunk("VP8L", [0x2f, 1, 2, 3, 4]);
    const body = [...ascii("WEBP"), ...vp8x, ...riffChunk("EXIF", ascii("GPS 41")), ...image, ...riffChunk("XMP ", ascii("<x>GPS</x>"))];
    const input = Uint8Array.from([...ascii("RIFF"), body.length & 0xff, (body.length >> 8) & 0xff, 0, 0, ...body]);
    const output = stripImageMetadata("webp", input)!;
    expect(contains(output, "GPS")).toBe(false);
    const expectedBody = [...ascii("WEBP"), ...riffChunk("VP8X", [0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...image];
    expect(Array.from(output)).toEqual([...ascii("RIFF"), expectedBody.length & 0xff, (expectedBody.length >> 8) & 0xff, 0, 0, ...expectedBody]);
  });

  it("yuklashni tayyorlash: rasm tozalanadi va yangi hajm qaytadi; hujjat oqim holida o'tadi; hajm mos kelmasa — null", async () => {
    const input = jpeg([APP0, segment(0xfe, ascii("izoh"))]);
    const prepared = (await prepareUpload("jpg", streamOf(input), input.byteLength)) as { body: ReadableStream<Uint8Array>; size: number };
    const bytes = (await readExactly(prepared.body, prepared.size))!;
    expect(prepared.size).toBe(jpeg([APP0]).byteLength);
    expect(Array.from(bytes)).toEqual(Array.from(jpeg([APP0])));

    const pdf = streamOf(Uint8Array.from(ascii("%PDF-1.7")));
    expect(((await prepareUpload("pdf", pdf, 8)) as { body: unknown }).body).toBe(pdf);
    expect(await prepareUpload("jpg", streamOf(input), input.byteLength + 1)).toBeNull();
    expect(await prepareUpload("jpg", streamOf(input), input.byteLength - 1)).toBeNull();
    // Katta rasm xotiraga o'qilmaydi.
    expect(await prepareUpload("png", streamOf(input), IMAGE_MAX_BYTES + 1)).toBe("tooLarge");
    const video = streamOf(Uint8Array.from([0]));
    expect((await prepareUpload("mp4", video, IMAGE_MAX_BYTES + 1)) as { body: unknown }).toMatchObject({ body: video });
  });
});
