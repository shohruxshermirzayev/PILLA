import { readFileSync } from "node:fs";
import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import {
  bandIndex,
  canonicalJson,
  clampPosition,
  durationMismatch,
  formatTimestamp,
  isUuid,
  mapStructureSchema,
  type MapStructure,
  parseLessonFields,
  parseSaveRequest,
  parseTimestamp,
  pickText,
  rubricStructureSchema,
  type RubricStructure,
  sanitizeAnswers,
  scorePercent,
  sectionGaps,
  SKIP_REASON_MIN,
} from "@/lib/observation/shared";
import { resilient } from "@/components/observation/resilient";
import { formatQueueCursor, loadLessons, loadReviewCounts, parseQueueCursor, unavailableReason } from "@/lib/observation/server";
import { forwardableRange, signatureGuard } from "@/lib/observation/storage";

/** P moduli: umumiy qoidalar (src/lib/observation/shared.ts) — bazadagi qoidalar bilan bir xil bo'lishi shart. */

const content = (name: string) => JSON.parse(readFileSync(new URL(`../../../../supabase/content/pedagogical-observation/${name}`, import.meta.url), "utf8")) as Record<string, unknown>;
const structureOf = (value: Record<string, unknown>) => {
  const rest = { ...value };
  for (const key of ["code", "version", "title"]) delete rest[key];
  return rest;
};

const t = (uz: string) => ({ uz });
const MAP: MapStructure = {
  sections: [
    {
      code: "goals",
      group: "observation",
      title: t("Maqsad"),
      indicators: [
        { code: "goal_stated", text: t("Maqsad aytildi") },
        { code: "goal_checked", text: t("Maqsad tekshirildi") },
      ],
      analysis: { prompt: t("Tahlil"), required: true, minChars: 10 },
      evidence: { required: true, min: 1 },
    },
    {
      code: "conclusion",
      group: "synthesis",
      title: t("Xulosa"),
      indicators: [],
      analysis: { prompt: t("Xulosa"), required: true, minChars: 5 },
      evidence: { required: false, min: 0 },
    },
  ],
};
const RUBRIC: RubricStructure = {
  levels: [1, 2, 3, 4].map((value) => ({ value, label: t(String(value)) })),
  criteria: [
    { code: "evidence_quality", title: t("Dalil"), weight: 60 },
    { code: "conclusion_quality", title: t("Xulosa"), weight: 40 },
  ],
  bands: [
    { min: 88, label: t("Yuqori") },
    { min: 75, label: t("Yaxshi") },
    { min: 50, label: t("Rivojlanayotgan") },
    { min: 0, label: t("Boshlang'ich") },
  ],
};

describe("P moduli: xarita va rubrika tuzilishi", () => {
  it("v1 qoralamalar (supabase/content) sxemadan o'tadi: 13 bo'lim, 7 mezon, vaznlar yig'indisi 100", () => {
    const map = mapStructureSchema.parse(structureOf(content("diagnostic-map.v1.json")));
    const rubric = rubricStructureSchema.parse(structureOf(content("rubric.v1.json")));
    expect(map.sections).toHaveLength(13);
    expect(rubric.criteria).toHaveLength(7);
    expect(rubric.criteria.reduce((sum, criterion) => sum + criterion.weight, 0)).toBe(100);
  });

  it("takror kod, vaznlar ≠ 100, o'suvchi bandlar va 0 dan boshlanmagan oxirgi band rad etiladi", () => {
    expect(mapStructureSchema.safeParse({ sections: [MAP.sections[0], MAP.sections[0]] }).success).toBe(false);
    expect(rubricStructureSchema.safeParse({ ...RUBRIC, criteria: [{ ...RUBRIC.criteria[0], weight: 50 }, RUBRIC.criteria[1]] }).success).toBe(false);
    expect(rubricStructureSchema.safeParse({ ...RUBRIC, bands: [...RUBRIC.bands].reverse() }).success).toBe(false);
    expect(rubricStructureSchema.safeParse({ ...RUBRIC, bands: RUBRIC.bands.slice(0, 3) }).success).toBe(false);
    expect(rubricStructureSchema.safeParse(RUBRIC).success).toBe(true);
  });
});

describe("P moduli: javoblar va to'liqlik", () => {
  it("noma'lum bo'lim va ko'rsatkich, noto'g'ri baho va bo'sh tahlil tashlanadi; matn NFC ga keltiriladi", () => {
    const clean = sanitizeAnswers(MAP, {
      goals: { indicators: { goal_stated: "observed", goal_checked: "excellent", unknown: "observed" }, analysis: "óqituvchi", extra: 1 },
      conclusion: { analysis: "   " },
      hacker: { analysis: "x" },
    });
    expect(clean).toEqual({ goals: { indicators: { goal_stated: "observed" }, analysis: "ó".normalize("NFC") + "qituvchi" } });
    expect(sanitizeAnswers(MAP, null)).toEqual({});
    expect(sanitizeAnswers(MAP, [1, 2])).toEqual({});
  });

  it("bo'lim kamchiligi: baholanmagan ko'rsatkich, qisqa tahlil va yetishmagan dalil (bazadagi po_missing_sections kabi)", () => {
    expect(sectionGaps(MAP, {}, [])).toEqual([
      { code: "goals", unratedIndicators: 2, analysisShortBy: 10, evidenceMissing: 1 },
      { code: "conclusion", unratedIndicators: 0, analysisShortBy: 5, evidenceMissing: 0 },
    ]);
    const answers = { goals: { indicators: { goal_stated: "observed", goal_checked: "not_applicable" }, analysis: "Yetarlicha uzun tahlil" }, conclusion: { analysis: "Xulosa" } } as const;
    expect(sectionGaps(MAP, answers, [{ section_code: "goals" }])).toEqual([]);
    expect(sectionGaps(MAP, answers, [{ section_code: null }]).map((gap) => gap.code)).toEqual(["goals"]);
  });
});

describe("P moduli: bosqich darsda bo'lmagan bo'lim", () => {
  it("kuzatuv bo'limida — faqat asoslash (≥ 40 belgi) talab qilinadi; xulosa bo'limida belgi e'tiborga olinmaydi", () => {
    const reason = "Bu nazorat darsi edi: maqsad e'lon qilinmadi, dars yozma ishga bag'ishlangan.";
    expect(sanitizeAnswers(MAP, { goals: { skipped: true, analysis: reason }, conclusion: { skipped: true } })).toEqual({ goals: { skipped: true, analysis: reason } });
    expect(sectionGaps(MAP, { goals: { skipped: true, analysis: "Qisqa" } }, []).map((gap) => [gap.code, gap.analysisShortBy])).toEqual([
      ["goals", SKIP_REASON_MIN - 5],
      ["conclusion", 5],
    ]);
    expect(sectionGaps(MAP, { goals: { skipped: true, analysis: reason }, conclusion: { analysis: "Xulosa" } }, [])).toEqual([]);
    expect(sectionGaps(MAP, { goals: { skipped: true, analysis: reason }, conclusion: { skipped: true } as never }, [])[0]?.code).toBe("conclusion");
  });
});

describe("P moduli: baholash hisobi", () => {
  it("foiz = Σ vazn × daraja/4 (bazadagi hisob bilan bir xil); to'liq bo'lmagan yoki noto'g'ri ball — null", () => {
    expect(scorePercent(RUBRIC, { evidence_quality: 3, conclusion_quality: 2 })).toBe(65);
    expect(scorePercent(RUBRIC, { evidence_quality: 4, conclusion_quality: 4 })).toBe(100);
    expect(scorePercent(RUBRIC, { evidence_quality: 1, conclusion_quality: 1 })).toBe(25);
    expect(scorePercent(RUBRIC, { evidence_quality: 3 })).toBeNull();
    expect(scorePercent(RUBRIC, { evidence_quality: 3, conclusion_quality: 5 })).toBeNull();
    expect(scorePercent(RUBRIC, { evidence_quality: 2.5, conclusion_quality: 2 })).toBeNull();
    expect(scorePercent(RUBRIC, { evidence_quality: 3, conclusion_quality: 2, extra: 1 })).toBeNull();
  });

  it("natija darajasi — kamayish tartibidagi birinchi mos band", () => {
    expect(bandIndex(RUBRIC, 100)).toBe(0);
    expect(bandIndex(RUBRIC, 88)).toBe(0);
    expect(bandIndex(RUBRIC, 87.99)).toBe(1);
    expect(bandIndex(RUBRIC, 65)).toBe(2);
    expect(bandIndex(RUBRIC, 0)).toBe(3);
  });
});

describe("P moduli: vaqt, matn va maydonlar", () => {
  it("vaqt belgisi: soniya ↔ m:ss / h:mm:ss", () => {
    expect(formatTimestamp(0)).toBe("0:00");
    expect(formatTimestamp(515)).toBe("8:35");
    expect(formatTimestamp(3723)).toBe("1:02:03");
    expect(formatTimestamp(-4)).toBe("0:00");
    expect(parseTimestamp("8:35")).toBe(515);
    expect(parseTimestamp("08:35")).toBe(515);
    expect(parseTimestamp("1:02:03")).toBe(3723);
    expect(parseTimestamp(" 42 ")).toBe(42);
    for (const bad of ["8:75", "1:60:00", "abc", "", "8:5", "-3"]) expect(parseTimestamp(bad)).toBeNull();
  });

  it("4 tilda matn: o'z tili, bo'lmasa o'zbekcha; kirill — lotindan transliteratsiya", () => {
    const text = { uz: "Dars maqsadi", ru: "Цель урока" };
    expect(pickText(text, "ru")).toBe("Цель урока");
    expect(pickText(text, "en")).toBe("Dars maqsadi");
    expect(pickText(text, "uz-Cyrl")).toBe("Дарс мақсади");
    expect(pickText({ ru: "Только" }, "en")).toBe("");
    expect(pickText(null, "uz")).toBe("");
  });

  it("dars maydonlari: chegaralar va birinchi noto'g'ri maydon", () => {
    const form = (values: Record<string, string>) => {
      const data = new FormData();
      for (const [key, value] of Object.entries({ title: "Unli tovushlar", grade: "1", topic: "Unlilar", lessonType: "new_knowledge", objective: "Unli tovushlarni ajrata oladi", ...values })) data.set(key, value);
      return data;
    };
    const ok = parseLessonFields(form({}));
    expect(ok).toEqual({
      ok: true,
      value: { title: "Unli tovushlar", subject: "Ona tili", grade: 1, topic: "Unlilar", lessonType: "new_knowledge", objective: "Unli tovushlarni ajrata oladi", description: null, instructions: null, mapId: null, rubricId: null, expectedMinutes: null },
    });
    expect(parseLessonFields(form({ title: "ab" }))).toEqual({ ok: false, error: "title" });
    expect(parseLessonFields(form({ grade: "5" }))).toEqual({ ok: false, error: "grade" });
    expect(parseLessonFields(form({ lessonType: "lecture" }))).toEqual({ ok: false, error: "lessonType" });
    expect(parseLessonFields(form({ objective: "qisqa" }))).toEqual({ ok: false, error: "objective" });
    expect(parseLessonFields(form({ mapId: "not-a-uuid" }))).toEqual({ ok: false, error: "mapId" });
    expect(isUuid("3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f")).toBe(true);
    expect(isUuid("3F1C2D4E-5A6B-4C7D-8E9F-0A1B2C3D4E5F")).toBe(false);
  });
});

describe("P moduli: yuklanayotgan fayl turi tekshiruvi", () => {
  const run = async (kind: "video" | "poster", chunks: Uint8Array[], declared: number) => {
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    });
    const reader = source.pipeThrough(signatureGuard(kind, declared)).getReader();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return total;
      total += value.byteLength;
    }
  };
  const mp4 = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), 0, 0, 2, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

  it("MP4 (ftyp) va PNG o'tadi, bo'laklarga bo'lingan sarlavha ham", async () => {
    expect(await run("video", [mp4.subarray(0, 5), mp4.subarray(5)], mp4.byteLength)).toBe(mp4.byteLength);
    expect(await run("poster", [png], png.byteLength)).toBe(png.byteLength);
  });

  it("noto'g'ri imzo, e'lon qilinganidan katta tana va juda kichik fayl rad etiladi", async () => {
    await expect(run("video", [png], png.byteLength)).rejects.toThrow("unexpected file signature");
    await expect(run("poster", [mp4], mp4.byteLength)).rejects.toThrow("unexpected file signature");
    await expect(run("video", [mp4, mp4], mp4.byteLength)).rejects.toThrow("body larger than declared");
    await expect(run("video", [mp4.subarray(0, 6)], 6)).rejects.toThrow("file too small");
  });
});

describe("P moduli: video Range sarlavhasi (D-68)", () => {
  it("faqat bitta oraliq Storage'ga uzatiladi; bo'sh, bir nechta yoki boshqa birlik — to'liq fayl", () => {
    expect(forwardableRange("bytes=0-99")).toBe("bytes=0-99");
    expect(forwardableRange("bytes=1000-")).toBe("bytes=1000-");
    expect(forwardableRange("bytes=-500")).toBe("bytes=-500");
    for (const value of [null, "", "bytes=-", "bytes=0-1,5-9", "items=0-9", "bytes= 0-9", "bytes=a-b"]) {
      expect(forwardableRange(value), String(value)).toBeNull();
    }
  });
});

describe("P moduli: server amali tashlansa forma yo'qolmaydi", () => {
  it("xato natijaga aylanadi: urinish soni oshadi, kiritilgan qiymatlar qaytadi", async () => {
    const failing = resilient<{ attempt: number; error?: string; values?: Record<string, string> }>(async () => {
      throw new TypeError("Failed to fetch");
    });
    const form = new FormData();
    form.set("title", "Dars nomi");
    form.set("file", new Blob(["x"]));
    expect(await failing({ attempt: 2 }, form)).toEqual({ attempt: 3, error: "failed", saved: undefined, values: { title: "Dars nomi" } });
    const ok = resilient<{ attempt: number; error?: string }>(async (previous) => ({ attempt: previous.attempt + 1 }));
    expect(await ok({ attempt: 0 }, new FormData())).toEqual({ attempt: 1 });
  });

  it("muvaffaqiyatli amaldan keyingi redirect xato deb ushlanmaydi (qayta tashlanadi)", async () => {
    const redirecting = resilient<{ attempt: number; error?: string }>(async () => redirect("/uz/observation/manage"));
    await expect(redirecting({ attempt: 0 }, new FormData())).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) });
  });
});

describe("P moduli: javoblarni solishtirish (yo'qolgan javobdan keyin)", () => {
  it("kalitlar tartibi ahamiyatsiz, qiymat farqi — farq", () => {
    expect(canonicalJson({ b: { y: 1, x: "a" }, a: [2, 1] })).toBe(canonicalJson({ a: [2, 1], b: { x: "a", y: 1 } }));
    expect(canonicalJson({ a: [1, 2] })).not.toBe(canonicalJson({ a: [2, 1] }));
    expect(canonicalJson({ a: "x", b: undefined })).toBe(canonicalJson({ a: "x" }));
    expect(canonicalJson({ goal: { analysis: "matn" } })).not.toBe(canonicalJson({ goal: { analysis: "matn!" } }));
  });
});

describe("P moduli: baholovchi navbati kursori (TD-2)", () => {
  it("vaqt mikrosoniyagacha saqlanadi; noto'g'ri kursor — null (birinchi sahifa)", () => {
    const item = { submittedAt: "2026-12-02T14:49:33.532123+00:00", submissionId: "0f8f2c1e-5b1a-4c55-9a51-2d1f3c4b5a6e" };
    const encoded = formatQueueCursor(item);
    expect(parseQueueCursor(encoded)).toEqual({ at: item.submittedAt, id: item.submissionId });
    expect(parseQueueCursor(decodeURIComponent(encodeURIComponent(encoded)))).toEqual({ at: item.submittedAt, id: item.submissionId });
    for (const bad of [undefined, "", "~", "abc~0f8f2c1e-5b1a-4c55-9a51-2d1f3c4b5a6e", "foo 1~0f8f2c1e-5b1a-4c55-9a51-2d1f3c4b5a6e", "2~0f8f2c1e-5b1a-4c55-9a51-2d1f3c4b5a6e", `${item.submittedAt}~not-a-uuid`, ["a", "b"]]) {
      expect(parseQueueCursor(bad), String(bad)).toBeNull();
    }
  });
});

describe("P moduli: javoblarni saqlash so'rovi (doimiy manzil, keepalive)", () => {
  it("to'g'ri tana qabul qilinadi; at va unacknowledged ixtiyoriy", () => {
    expect(parseSaveRequest({ answers: { goal: { analysis: "x" } }, at: 12.7, revision: 3, unacknowledged: [{ goal: { analysis: "y" } }] })).toEqual({
      answers: { goal: { analysis: "x" } },
      at: 12.7,
      revision: 3,
      unacknowledged: [{ goal: { analysis: "y" } }],
    });
    expect(parseSaveRequest({ answers: {}, revision: 0 })).toEqual({ answers: {}, at: null, revision: 0, unacknowledged: [] });
    expect(parseSaveRequest({ answers: {}, revision: 0, unacknowledged: null })?.unacknowledged).toEqual([]);
  });
  it("noto'g'ri shakl rad etiladi", () => {
    for (const bad of [
      null,
      [],
      "x",
      { answers: [], revision: 0 },
      { answers: null, revision: 0 },
      { answers: {}, revision: -1 },
      { answers: {}, revision: 1.5 },
      { answers: {}, revision: "1" },
      { answers: {}, revision: Number.MAX_SAFE_INTEGER + 1 },
      { answers: {}, revision: 0, at: "5" },
      { answers: {}, revision: 0, at: Number.NaN },
      { answers: {}, revision: 0, unacknowledged: {} },
      { answers: {}, revision: 0, unacknowledged: "x" },
      { answers: {}, revision: 0, unacknowledged: [{}, "x"] },
      { answers: {}, revision: 0, unacknowledged: [{}, {}, {}, {}] },
    ]) {
      expect(parseSaveRequest(bad), JSON.stringify(bad)).toBeNull();
    }
  });
  it("videodagi joy butun songa va chegaraga keltiriladi", () => {
    expect(clampPosition(12.9)).toBe(12);
    expect(clampPosition(-3)).toBe(0);
    expect(clampPosition(10 ** 9)).toBe(21600);
    expect(clampPosition(Number.POSITIVE_INFINITY)).toBeNull();
    expect(clampPosition("5")).toBeNull();
  });
});

describe("P moduli: so'rovlar chegarasi (TD-9)", async () => {
  const { OBSERVATION_LIMITS, ruleForFunction, SlidingWindowLimiter } = await import("@/lib/observation/rate-limit");
  const rule = { name: "t", limit: 3, windowMs: 60_000 };

  it("chegaragacha ruxsat, keyin rad (hisob oshmaydi) va kutish vaqti", () => {
    let now = 1_000_000;
    const limiter = new SlidingWindowLimiter(100, () => now);
    expect([1, 2, 3].map(() => limiter.take(rule, "u1").ok)).toEqual([true, true, true]);
    const denied = limiter.take(rule, "u1");
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.retryAfterMs).toBeGreaterThanOrEqual(1000);
    // Boshqa foydalanuvchi va boshqa qoida mustaqil.
    expect(limiter.take(rule, "u2").ok).toBe(true);
    expect(limiter.take({ ...rule, name: "other" }, "u1").ok).toBe(true);
    now += 30_000;
    expect(limiter.take(rule, "u1").ok).toBe(false);
  });

  it("oyna sirpanadi: oldingi oyna vazni kamaygach yana ruxsat; ikki oynadan keyin to'liq tiklanadi", () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter(100, () => now);
    for (let index = 0; index < 3; index += 1) limiter.take(rule, "u");
    now = 60_000 + 40_000; // keyingi oynaning 2/3 qismi: oldingi 3 × 1/3 = 1 → 2 ta joy
    expect(limiter.take(rule, "u").ok).toBe(true);
    expect(limiter.take(rule, "u").ok).toBe(true);
    expect(limiter.take(rule, "u").ok).toBe(false);
    now = 10 * 60_000;
    expect([1, 2, 3].map(() => limiter.take(rule, "u").ok)).toEqual([true, true, true]);
  });

  it("kalitlar soni cheklangan (eng uzoq ishlatilmagani o'chadi)", () => {
    const limiter = new SlidingWindowLimiter(5, () => 0);
    for (let index = 0; index < 20; index += 1) limiter.take(rule, `u${index}`);
    expect(limiter.size).toBe(5);
  });

  it("oddiy ish chegaraga urilmaydi: avtosaqlash 1,5 s kechikish bilan daqiqasiga 40 marta", () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter(100, () => now);
    for (let index = 0; index < 400; index += 1) {
      expect(limiter.take(OBSERVATION_LIMITS.save, "talaba").ok).toBe(true);
      now += 1_500;
    }
  });

  it("baza funksiyasi → chegara", () => {
    expect(ruleForFunction("po_save_position").name).toBe("position");
    expect(ruleForFunction("po_add_note").name).toBe("note");
    expect(ruleForFunction("po_delete_note").name).toBe("note");
    expect(ruleForFunction("po_submit_observation").name).toBe("workflow");
    expect(ruleForFunction("po_review_submission").name).toBe("review");
    expect(ruleForFunction("po_save_lesson").name).toBe("manage");
    expect(ruleForFunction("po_set_map_status").name).toBe("manage");
  });
});

describe("P moduli: video davomiyligi va kutilgan dars vaqti (TD-5)", () => {
  it("farq kutilgan vaqtning 10 foizidan (kamida 3 daqiqa) katta bo'lsa — ogohlantirish", () => {
    expect(durationMismatch(6, 45)).toEqual({ kind: "short", videoSeconds: 6, expectedMinutes: 45 });
    // 45 daqiqa uchun chegara max(3, 4,5) = 4,5 daqiqa: 4 daqiqa farq — yo'q, 5 daqiqa — bor.
    expect(durationMismatch(41 * 60, 45)).toBeNull();
    expect(durationMismatch(40 * 60, 45)?.kind).toBe("short");
    expect(durationMismatch(50 * 60, 45)?.kind).toBe("long");
    expect(durationMismatch(47 * 60, 45)).toBeNull();
    // Qisqa dars: chegara kamida 3 daqiqa.
    expect(durationMismatch(8 * 60, 10)).toBeNull();
    expect(durationMismatch(6 * 60, 10)?.kind).toBe("short");
  });
  it("metadata yo'q yoki kutilgan vaqt kiritilmagan — ogohlantirish yo'q, xato ham yo'q", () => {
    expect(durationMismatch(null, 45)).toBeNull();
    expect(durationMismatch(600, null)).toBeNull();
    expect(durationMismatch(Number.NaN, 45)).toBeNull();
    expect(durationMismatch(0, 45)).toBeNull();
  });
  it("forma: kutilgan davomiylik ixtiyoriy, 5–240 butun son", () => {
    const form = (expected: string) => {
      const data = new FormData();
      for (const [name, value] of Object.entries({ title: "Dars nomi", grade: "1", topic: "Mavzu", lessonType: "new_knowledge", objective: "Maqsad matni yetarli uzun", expectedMinutes: expected })) {
        data.set(name, value);
      }
      return parseLessonFields(data);
    };
    const ok = form("45");
    expect(ok.ok && ok.value.expectedMinutes).toBe(45);
    const empty = form("");
    expect(empty.ok && empty.value.expectedMinutes).toBeNull();
    for (const bad of ["4", "241", "45.5", "-5", "abc", "1e2"]) expect(form(bad)).toEqual({ ok: false, error: "expectedMinutes" });
  });
});

describe("P moduli: yuklash davomiyligi bahosi (TD-1)", async () => {
  const { uploadForecast, UPLOAD_SERVER_LIMIT_MS } = await import("@/lib/observation/shared");
  it("boshida (3 soniyagacha yoki ma'lumotsiz) baholanmaydi", () => {
    expect(uploadForecast(1000, 10_000, 2000)).toBeNull();
    expect(uploadForecast(0, 10_000, 10_000)).toBeNull();
    expect(uploadForecast(20_000, 10_000, 10_000)).toBeNull();
  });
  it("qolgan vaqt joriy tezlik bo'yicha; server chegarasining 90 foizidan oshsa — ogohlantirish", () => {
    const fast = uploadForecast(50, 100, 10_000)!;
    expect(fast.remainingMs).toBe(10_000);
    expect(fast.exceedsLimit).toBe(false);
    const slow = uploadForecast(10, 100, 30_000)!; // jami 300 s
    expect(slow.totalMs).toBe(300_000);
    expect(slow.exceedsLimit).toBe(true);
    expect(UPLOAD_SERVER_LIMIT_MS).toBe(300_000);
    expect(uploadForecast(100, 1000, 26_000)!.exceedsLimit).toBe(false); // 260 s < 270 s
  });
});

describe("P moduli: maʼlumot yuklanmasa — sabab va jurnal (modul bazada yoʻq)", () => {
  /** PostgREST so'rov quruvchisining soddalashtirilgan o'rinbosari: zanjirning oxirida berilgan natijani qaytaradi. */
  function session(result: { data: unknown; error: unknown }) {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "order", "limit", "eq"]) builder[method] = () => builder;
    builder.then = (resolve: (value: unknown) => unknown) => resolve(result);
    return { from: () => builder, rpc: async () => result } as never;
  }

  it("jadval yoʻq (PGRST205) — `notInstalled`; jurnalda faqat kod, xato matni emas", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadLessons(session({ data: null, error: { code: "PGRST205", message: "Could not find the table 'public.po_lessons' in the schema cache" } }), { status: "published" });
    expect(result).toEqual({ ok: false, reason: "notInstalled" });
    expect(log).toHaveBeenCalledWith("[pilla-web] observation.load.loadLessons code=PGRST205");
    expect(String(log.mock.calls)).not.toContain("po_lessons' in the schema");
    log.mockRestore();
  });

  it("funksiya yoʻq (PGRST202) — `notInstalled`; boshqa xato yoki boʻsh javob — `failed`", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadReviewCounts(session({ data: null, error: { code: "PGRST202" } }))).toEqual({ ok: false, reason: "notInstalled" });
    expect(await loadReviewCounts(session({ data: null, error: { code: "42501" } }))).toEqual({ ok: false, reason: "failed" });
    expect(await loadReviewCounts(session({ data: [], error: null }))).toEqual({ ok: false, reason: "failed" });
    expect(log).toHaveBeenLastCalledWith("[pilla-web] observation.load.loadReviewCounts code=empty");
    log.mockRestore();
  });

  it("bir nechta natija: birortasi `notInstalled` boʻlsa — shu; hammasi muvaffaqiyatli yoki yoʻq — undefined", () => {
    expect(unavailableReason({ ok: true }, { ok: false, reason: "failed" }, { ok: false, reason: "notInstalled" })).toBe("notInstalled");
    expect(unavailableReason({ ok: false, reason: "failed" }, null)).toBe("failed");
    expect(unavailableReason({ ok: true }, undefined)).toBeUndefined();
  });

  it("xabar 4 tilda bor va «birozdan keyin yangilang» dan farq qiladi", () => {
    for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
      const errors = (JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as { Observation: { errors: Record<string, string> } }).Observation.errors;
      expect(errors.notInstalled?.length).toBeGreaterThan(20);
      expect(errors.notInstalled).not.toBe(errors.unavailable);
    }
  });
});
