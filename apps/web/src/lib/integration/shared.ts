import { z } from "zod";

/**
 * I moduli — Fanlararo integratsiya (integratsiyalashgan darslar): brauzer va server uchun umumiy turlar, ro'yxatlar
 * va forma tahlili. Ro'yxatlar va chegaralar bazadagi qoidalar bilan bir xil (20261204100000_innovative_lessons.sql:
 * `private.il_subjects`, `il_methods`, `il_*_valid`); baza yakuniy tekshiruvchi.
 */
export const SUBJECTS = [
  "mother_tongue",
  "reading",
  "mathematics",
  "natural_science",
  "world_around",
  "upbringing",
  "fine_arts",
  "music",
  "technology",
  "physical_education",
  "foreign_language",
  "informatics",
  "history",
  "geography",
] as const;
export type Subject = (typeof SUBJECTS)[number];

export const METHODS = [
  "brainstorming",
  "cluster",
  "venn_diagram",
  "insert",
  "role_play",
  "didactic_game",
  "project",
  "problem_situation",
  "case_study",
  "pair_work",
  "group_work",
  "experiment",
  "discussion",
  "demonstration",
] as const;
export type Method = (typeof METHODS)[number];

export const LESSON_STATUSES = ["draft", "submitted", "returned", "approved"] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const LIMITS = {
  title: { min: 3, max: 200 },
  topic: 300,
  objective: 2000,
  /** Topshirish uchun maqsadning eng kam uzunligi (bazada ham). */
  objectiveToSubmit: 10,
  subjects: { min: 2, max: 5 },
  grade: { min: 1, max: 11 },
  competencies: 12,
  competency: 200,
  stages: 12,
  stageTitle: 200,
  stageMinutes: { min: 1, max: 90 },
  activities: 2000,
  methodsPerStage: 6,
  materials: 20,
  materialTitle: 200,
  url: 500,
  note: 1000,
  comment: { min: 10, max: 2000 },
} as const;

export interface Stage {
  title: string;
  minutes: number;
  activities: string;
  methods: Method[];
}

export interface Material {
  title: string;
  url: string | null;
  note: string;
}

export interface LessonFields {
  title: string;
  grade: number;
  subjects: Subject[];
  topic: string;
  objective: string;
  competencies: string[];
  stages: Stage[];
  materials: Material[];
}

export type LessonField = "title" | "grade" | "subjects" | "topic" | "objective" | "competencies" | "stages" | "materials";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Bo'sh joylardan tozalangan matn uzunligi chegarada (bazadagi `il_text_ok` kabi). */
const text = (min: number, max: number) => z.string().trim().min(min).max(max);

const stageSchema = z
  .object({
    title: text(1, LIMITS.stageTitle),
    minutes: z.number().int().min(LIMITS.stageMinutes.min).max(LIMITS.stageMinutes.max),
    activities: z.string().max(LIMITS.activities),
    methods: z
      .array(z.enum(METHODS))
      .max(LIMITS.methodsPerStage)
      .refine((items) => new Set(items).size === items.length),
  })
  .strict();

const materialSchema = z
  .object({
    title: text(1, LIMITS.materialTitle),
    url: z.preprocess(
      (value) => (value === undefined || (typeof value === "string" && value.trim() === "") ? null : value),
      z
        .string()
        .trim()
        .max(LIMITS.url)
        .regex(/^https?:\/\/[^\s<>"]+$/)
        .nullable(),
    ),
    note: z.string().max(LIMITS.note),
  })
  .strict();

const fieldSchemas = {
  title: text(LIMITS.title.min, LIMITS.title.max),
  grade: z.coerce.number().int().min(LIMITS.grade.min).max(LIMITS.grade.max),
  subjects: z
    .array(z.enum(SUBJECTS))
    .min(LIMITS.subjects.min)
    .max(LIMITS.subjects.max)
    .refine((items) => new Set(items).size === items.length),
  topic: z.string().trim().max(LIMITS.topic),
  objective: z.string().trim().max(LIMITS.objective),
  competencies: z.array(text(1, LIMITS.competency)).max(LIMITS.competencies),
  stages: z.array(stageSchema).max(LIMITS.stages),
  materials: z.array(materialSchema).max(LIMITS.materials),
} satisfies Record<LessonField, z.ZodType>;

const FIELD_ORDER: LessonField[] = ["title", "grade", "subjects", "topic", "objective", "competencies", "stages", "materials"];

function json(value: FormDataEntryValue | null): unknown {
  if (typeof value !== "string" || value === "") return [];
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** Kompetensiyalar: har biri yangi qatorda; bo'sh qatorlar tashlanadi. */
export function splitCompetencies(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/**
 * Forma qiymatlarini tekshiradi. Bosqichlar va materiallar formada JSON sifatida yuboriladi (dinamik ro'yxat).
 * Xato bo'lsa — birinchi xato maydon nomi (forma o'sha maydonga fokus qo'yadi).
 */
export function parseLessonForm(formData: FormData): { ok: true; value: LessonFields } | { ok: false; field: LessonField } {
  const raw: Record<LessonField, unknown> = {
    title: formData.get("title") ?? "",
    grade: formData.get("grade") ?? "",
    subjects: formData.getAll("subjects"),
    topic: formData.get("topic") ?? "",
    objective: formData.get("objective") ?? "",
    competencies: splitCompetencies(String(formData.get("competencies") ?? "")),
    stages: json(formData.get("stages")),
    materials: json(formData.get("materials")),
  };
  const value: Partial<LessonFields> = {};
  for (const field of FIELD_ORDER) {
    const parsed = fieldSchemas[field].safeParse(raw[field]);
    if (!parsed.success) return { ok: false, field };
    (value as Record<string, unknown>)[field] = parsed.data;
  }
  return { ok: true, value: value as LessonFields };
}

/** Bosqichlarning jami davomiyligi (daqiqa). */
export const totalMinutes = (stages: Pick<Stage, "minutes">[]) => stages.reduce((sum, stage) => sum + (Number.isFinite(stage.minutes) ? stage.minutes : 0), 0);

/** Reja muallif tomonidan tahrirlanadimi (bazadagi qoida bilan bir xil). */
export const isEditable = (status: LessonStatus) => status === "draft" || status === "returned";

/** `[id]` sahifalarini yig'ishda tayyorlash uchun namunaviy parametr (mavjud yozuv emas). */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

export type IntegrationError = "notFound" | "invalidState" | "stale" | "invalid" | "failed";

/** Baza xato kodi → interfeys xatosi (sabab matni foydalanuvchiga chiqmaydi). */
export function mapDatabaseError(code: string | undefined, hint?: string | null): IntegrationError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL002") return hint === "stale" ? "stale" : "invalidState";
  if (code === "22023" || code === "23514") return "invalid";
  return "failed";
}
