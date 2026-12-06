import {
  type ExerciseFields,
  isSection,
  KINDS,
  type LectureFields,
  parseExerciseForm,
  parseLectureForm,
  parseTestForm,
  type Section,
  type TestFields,
} from "./shared.ts";

/**
 * L moduli kontent paketi (`content/linguistics/L-XX.json`): mavzular, ularning mashqlari va mavzu testlari.
 * Mashqlar muallif shaklida yoziladi (muharrir formasidagi kabi): tartiblash — to'g'ri tartibdagi bo'laklar, so'z
 * belgilash — `*so'z*` belgili matn, bo'sh joy — har bo'sh joy uchun qabul qilinadigan javoblar, moslashtirish —
 * juftliklar. Tekshiruv muharrir formasi bilan aynan bir xil (`parseLectureForm`, `parseExerciseForm`,
 * `parseTestForm`): paket qabul qilingan bo'lsa, u UI orqali ham kiritilishi mumkin edi. Baza yakuniy tekshiruvchi.
 */
export interface PackExercise {
  code: string;
  kind: (typeof KINDS)[number];
  prompt: string;
  difficulty: 1 | 2 | 3;
  explanation: string;
  audience: "practice" | "test";
  options?: string[];
  correct?: number[];
  accepted?: string[];
  pairs?: [string, string][];
  distractors?: string[];
  items?: string[];
  markup?: string;
  blanks?: string[][];
}

export interface PackTopic {
  code: string;
  position: number;
  title: string;
  objective: string;
  source_type: string;
  source_ref: string;
  body: string;
  exercises: PackExercise[];
  test?: { code: string; title: string; description: string; purpose: string; items: string[] };
}

export interface Pack {
  section: string;
  number: string;
  topics: PackTopic[];
}

export interface PreparedTopic {
  code: string;
  lecture: LectureFields;
  exercises: { code: string; fields: ExerciseFields }[];
  test: { code: string; fields: TestFields; items: string[] } | null;
}

type Entries = [string, string][];

const toForm = (entries: Entries) => {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
};

/** Muallif shaklidagi mashq → muharrir formasi maydonlari. */
export function exerciseEntries(section: string, lectureId: string, exercise: PackExercise): Entries {
  const entries: Entries = [
    ["section", section],
    ["kind", exercise.kind],
    ["prompt", exercise.prompt],
    ["explanation", exercise.explanation ?? ""],
    ["difficulty", String(exercise.difficulty)],
    ["source_type", "ai"],
    ["source_ref", ""],
    ["audience", exercise.audience ?? "practice"],
    ["lecture", lectureId],
    ["code", exercise.code],
  ];
  switch (exercise.kind) {
    case "single":
    case "multiple":
      for (const option of exercise.options ?? []) entries.push(["option", option]);
      for (const index of exercise.correct ?? []) entries.push(["correct", String(index)]);
      break;
    case "text":
      entries.push(["accepted", (exercise.accepted ?? []).join("\n")]);
      break;
    case "matching":
      for (const [left, right] of exercise.pairs ?? []) entries.push(["pair_left", left], ["pair_right", right]);
      entries.push(["distractors", (exercise.distractors ?? []).join("\n")]);
      break;
    case "ordering":
      entries.push(["ordering", (exercise.items ?? []).join("\n")]);
      break;
    case "words":
      entries.push(["words", exercise.markup ?? ""]);
      break;
    case "fill":
      entries.push(["blanks", (exercise.blanks ?? []).map((blank) => blank.join(" / ")).join("\n")]);
      break;
  }
  return entries;
}

// Tekshiruv vaqtida mavzu id'si hali yo'q: shakli to'g'ri o'rinbosar (haqiqiy id importda qo'yiladi).
const LECTURE_PLACEHOLDER = "00000000-0000-4000-8000-000000000000";

/** Paketni tekshiradi: har bir mavzu, mashq va test muharrir qoidalaridan o'tadi; kodlar takrorlanmaydi. */
export function preparePack(pack: Pack, seen = new Set<string>()): { ok: true; section: Section; topics: PreparedTopic[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  // Faqat kod shakli: bo'lim bazada (`lg_sections`) bo'lishi va faol bo'lishini import paytida baza tekshiradi.
  if (!isSection(pack.section)) return { ok: false, errors: [`bo'lim kodi noto'g'ri: ${String(pack.section)}`] };
  const section = pack.section;
  const unique = (code: string) => {
    if (seen.has(code)) errors.push(`kod takrorlangan: ${code}`);
    seen.add(code);
  };
  const topics: PreparedTopic[] = [];
  for (const topic of pack.topics ?? []) {
    unique(topic.code);
    const lecture = parseLectureForm(
      toForm([
        ["section", section],
        ["title", topic.title],
        ["body", topic.body],
        ["position", String(topic.position)],
        ["objective", topic.objective],
        ["source_type", topic.source_type],
        ["source_ref", topic.source_ref ?? ""],
        ["code", topic.code],
      ]),
    );
    if (!lecture.ok) {
      errors.push(`${topic.code}: mavzu maydoni noto'g'ri — ${lecture.field}`);
      continue;
    }
    const exercises: PreparedTopic["exercises"] = [];
    for (const exercise of topic.exercises ?? []) {
      unique(exercise.code);
      if (!exercise.code.startsWith(`${topic.code}-`)) errors.push(`${exercise.code}: mashq kodi mavzu kodidan boshlanishi kerak (${topic.code})`);
      const parsed = parseExerciseForm(toForm(exerciseEntries(section, LECTURE_PLACEHOLDER, exercise)));
      if (!parsed.ok) errors.push(`${exercise.code}: mashq maydoni noto'g'ri — ${parsed.field}`);
      else exercises.push({ code: exercise.code, fields: parsed.value });
    }
    let test: PreparedTopic["test"] = null;
    if (topic.test) {
      unique(topic.test.code);
      const own = new Set(exercises.map((exercise) => exercise.code));
      const missing = topic.test.items.filter((code) => !own.has(code));
      if (missing.length > 0) errors.push(`${topic.test.code}: testda mavzuda yo'q mashq — ${missing.join(", ")}`);
      // Savollar id'lari importda qo'yiladi; bu yerda shakl va doira tekshiriladi.
      const parsed = parseTestForm(
        toForm([
          ["title", topic.test.title],
          ["description", topic.test.description],
          ["purpose", topic.test.purpose],
          ["time_limit", ""],
          ["section", section],
          ["lecture", LECTURE_PLACEHOLDER],
          ["code", topic.test.code],
        ]),
      );
      if (!parsed.ok) errors.push(`${topic.test.code}: test maydoni noto'g'ri — ${parsed.field}`);
      else if (topic.test.purpose === "pre" || topic.test.purpose === "post") errors.push(`${topic.test.code}: paket orqali faqat qayta topshiriladigan testlar (dastlabki/yakuniy — tadqiqotchi tuzadi)`);
      else test = { code: topic.test.code, fields: parsed.value, items: topic.test.items };
    }
    topics.push({ code: topic.code, lecture: lecture.value, exercises, test });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, section, topics };
}

/**
 * Umumiy takrorlash testlari (`content/linguistics/exams.json`): bir nechta bo'lim mashqlaridan, bo'lim va mavzuga
 * bog'lanmagan. Faqat qayta topshiriladigan (`practice`) — dastlabki/yakuniy (pre/post) testlar tadqiqot vositasi,
 * ularni tadqiqotchi UI orqali tuzadi. Savollar paketlardagi mashq kodlari bo'yicha; har bir kod mavjud bo'lishi shart.
 */
export interface ExamsFile {
  exams: { code: string; title: string; description: string; purpose: string; timeLimit: number | null; items: string[] }[];
}

export interface PreparedExam {
  code: string;
  fields: TestFields;
  items: string[];
}

export function prepareExams(file: ExamsFile, exerciseCodes: ReadonlySet<string>, seen = new Set<string>()): { ok: true; exams: PreparedExam[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const exams: PreparedExam[] = [];
  if (!Array.isArray(file.exams) || file.exams.length === 0) return { ok: false, errors: ["exams: bo'sh"] };
  for (const exam of file.exams) {
    if (seen.has(exam.code)) errors.push(`${exam.code}: kod takrorlangan`);
    seen.add(exam.code);
    const missing = exam.items.filter((code) => !exerciseCodes.has(code));
    if (missing.length > 0) errors.push(`${exam.code}: paketlarda yo'q mashq — ${missing.join(", ")}`);
    if (new Set(exam.items).size !== exam.items.length) errors.push(`${exam.code}: savol takrorlangan`);
    const parsed = parseTestForm(
      toForm([
        ["title", exam.title],
        ["description", exam.description],
        ["purpose", exam.purpose],
        ["time_limit", exam.timeLimit === null ? "" : String(exam.timeLimit)],
        ["section", ""],
        ["lecture", ""],
        ["code", exam.code],
      ]),
    );
    if (!parsed.ok) errors.push(`${exam.code}: test maydoni noto'g'ri — ${parsed.field}`);
    else if (exam.purpose !== "practice") errors.push(`${exam.code}: faqat qayta topshiriladigan test (dastlabki/yakuniy — tadqiqotchi tuzadi)`);
    else if (exam.items.length < 2 || exam.items.length > 100) errors.push(`${exam.code}: savollar soni 2–100`);
    else exams.push({ code: exam.code, fields: parsed.value, items: exam.items });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, exams };
}
