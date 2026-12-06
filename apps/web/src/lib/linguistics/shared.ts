import { z } from "zod";

/**
 * L moduli — Lingvistik bilimlarni mustahkamlash: brauzer va server uchun umumiy turlar, ro'yxatlar va forma tahlili.
 * Ro'yxatlar va chegaralar bazadagi qoidalar bilan bir xil (20261205100000_linguistic_knowledge.sql: `lg_source_types`;
 * 20261205110000_linguistic_tests.sql: sinovlar; 20261205120000_linguistic_topics.sql: `private.lg_sections`, `lg_options_valid`,
 * `lg_answer_valid`, kod qoidasi); baza yakuniy tekshiruvchi.
 */
/**
 * Bo'lim kodi. Bo'limlar ro'yxati bazada (`lg_sections`, 20261210100000_linguistic_admin_content.sql): Admin qo'shadi,
 * tartiblaydi, arxivlaydi. Bu yerda faqat kod shakli tekshiriladi (bazadagi CHECK bilan bir xil); bo'lim mavjudligi va
 * faolligini baza tekshiradi. Nomi va tartibi — `loadSectionCatalog` (server) orqali.
 */
export const SECTION_CODE_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;
export type Section = string;
export const isSection = (value: unknown): value is Section => typeof value === "string" && SECTION_CODE_PATTERN.test(value);

/** Manba belgisi. AI yoki ekspert savoli hech qachon «rasmiy» deb belgilanmaydi (MODULE_SPECIFICATIONS, L). */
export const SOURCE_TYPES = ["official_open", "licensed", "expert", "ai"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
/** Manba havolasi majburiy bo'lgan turlar (bazada ham). */
export const SOURCE_REF_REQUIRED: readonly SourceType[] = ["official_open", "licensed"];

/**
 * Mashq turlari: bitta / bir nechta to'g'ri variant, matnli javob, moslashtirish (guruhlash ham shu tur bilan: o'ng ustun —
 * guruhlar), tartiblash (harf, so'z, gap qismlari), bo'sh joyni to'ldirish, matndagi so'zni belgilash.
 */
export const KINDS = ["single", "multiple", "text", "matching", "ordering", "fill", "words"] as const;
export type ExerciseKind = (typeof KINDS)[number];

/** Bo'sh joy mashqi variantlari: bo'sh joylar soni (savol matnidagi `___` belgilari soniga teng). */
export interface FillOptions {
  blanks: number;
}
export const isFillOptions = (value: unknown): value is FillOptions =>
  typeof value === "object" && value !== null && Number.isInteger((value as FillOptions).blanks) && (value as FillOptions).blanks >= 1;

/** Qo'llanish doirasi: `practice` — bo'lim mashqlarida va sinovlarda; `test` — faqat sinovlarda (talabaga oldindan ko'rinmaydi). */
export const AUDIENCES = ["practice", "test"] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Moslashtirish mashqi variantlari: chap ustun bandlari va o'ng ustun javoblari. */
export interface MatchOptions {
  left: string[];
  right: string[];
}
export const isMatchOptions = (value: unknown): value is MatchOptions =>
  typeof value === "object" &&
  value !== null &&
  Array.isArray((value as MatchOptions).left) &&
  Array.isArray((value as MatchOptions).right) &&
  (value as MatchOptions).left.every((item) => typeof item === "string") &&
  (value as MatchOptions).right.every((item) => typeof item === "string");

/** Sinov maqsadi: mashq, mavzu diagnostikasi, dastlabki (pre) va yakuniy (post) sinov — pre/post bir marta topshiriladi. */
export const TEST_PURPOSES = ["practice", "diagnostic", "pre", "post"] as const;
export type TestPurpose = (typeof TEST_PURPOSES)[number];
export const ONCE_PURPOSES: readonly TestPurpose[] = ["pre", "post"];

/**
 * Kontent holati. `review` — «ekspert ko'rigida»: qoralama ekspertga ko'rish uchun yuborilgan (tahrirlanmaydi, talabaga
 * ko'rinmaydi). Bu ekspert tasdig'i emas — tasdiq alohida `expert_reviewed_*` belgisi. Qoralama ↔ ko'rik — har qanday
 * muharrir; nashr, nashrdan olish va arxiv — faqat Admin (bazada tekshiriladi).
 */
export const CONTENT_STATUSES = ["draft", "review", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
/** Matnni faqat qoralamada tahrirlash mumkin (ko'rikdagi kontent avval qoralamaga qaytariladi). */
export const isEditableStatus = (status: ContentStatus) => status === "draft";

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
  pairs: { min: 2, max: 8 },
  matchRight: { min: 2, max: 10 },
  testTitle: { min: 3, max: 200 },
  testDescription: 2000,
  testItems: 100,
  timeLimit: { min: 1, max: 300 },
  objective: 1000,
  ordering: { min: 2, max: 12 },
  orderingItem: 100,
  words: { min: 2, max: 80 },
  word: 60,
  blanks: { min: 1, max: 10 },
  blankAnswer: 100,
} as const;

/** Kontent kodi (content-templates/README.md): `L-01-03`, `L-01-03-Q05`, `DIAG-Q12`. */
export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

/** Savol matnidagi bo'sh joylar: 3 va undan ko'p tagchiziq. */
const BLANK = /_{3,}/g;
export const countBlanks = (prompt: string) => (prompt.match(BLANK) ?? []).length;
/** Talabaga ko'rsatish: har bo'sh joy raqamlanadi («___ (1)»), javob maydonlari shu raqamlar bilan nomlanadi. */
export const displayPrompt = (kind: ExerciseKind, prompt: string) => {
  if (kind !== "fill") return prompt;
  let index = 0;
  return prompt.replace(BLANK, (match) => `${match} (${++index})`);
};

export interface LectureFields {
  section: Section;
  title: string;
  body: string;
  position: number;
  /** O'quv maqsadi: mavzu oxirida talaba nimani bila oladi / qila oladi. */
  objective: string;
  sourceType: SourceType;
  sourceRef: string;
  code: string | null;
  /** Ota mavzu (kichik mavzu uchun): shu bo'limdagi yuqori darajali mavzu — bazada tekshiriladi. */
  parent: string | null;
}
export type LectureField = "section" | "title" | "body" | "position" | "objective" | "source_type" | "source_ref" | "code" | "parent";

export interface ExerciseFields {
  section: Section;
  kind: ExerciseKind;
  prompt: string;
  /** Variantlar; moslashtirishda — chap va o'ng ustunlar; tartiblashda — aralash bo'laklar; so'z belgilashda — matn so'zlari; bo'sh joyda — {blanks}. */
  options: string[] | MatchOptions | FillOptions;
  /**
   * single — indeks; multiple/words — o'sish tartibidagi indekslar; text — qabul qilinadigan javoblar; matching — har chap band
   * uchun o'ng ustun indeksi; ordering — to'g'ri tartibdagi bo'laklar indekslari; fill — har bo'sh joy uchun qabul qilinadiganlar.
   */
  answer: number | number[] | string[] | string[][];
  explanation: string;
  difficulty: 1 | 2 | 3;
  sourceType: SourceType;
  sourceRef: string;
  audience: Audience;
  /** Mavzu (ma'ruza) — ixtiyoriy, o'sha bo'limdan. */
  lecture: string | null;
  code: string | null;
}
export type ExerciseField = "section" | "kind" | "prompt" | "options" | "answer" | "explanation" | "difficulty" | "source_type" | "source_ref" | "audience" | "lecture" | "code";

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

/** Ixtiyoriy kod: bo'sh — `null`; noto'g'ri shakl — `false`. */
function parseCode(value: FormDataEntryValue | null): string | null | false {
  const code = String(value ?? "").trim();
  if (code === "") return null;
  return CODE_PATTERN.test(code) ? code : false;
}

/** Manba belgisi va havolasi (ma'ruza va mashq uchun bir xil qoida). */
function parseSource(formData: FormData, fallback?: SourceType): { ok: true; sourceType: SourceType; sourceRef: string } | { ok: false; field: "source_type" | "source_ref" } {
  const sourceType = formData.get("source_type") ?? fallback ?? null;
  if (typeof sourceType !== "string" || !(SOURCE_TYPES as readonly string[]).includes(sourceType)) return { ok: false, field: "source_type" };
  const sourceRef = String(formData.get("source_ref") ?? "").trim();
  if (sourceRef.length > LIMITS.sourceRef || (SOURCE_REF_REQUIRED.includes(sourceType as SourceType) && sourceRef.length < 3)) return { ok: false, field: "source_ref" };
  return { ok: true, sourceType: sourceType as SourceType, sourceRef };
}

export function parseLectureForm(formData: FormData): { ok: true; value: LectureFields } | { ok: false; field: LectureField } {
  const section = formData.get("section");
  if (!isSection(section)) return { ok: false, field: "section" };
  const title = text(LIMITS.title.min, LIMITS.title.max).safeParse(formData.get("title") ?? "");
  if (!title.success) return { ok: false, field: "title" };
  const body = text(1, LIMITS.body).safeParse(formData.get("body") ?? "");
  if (!body.success) return { ok: false, field: "body" };
  const position = z.coerce.number().int().min(0).max(LIMITS.position).safeParse(formData.get("position") || 0);
  if (!position.success) return { ok: false, field: "position" };
  const objective = z.string().trim().max(LIMITS.objective).safeParse(formData.get("objective") ?? "");
  if (!objective.success) return { ok: false, field: "objective" };
  // Manba maydoni bo'lmasa — «ekspert yozgan» (bazadagi standart bilan bir xil).
  const source = parseSource(formData, "expert");
  if (!source.ok) return { ok: false, field: source.field };
  const code = parseCode(formData.get("code"));
  if (code === false) return { ok: false, field: "code" };
  const parentValue = String(formData.get("parent") ?? "");
  if (parentValue !== "" && !isUuid(parentValue)) return { ok: false, field: "parent" };
  return {
    ok: true,
    value: {
      section,
      title: title.data,
      body: body.data,
      position: position.data,
      objective: objective.data,
      sourceType: source.sourceType,
      sourceRef: source.sourceRef,
      code,
      parent: parentValue === "" ? null : parentValue,
    },
  };
}

/**
 * Tartiblash: muallif bo'laklarni to'g'ri tartibda yozadi; talabaga aralash tartibda ko'rsatiladi. Aralashtirish
 * barqaror (bir xil matn — bir xil natija), to'g'ri tartib bilan bir xil bo'lib qolmaydi (agar bo'laklar har xil bo'lsa).
 * Kalit — to'g'ri tartibdagi har bo'lakning aralash ro'yxatdagi indeksi.
 */
export function buildOrdering(items: string[]): { options: string[]; answer: number[] } {
  const score = (value: string, index: number) => {
    let hash = 2166136261 ^ index;
    for (const char of `${index}:${value}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
  };
  let order = items.map((_, index) => index).sort((a, b) => score(items[a]!, a) - score(items[b]!, b) || a - b);
  const same = (candidate: number[]) => candidate.every((from, position) => items[from] === items[position]);
  if (same(order) && new Set(items).size > 1) {
    for (let shift = 1; shift < items.length && same(order); shift += 1) order = [...order.slice(1), order[0]!];
  }
  const options = order.map((from) => items[from]!);
  const answer = items.map((_, position) => order.indexOf(position));
  return { options, answer };
}

/** Muharrir uchun teskari amal: to'g'ri tartibdagi bo'laklar. */
export const splitOrdering = (options: string[], answer: unknown): string[] => (Array.isArray(answer) ? answer.map((index) => options[Number(index)] ?? "") : options);

/** So'z belgilash: matn so'zlarga (bo'shliq bo'yicha) bo'linadi; `*so'z*` — belgilanishi kerak bo'lgan so'z. */
export function parseWordsMarkup(value: string): { tokens: string[]; marked: number[] } {
  const parts = value.split(/\s+/).filter((part) => part !== "");
  const marked: number[] = [];
  const tokens = parts.map((part, index) => {
    const match = /^\*(.+)\*$/.exec(part);
    if (match) marked.push(index);
    return match ? match[1]! : part;
  });
  return { tokens, marked };
}
export const wordsMarkup = (tokens: string[], answer: unknown) => {
  const marked = new Set(Array.isArray(answer) ? answer.map(Number) : []);
  return tokens.map((token, index) => (marked.has(index) ? `*${token}*` : token)).join(" ");
};

/** Bo'sh joy kaliti: har qatorda bitta bo'sh joy, bir nechta qabul qilinadigan javob `/` bilan. */
export const parseFillKey = (value: string): string[][] => lines(value).map((line) => line.split("/").map((item) => item.trim()).filter((item) => item !== ""));
export const fillKeyText = (answer: unknown) => (Array.isArray(answer) ? answer.map((blank) => (Array.isArray(blank) ? blank.map(String).join(" / ") : "")).join("\n") : "");

/** Qatorlarga bo'lish: bo'sh qatorlar tashlanadi. */
export const lines = (value: string) =>
  value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

/**
 * Moslashtirish juftliklaridan variantlar va kalit: o'ng ustun — juftlik javoblari va ortiqcha javoblar (takrorsiz,
 * alifbo tartibida — tartib to'g'ri javobga ishora qilmaydi), kalit — har chap band uchun o'ng ustun indeksi.
 */
export function buildMatching(pairs: { left: string; right: string }[], distractors: string[]): { options: MatchOptions; answer: number[] } {
  const right = [...new Set([...pairs.map((pair) => pair.right), ...distractors])].sort((a, b) => a.localeCompare(b, "uz"));
  return { options: { left: pairs.map((pair) => pair.left), right }, answer: pairs.map((pair) => right.indexOf(pair.right)) };
}

/** Muharrir uchun teskari amal: variantlar va kalitdan juftliklar va ortiqcha javoblar. */
export function splitMatching(options: MatchOptions, answer: unknown): { pairs: { left: string; right: string }[]; distractors: string[] } {
  const key = Array.isArray(answer) ? answer.map(Number) : [];
  const used = new Set(key);
  return {
    pairs: options.left.map((left, index) => ({ left, right: options.right[key[index] ?? -1] ?? "" })),
    distractors: options.right.filter((_, index) => !used.has(index)),
  };
}

/**
 * Mashq formasi. Variantlar — `option` maydonlari (tartib bilan), to'g'ri variant(lar) — `correct` (indekslar),
 * matnli mashqda qabul qilinadigan javoblar — `accepted` (har biri yangi qatorda), moslashtirishda — `pair_left` va
 * `pair_right` (juftliklar, tartib bilan) hamda `distractors` (ortiqcha javoblar, har biri yangi qatorda).
 */
export function parseExerciseForm(formData: FormData): { ok: true; value: ExerciseFields } | { ok: false; field: ExerciseField } {
  const section = formData.get("section");
  if (!isSection(section)) return { ok: false, field: "section" };
  const kind = formData.get("kind");
  if (typeof kind !== "string" || !(KINDS as readonly string[]).includes(kind)) return { ok: false, field: "kind" };
  const prompt = text(LIMITS.prompt.min, LIMITS.prompt.max).safeParse(formData.get("prompt") ?? "");
  if (!prompt.success) return { ok: false, field: "prompt" };

  let options: ExerciseFields["options"] = [];
  let answer: ExerciseFields["answer"];
  if (kind === "matching") {
    const lefts = formData.getAll("pair_left").map((value) => String(value).trim());
    const rights = formData.getAll("pair_right").map((value) => String(value).trim());
    const distractors = lines(String(formData.get("distractors") ?? ""));
    const pairs = lefts.map((left, index) => ({ left, right: rights[index] ?? "" }));
    if (
      lefts.length !== rights.length ||
      pairs.length < LIMITS.pairs.min ||
      pairs.length > LIMITS.pairs.max ||
      pairs.some((pair) => pair.left === "" || pair.right === "" || pair.left.length > LIMITS.option || pair.right.length > LIMITS.option) ||
      distractors.some((item) => item.length > LIMITS.option)
    ) {
      return { ok: false, field: "options" };
    }
    const built = buildMatching(pairs, distractors);
    if (built.options.right.length < LIMITS.matchRight.min || built.options.right.length > LIMITS.matchRight.max) return { ok: false, field: "options" };
    options = built.options;
    answer = built.answer;
  } else if (kind === "ordering") {
    const items = lines(String(formData.get("ordering") ?? ""));
    if (items.length < LIMITS.ordering.min || items.length > LIMITS.ordering.max || items.some((item) => item.length > LIMITS.orderingItem)) return { ok: false, field: "options" };
    const built = buildOrdering(items);
    options = built.options;
    answer = built.answer;
  } else if (kind === "words") {
    const parsed = parseWordsMarkup(String(formData.get("words") ?? ""));
    if (parsed.tokens.length < LIMITS.words.min || parsed.tokens.length > LIMITS.words.max || parsed.tokens.some((token) => token.length > LIMITS.word)) return { ok: false, field: "options" };
    if (parsed.marked.length === 0) return { ok: false, field: "answer" };
    options = parsed.tokens;
    answer = parsed.marked;
  } else if (kind === "fill") {
    const blanks = countBlanks(prompt.data);
    if (blanks < LIMITS.blanks.min || blanks > LIMITS.blanks.max) return { ok: false, field: "prompt" };
    const key = parseFillKey(String(formData.get("blanks") ?? ""));
    if (key.length !== blanks || key.some((blank) => blank.length === 0 || blank.length > LIMITS.accepted || blank.some((item) => item.length > LIMITS.blankAnswer))) {
      return { ok: false, field: "answer" };
    }
    options = { blanks };
    answer = key;
  } else if (kind === "text") {
    const accepted = lines(String(formData.get("accepted") ?? ""));
    if (accepted.length === 0 || accepted.length > LIMITS.accepted || accepted.some((item) => item.length > LIMITS.acceptedLength)) return { ok: false, field: "answer" };
    answer = accepted;
  } else {
    const list = formData.getAll("option").map((value) => String(value).trim());
    if (list.length < LIMITS.options.min || list.length > LIMITS.options.max || list.some((option) => option === "" || option.length > LIMITS.option)) {
      return { ok: false, field: "options" };
    }
    options = list;
    const correct = [...new Set(formData.getAll("correct").map((value) => Number(value)))].filter((index) => Number.isInteger(index) && index >= 0 && index < list.length).sort((a, b) => a - b);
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
  const source = parseSource(formData);
  if (!source.ok) return { ok: false, field: source.field };
  const audience = formData.get("audience") ?? "practice";
  if (typeof audience !== "string" || !(AUDIENCES as readonly string[]).includes(audience)) return { ok: false, field: "audience" };
  const lectureValue = String(formData.get("lecture") ?? "");
  if (lectureValue !== "" && !isUuid(lectureValue)) return { ok: false, field: "lecture" };
  const code = parseCode(formData.get("code"));
  if (code === false) return { ok: false, field: "code" };
  return {
    ok: true,
    value: {
      section,
      kind: kind as ExerciseKind,
      prompt: prompt.data,
      options,
      answer,
      explanation: explanation.data,
      difficulty,
      sourceType: source.sourceType,
      sourceRef: source.sourceRef,
      audience: audience as Audience,
      lecture: lectureValue === "" ? null : lectureValue,
      code,
    },
  };
}

/**
 * Talaba javobi formadan: single — indeks, multiple — indekslar, text — matn, matching — har chap band uchun tanlangan
 * o'ng ustun indeksi (`answer` maydonlari chap bandlar tartibida; `optionCount` — o'ng ustun, `leftCount` — chap ustun).
 */
export function parseAnswer(kind: ExerciseKind, formData: FormData, optionCount: number, leftCount = 0): number | number[] | string | string[] | null {
  if (kind === "text") return normalizeAnswer(kind, formData.get("answer"), { options: optionCount });
  if (kind === "fill") return normalizeAnswer(kind, formData.getAll("answer").map(String), { options: optionCount });
  if (kind === "ordering") return normalizeAnswer(kind, formData.getAll("answer"), { options: optionCount });
  if (kind === "matching") return normalizeAnswer(kind, formData.getAll("answer"), { options: optionCount, left: leftCount });
  const picked = formData.getAll("answer").map((value) => Number(value));
  return normalizeAnswer(kind, kind === "single" ? (picked.length === 1 ? picked[0] : null) : picked, { options: optionCount });
}

const isIndex = (value: unknown, count: number) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < count;

/**
 * Xom javobni bazaga yuboriladigan shaklga keltiradi yoki to'liq bo'lmasa `null` (sinov ijrochisi va formalar uchun).
 * `options` — variantlar (moslashtirishda o'ng ustun) soni, `left` — moslashtirishdagi chap bandlar soni.
 */
export function normalizeAnswer(kind: ExerciseKind, raw: unknown, counts: { options: number; left?: number }): number | number[] | string | string[] | null {
  if (kind === "fill") {
    // `options` — bo'sh joylar soni; kamida bittasi to'ldirilgan bo'lishi kerak.
    if (!Array.isArray(raw) || raw.length !== counts.options || raw.some((value) => typeof value !== "string" || value.length > LIMITS.blankAnswer)) return null;
    const values = (raw as string[]).map((value) => value.trim());
    return values.some((value) => value !== "") ? values : null;
  }
  if (kind === "text") {
    const value = typeof raw === "string" ? raw.trim() : "";
    return value.length >= 1 && value.length <= LIMITS.textAnswer ? value : null;
  }
  if (kind === "single") {
    const value = typeof raw === "string" && raw !== "" ? Number(raw) : raw;
    return isIndex(value, counts.options) ? (value as number) : null;
  }
  if (!Array.isArray(raw)) return null;
  const values = raw.map((value) => (typeof value === "string" ? (value === "" ? Number.NaN : Number(value)) : value));
  if (kind === "matching") {
    const left = counts.left ?? 0;
    return left > 0 && values.length === left && values.every((value) => isIndex(value, counts.options)) ? (values as number[]) : null;
  }
  if (kind === "ordering") {
    // To'liq tartib: har bo'lak bir marta.
    return values.length === counts.options && values.every((value) => isIndex(value, counts.options)) && new Set(values).size === values.length ? (values as number[]) : null;
  }
  const picked = [...new Set(values.filter((value): value is number => isIndex(value, counts.options)))].sort((a, b) => a - b);
  return picked.length > 0 ? picked : null;
}

export interface TestFields {
  title: string;
  description: string;
  purpose: TestPurpose;
  timeLimit: number | null;
  items: string[];
  /** Doira: mavzu testi (`lecture`), bo'lim yakuniy testi (`section`), umumiy nazorat (ikkalasi ham yo'q). */
  section: Section | null;
  lecture: string | null;
  code: string | null;
}
export type TestField = "title" | "description" | "purpose" | "time_limit" | "items" | "section" | "lecture" | "code";

/** Sinov formasi: savollar — `item` maydonlari (tanlangan mashq id'lari, tartib bilan), vaqt chegarasi bo'sh bo'lsa — cheklanmagan. */
export function parseTestForm(formData: FormData): { ok: true; value: TestFields } | { ok: false; field: TestField } {
  const title = text(LIMITS.testTitle.min, LIMITS.testTitle.max).safeParse(formData.get("title") ?? "");
  if (!title.success) return { ok: false, field: "title" };
  const description = z.string().trim().max(LIMITS.testDescription).safeParse(formData.get("description") ?? "");
  if (!description.success) return { ok: false, field: "description" };
  const purpose = formData.get("purpose");
  if (typeof purpose !== "string" || !(TEST_PURPOSES as readonly string[]).includes(purpose)) return { ok: false, field: "purpose" };
  const limitValue = String(formData.get("time_limit") ?? "").trim();
  let timeLimit: number | null = null;
  if (limitValue !== "") {
    const parsed = z.coerce.number().int().min(LIMITS.timeLimit.min).max(LIMITS.timeLimit.max).safeParse(limitValue);
    if (!parsed.success) return { ok: false, field: "time_limit" };
    timeLimit = parsed.data;
  }
  const items = formData.getAll("item").map(String);
  if (items.length > LIMITS.testItems || items.some((item) => !isUuid(item)) || new Set(items).size !== items.length) return { ok: false, field: "items" };
  const sectionValue = String(formData.get("section") ?? "");
  if (sectionValue !== "" && !isSection(sectionValue)) return { ok: false, field: "section" };
  const lectureValue = String(formData.get("lecture") ?? "");
  if (lectureValue !== "" && !isUuid(lectureValue)) return { ok: false, field: "lecture" };
  const code = parseCode(formData.get("code"));
  if (code === false) return { ok: false, field: "code" };
  return {
    ok: true,
    value: {
      title: title.data,
      description: description.data,
      purpose: purpose as TestPurpose,
      timeLimit,
      items,
      section: sectionValue === "" ? null : (sectionValue as Section),
      lecture: lectureValue === "" ? null : lectureValue,
      code,
    },
  };
}

/** Ma'ruza matni: bo'sh qator bilan ajratilgan xatboshilar (HTML emas — matn sifatida chiqariladi). */
export const paragraphs = (body: string) =>
  body
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");

/** Ma'ruza matnining bloklari (HTML emas — har biri React elementi sifatida, matn holida chiqariladi). */
export type LectureBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "example"; text: string };

const TABLE_SEPARATOR = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
const tableCells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());

/**
 * Ma'ruza belgilari (oddiy matn, muharrirdagi izohda ko'rsatiladi):
 *  `## Sarlavha`; `- band` (ro'yxat); `1. qadam` (tahlil algoritmi — tartibli ro'yxat); `| a | b |` qatorlari (jadval,
 *  birinchi qator — ustun nomlari, `|---|` qatori tashlanadi); `> matn` (ishlangan misol). Qolgani — xatboshi; bloklar bo'sh
 *  qator yoki boshqa turdagi qator bilan ajraladi. Belgisiz eski matn avvalgidek xatboshilarga bo'linadi.
 */
export function parseLectureBody(body: string): LectureBlock[] {
  const blocks: LectureBlock[] = [];
  let current: LectureBlock | null = null;
  const close = () => {
    if (current) blocks.push(current);
    current = null;
  };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "") {
      close();
      continue;
    }
    const heading = /^#{2,3}\s+(.+)$/.exec(line);
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    const step = /^\d{1,3}[.)]\s+(.+)$/.exec(line);
    const example = /^>\s?(.*)$/.exec(line);
    const block = current as LectureBlock | null;
    if (heading) {
      close();
      blocks.push({ type: "heading", text: heading[1]!.trim() });
    } else if (line.startsWith("|")) {
      if (block?.type !== "table") {
        close();
        current = { type: "table", header: tableCells(line), rows: [] };
      } else if (!TABLE_SEPARATOR.test(line)) {
        block.rows.push(tableCells(line));
      }
    } else if (bullet || step) {
      const ordered = step !== null && bullet === null;
      const item = (bullet ?? step)![1]!.trim();
      if (block?.type === "list" && block.ordered === ordered) block.items.push(item);
      else {
        close();
        current = { type: "list", ordered, items: [item] };
      }
    } else if (example) {
      if (block?.type === "example") block.text = `${block.text}\n${example[1]}`;
      else {
        close();
        current = { type: "example", text: example[1] ?? "" };
      }
    } else if (block?.type === "paragraph") {
      block.text = `${block.text}\n${line}`;
    } else {
      close();
      current = { type: "paragraph", text: line };
    }
  }
  close();
  // Jadval qatorlari ustunlar soniga tenglashtiriladi (bo'sh katakchalar bilan).
  return blocks.map((block) =>
    block.type === "table" ? { ...block, rows: block.rows.map((row) => Array.from({ length: block.header.length }, (_, index) => row[index] ?? "")) } : block,
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** `[id]` sahifalarini yig'ishda tayyorlash uchun namunaviy parametr (mavjud yozuv emas). */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

export type LinguisticsError =
  | "notFound"
  | "invalidState"
  | "stale"
  | "invalid"
  | "rate"
  | "failed"
  | "inTest"
  | "once"
  | "expired"
  | "submitted"
  | "itemsState"
  | "attempts"
  | "shared"
  | "testAudience"
  | "children"
  | "sectionArchived";

/** PL002 hint'lari (bazadagi holat sabablari) → interfeys xatosi. */
const STATE_HINTS: Record<string, LinguisticsError> = {
  stale: "stale",
  rate: "rate",
  in_test: "inTest",
  once: "once",
  expired: "expired",
  submitted: "submitted",
  items: "itemsState",
  attempts: "attempts",
  shared: "shared",
  test_audience: "testAudience",
  children: "children",
  section_archived: "sectionArchived",
};

/** Baza xato kodi → interfeys xatosi (sabab matni foydalanuvchiga chiqmaydi). */
export function mapDatabaseError(code: string | undefined, hint?: string | null): LinguisticsError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL002") return (hint && STATE_HINTS[hint]) || "invalidState";
  if (code === "22023" || code === "23514") return "invalid";
  return "failed";
}

/** Javob shakli uchun variantlar soni: moslashtirishda — o'ng ustun, bo'sh joyda — bo'sh joylar, qolganlarida — variantlar. */
export const optionCount = (shape: { kind: ExerciseKind; options: string[]; match: MatchOptions | null; blanks: number }) =>
  shape.kind === "matching" ? (shape.match?.right.length ?? 0) : shape.kind === "fill" ? shape.blanks : shape.options.length;

/** Javobni o'qiladigan matnga aylantiradi (variant matni, juftliklar yoki qabul qilinadigan javoblar). */
export function answerText(shape: { kind: ExerciseKind; options: string[]; match: MatchOptions | null }, value: unknown): string {
  if (shape.kind === "single" && typeof value === "number") return shape.options[value] ?? "";
  if ((shape.kind === "multiple" || shape.kind === "words") && Array.isArray(value)) return value.map((index) => shape.options[Number(index)] ?? "").join("; ");
  if (shape.kind === "ordering" && Array.isArray(value)) return value.map((index) => shape.options[Number(index)] ?? "").join(" ");
  if (shape.kind === "fill" && Array.isArray(value)) {
    // Talaba javobi — satrlar, kalit — har bo'sh joy uchun qabul qilinadiganlar ro'yxati.
    return value.map((blank, index) => `(${index + 1}) ${Array.isArray(blank) ? blank.map(String).join(" / ") : String(blank ?? "") || "—"}`).join("; ");
  }
  if (shape.kind === "matching") {
    if (!Array.isArray(value) || !shape.match) return "";
    const match = shape.match;
    return value.map((index, position) => `${match.left[position] ?? ""} → ${index === null ? "—" : (match.right[Number(index)] ?? "")}`).join("; ");
  }
  if (Array.isArray(value)) return value.map(String).join(" / ");
  return typeof value === "string" ? value : "";
}

/**
 * Ro'yxatda bir bandni yuqoriga (`-1`) yoki pastga (`1`) surish: yangi tartib yoki chegarada — `null`.
 * Tartib bazaga to'liq ro'yxat sifatida yuboriladi (`lg_reorder`).
 */
export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] | null {
  const target = index + delta;
  if (!Number.isInteger(index) || index < 0 || index >= items.length || target < 0 || target >= items.length) return null;
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

/**
 * Mavzular daraxti (bir daraja): yuqori darajali mavzular berilgan tartibda, har birining ostida kichik mavzulari
 * (berilgan tartibda). Otasi ro'yxatda yo'q kichik mavzu (masalan, ota hali nashr qilinmagan) yuqori darajada ko'rsatiladi.
 */
export function nestTopics<T extends { id: string; parentId: string | null }>(items: readonly T[]): { item: T; children: T[] }[] {
  const ids = new Set(items.map((item) => item.id));
  const roots = items.filter((item) => item.parentId === null || !ids.has(item.parentId));
  const rootIds = new Set(roots.map((item) => item.id));
  return roots.map((item) => ({ item, children: items.filter((child) => child.parentId === item.id && !rootIds.has(child.id)) }));
}

export type StatusAction = "publish" | "toReview" | "toDraft" | "archive" | "republish" | "restore";

/**
 * Holat tugmalari (bazadagi o'tishlar bilan bir xil): qoralama → ko'rik va ko'rik → qoralama — har qanday muharrir;
 * nashr (qoralama yoki ko'rikdan), nashrdan olish, arxiv va arxivdan qaytarish — faqat Admin. `republish` — arxivdan
 * to'g'ridan-to'g'ri qayta nashr (sinov va yozma topshiriqda bor).
 */
export function statusTransitions(status: ContentStatus, canManage: boolean, republish: boolean): { next: ContentStatus; action: StatusAction }[] {
  const admin: { next: ContentStatus; action: StatusAction }[] = !canManage
    ? []
    : status === "draft" || status === "review"
      ? [{ next: "published", action: "publish" }]
      : status === "published"
        ? [
            { next: "draft", action: "toDraft" },
            { next: "archived", action: "archive" },
          ]
        : [...(republish ? [{ next: "published" as const, action: "republish" as const }] : []), { next: "draft", action: "restore" }];
  const editor: { next: ContentStatus; action: StatusAction }[] =
    status === "draft" ? [{ next: "review", action: "toReview" }] : status === "review" ? [{ next: "draft", action: "toDraft" }] : [];
  return [...admin, ...editor];
}
