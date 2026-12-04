import { z } from "zod";

/**
 * L moduli — Lingvistik bilimlarni mustahkamlash: brauzer va server uchun umumiy turlar, ro'yxatlar va forma tahlili.
 * Ro'yxatlar va chegaralar bazadagi qoidalar bilan bir xil (20261205100000_linguistic_knowledge.sql: `private.lg_sections`,
 * `lg_source_types`, `lg_options_valid`, `lg_answer_key_valid`); baza yakuniy tekshiruvchi.
 */
export const SECTIONS = ["phonetics", "lexicology", "morphemics", "word_formation", "morphology", "syntax", "orthography", "punctuation"] as const;
export type Section = (typeof SECTIONS)[number];
export const isSection = (value: unknown): value is Section => typeof value === "string" && (SECTIONS as readonly string[]).includes(value);

/** Manba belgisi. AI yoki ekspert savoli hech qachon «rasmiy» deb belgilanmaydi (MODULE_SPECIFICATIONS, L). */
export const SOURCE_TYPES = ["official_open", "licensed", "expert", "ai"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
/** Manba havolasi majburiy bo'lgan turlar (bazada ham). */
export const SOURCE_REF_REQUIRED: readonly SourceType[] = ["official_open", "licensed"];

export const KINDS = ["single", "multiple", "text"] as const;
export type ExerciseKind = (typeof KINDS)[number];

export const CONTENT_STATUSES = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const LIMITS = {
  title: { min: 3, max: 200 },
  body: 50000,
  position: 999,
  prompt: { min: 3, max: 2000 },
  options: { min: 2, max: 8 },
  option: 300,
  accepted: 10,
  acceptedLength: 200,
  explanation: 2000,
  sourceRef: 300,
  textAnswer: 200,
} as const;

export interface LectureFields {
  section: Section;
  title: string;
  body: string;
  position: number;
}
export type LectureField = keyof LectureFields;

export interface ExerciseFields {
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  options: string[];
  /** single — indeks; multiple — o'sish tartibidagi indekslar; text — qabul qilinadigan javoblar. */
  answer: number | number[] | string[];
  explanation: string;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
}
export type ExerciseField = "section" | "kind" | "prompt" | "options" | "answer" | "explanation" | "difficulty" | "source_type" | "source_ref";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

export function parseLectureForm(formData: FormData): { ok: true; value: LectureFields } | { ok: false; field: LectureField } {
  const section = formData.get("section");
  if (!isSection(section)) return { ok: false, field: "section" };
  const title = text(LIMITS.title.min, LIMITS.title.max).safeParse(formData.get("title") ?? "");
  if (!title.success) return { ok: false, field: "title" };
  const body = text(1, LIMITS.body).safeParse(formData.get("body") ?? "");
  if (!body.success) return { ok: false, field: "body" };
  const position = z.coerce.number().int().min(0).max(LIMITS.position).safeParse(formData.get("position") || 0);
  if (!position.success) return { ok: false, field: "position" };
  return { ok: true, value: { section, title: title.data, body: body.data, position: position.data } };
}

/** Qatorlarga bo'lish: bo'sh qatorlar tashlanadi. */
export const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

/**
 * Mashq formasi. Variantlar — `option` maydonlari (tartib bilan), to'g'ri variant(lar) — `correct` (indekslar),
 * matnli mashqda qabul qilinadigan javoblar — `accepted` (har biri yangi qatorda).
 */
export function parseExerciseForm(formData: FormData): { ok: true; value: ExerciseFields } | { ok: false; field: ExerciseField } {
  const section = formData.get("section");
  if (!isSection(section)) return { ok: false, field: "section" };
  const kind = formData.get("kind");
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return { ok: false, field: "kind" };
  const prompt = text(LIMITS.prompt.min, LIMITS.prompt.max).safeParse(formData.get("prompt") ?? "");
  if (!prompt.success) return { ok: false, field: "prompt" };

  let options: string[] = [];
  let answer: ExerciseFields["answer"];
  if (kind === "text") {
    const accepted = lines(String(formData.get("accepted") ?? ""));
    if (accepted.length === 0 || accepted.length > LIMITS.accepted || accepted.some((item) => item.length > LIMITS.acceptedLength)) return { ok: false, field: "answer" };
    answer = accepted;
  } else {
    options = formData.getAll("option").map((value) => String(value).trim());
    if (options.length < LIMITS.options.min || options.length > LIMITS.options.max || options.some((option) => option === "" || option.length > LIMITS.option)) {
      return { ok: false, field: "options" };
    }
    const correct = [...new Set(formData.getAll("correct").map((value) => Number(value)))].filter((index) => Number.isInteger(index) && index >= 0 && index < options.length).sort((a, b) => a - b);
    if (kind === "single") {
      if (correct.length !== 1) return { ok: false, field: "answer" };
      answer = correct[0]!;
    } else {
      if (correct.length === 0) return { ok: false, field: "answer" };
      answer = correct;
    }
  }
  const explanation = z.string().trim().max(LIMITS.explanation).safeParse(formData.get("explanation") ?? "");
  if (!explanation.success) return { ok: false, field: "explanation" };
  const difficulty = Number(formData.get("difficulty"));
  if (difficulty !== 1 && difficulty !== 2 && difficulty !== 3) return { ok: false, field: "difficulty" };
  const sourceType = formData.get("source_type");
  if (typeof sourceType !== "string" || !(SOURCE_TYPES as readonly string[]).includes(sourceType)) return { ok: false, field: "source_type" };
  const sourceRef = String(formData.get("source_ref") ?? "").trim();
  if (sourceRef.length > LIMITS.sourceRef || (SOURCE_REF_REQUIRED.includes(sourceType as SourceType) && sourceRef.length < 3)) return { ok: false, field: "source_ref" };
  return {
    ok: true,
    value: { section, kind: kind as ExerciseKind, prompt: prompt.data, options, answer, explanation: explanation.data, difficulty, sourceType: sourceType as SourceType, sourceRef },
  };
}

/** Talaba javobi formadan: single — indeks, multiple — indekslar, text — matn. */
export function parseAnswer(kind: ExerciseKind, formData: FormData, optionCount: number): number | number[] | string | null {
  if (kind === "text") {
    const value = String(formData.get("answer") ?? "").trim();
    return value.length >= 1 && value.length <= LIMITS.textAnswer ? value : null;
  }
  const picked = [...new Set(formData.getAll("answer").map((value) => Number(value)))].filter((index) => Number.isInteger(index) && index >= 0 && index < optionCount).sort((a, b) => a - b);
  if (kind === "single") return picked.length === 1 ? picked[0]! : null;
  return picked.length > 0 ? picked : null;
}

/** Ma'ruza matni: bo'sh qator bilan ajratilgan xatboshilar (HTML emas — matn sifatida chiqariladi). */
export const paragraphs = (body: string) =>
  body
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** `[id]` sahifalarini yig'ishda tayyorlash uchun namunaviy parametr (mavjud yozuv emas). */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

export type LinguisticsError = "notFound" | "invalidState" | "stale" | "invalid" | "rate" | "failed";

/** Baza xato kodi → interfeys xatosi (sabab matni foydalanuvchiga chiqmaydi). */
export function mapDatabaseError(code: string | undefined, hint?: string | null): LinguisticsError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL002") return hint === "stale" ? "stale" : hint === "rate" ? "rate" : "invalidState";
  if (code === "22023" || code === "23514") return "invalid";
  return "failed";
}
