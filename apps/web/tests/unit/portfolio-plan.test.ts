import { describe, expect, it } from "vitest";
import { parseManifest, planDocument, type ExistingDocument, type ManifestDocument } from "../../scripts/portfolio-plan.mts";

/** Portfolio hujjatlarini joylash: manifest tekshiruvi va qayta ishga tushirishda xavfsiz reja (scripts/portfolio-plan.mts). */
const doc = (overrides: Partial<ManifestDocument> = {}): ManifestDocument => ({
  file: "nishon.pdf",
  category: "award",
  section: "state_award",
  title: "Koʻkrak nishoni",
  issuer: "Vazirlik",
  issuedOn: "2019-12-06",
  description: null,
  sortOrder: 10,
  rotation: 0,
  publish: true,
  ...overrides,
});

/** Manifestdagi hujjat bilan to'liq mos, e'lon qilingan holat. */
const done = (wanted: ManifestDocument, overrides: Partial<ExistingDocument> = {}): ExistingDocument => ({
  id: "6f0c1d2e-0000-4000-8000-000000000001",
  category: wanted.category,
  section: wanted.section,
  title: wanted.title,
  issuer: wanted.issuer,
  issuedOn: wanted.issuedOn,
  description: wanted.description,
  sortOrder: wanted.sortOrder,
  rotation: wanted.rotation,
  status: wanted.publish ? "published" : "draft",
  previewStatus: "ready",
  ...overrides,
});

const kinds = (steps: ReturnType<typeof planDocument>) => steps.map((step) => (step.kind === "rotate" ? `rotate:${step.rotation}` : step.kind));

describe("qadamlar rejasi", () => {
  it("yangi hujjat: yuklash → rasm → (burish → qayta rasm) → e'lon", () => {
    expect(kinds(planDocument(doc(), null))).toEqual(["create", "renderPreviews", "publish"]);
    expect(kinds(planDocument(doc({ rotation: 270 }), null))).toEqual(["create", "renderPreviews", "rotate:270", "renderPreviews", "publish"]);
  });

  it("qoralama hujjat yuklanadi, lekin e'lon qilinmaydi", () => {
    expect(kinds(planDocument(doc({ publish: false }), null))).toEqual(["create", "renderPreviews"]);
  });

  it("qayta ishga tushirish: hammasi joyida bo'lsa — hech narsa qilinmaydi (idempotent)", () => {
    for (const wanted of [doc(), doc({ rotation: 90 }), doc({ publish: false, rotation: 270 })]) {
      expect(planDocument(wanted, done(wanted))).toEqual([]);
    }
  });

  it("uzilib qolgan yuklash: rasmlar chizilmagan yoki xato — rasm, keyin e'lon", () => {
    const wanted = doc();
    expect(kinds(planDocument(wanted, done(wanted, { status: "draft", previewStatus: "pending" })))).toEqual(["renderPreviews", "publish"]);
    expect(kinds(planDocument(wanted, done(wanted, { status: "draft", previewStatus: "failed" })))).toEqual(["renderPreviews", "publish"]);
  });

  it("burchak noto'g'ri: burish va qayta rasm; burish e'lonni bekor qilgani uchun e'lon qayta", () => {
    const wanted = doc({ rotation: 270 });
    expect(kinds(planDocument(wanted, done(wanted, { rotation: 0 })))).toEqual(["rotate:270", "renderPreviews", "publish"]);
  });

  it("ma'lumot farq qilsa (guruh, sana, tartib) — tahrirlanadi; e'lon holati saqlanadi", () => {
    const wanted = doc();
    expect(kinds(planDocument(wanted, done(wanted, { section: "other" })))).toEqual(["updateDetails"]);
    expect(kinds(planDocument(wanted, done(wanted, { sortOrder: 0 })))).toEqual(["updateDetails"]);
    expect(kinds(planDocument(wanted, done(wanted, { issuedOn: "2020-01-01" })))).toEqual(["updateDetails"]);
    expect(kinds(planDocument(doc({ description: "Kurs tugagan sana: 30.09.2025." }), done(wanted)))).toEqual(["updateDetails"]);
  });

  it("qoralamada qolishi kerak bo'lgan hujjat e'lon qilingan bo'lsa — qoralamaga qaytariladi", () => {
    const wanted = doc({ publish: false });
    expect(kinds(planDocument(wanted, done(wanted, { status: "published" })))).toEqual(["unpublish"]);
  });
});

describe("manifest tekshiruvi", () => {
  const valid = { baseDir: "..", photo: "portret.jpg", forbidden: ["asli.pdf"], documents: [doc(), doc({ file: "b.pdf", title: "Diplom", rotation: 90 })] };

  it("to'g'ri manifest qabul qilinadi", () => {
    const result = parseManifest(valid);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.manifest.documents).toHaveLength(2);
  });

  it("noto'g'ri qiymatlar va takrorlangan nom rad etiladi (hech narsa yuklanmaydi)", () => {
    const result = parseManifest({
      ...valid,
      documents: [
        doc({ section: "olympiad" as never }),
        doc({ file: "c.docx" }),
        doc({ file: "d.pdf", rotation: 45 as never }),
        doc({ file: "e.pdf", issuedOn: "06.12.2019" }),
        doc({ file: "f.pdf", publish: "ha" as never }),
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const text = result.errors.join("\n");
      expect(text).toContain("documents[0].section");
      expect(text).toContain("documents[1].file");
      expect(text).toContain("documents[2].rotation");
      expect(text).toContain("documents[3].issuedOn");
      expect(text).toContain("documents[4].publish");
      expect(text).toContain("takrorlangan");
    }
  });

  it("chiqarib tashlanganlar: sabab majburiy; documents bilan bir vaqtda bo'lmaydi", () => {
    const ok = parseManifest({ ...valid, excluded: [{ file: "milliy.pdf", reason: "egasining roziligi kerak" }] });
    expect(ok.ok && ok.manifest.excluded).toEqual([{ file: "milliy.pdf", reason: "egasining roziligi kerak" }]);
    expect(parseManifest({ ...valid, excluded: [{ file: "milliy.pdf", reason: " " }] }).ok).toBe(false);
    expect(parseManifest({ ...valid, excluded: [{ file: "nishon.pdf", reason: "x" }] }).ok).toBe(false);
    expect(parseManifest(valid).ok && parseManifest(valid)).toMatchObject({ manifest: { excluded: [] } });
  });

  it("taqiqlangan fayllar ro'yxati majburiy", () => {
    expect(parseManifest({ ...valid, forbidden: undefined }).ok).toBe(false);
  });
});
