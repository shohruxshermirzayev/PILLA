// L moduli kontent paketini (content/linguistics/L-XX.json) qoralama sifatida kiritish.
//
//   node --env-file-if-exists=.env.local scripts/linguistics-import.mts [--dir ../../content/linguistics] [--only L-01] [--dry-run]
//
// Qanday ishlaydi:
//   1. Har bir paket muharrir formasining qoidalari bilan tekshiriladi (src/lib/linguistics/content-pack.ts). Xato
//      bo'lsa — hech narsa yozilmaydi.
//   2. Ruxsat berilgan foydalanuvchi (Admin yoki L moduliga biriktirilgan Expert) o'z seansi bilan kiradi: hamma yozish
//      UI bilan bir xil baza funksiyalari orqali (`lg_save_*`), ruxsat va audit bazada. Maxfiy kalit (service role)
//      ishlatilmaydi. Login va parol muhit o'zgaruvchilaridan olinadi va hech qayerga chiqarilmaydi:
//      LG_IMPORT_USERNAME, LG_IMPORT_PASSWORD; baza manzili va ochiq kalit — ilova bilan bir xil `SUPABASE_URL`,
//      `SUPABASE_PUBLISHABLE_KEY` (`apps/web/.env.local`, src/lib/env.ts).
//   3. Kod bo'yicha idempotent: yo'q bo'lsa — yangi qoralama; qoralama bo'lsa — yangilanadi; nashr qilingan yoki
//      arxivdagi kontentga tegilmaydi. Hech narsa nashr qilinmaydi — nashr Admin ekspert tekshiruvidan keyin qiladi.
//   4. Mavzu testi savollari faqat nashr qilingan mashqlardan bo'ladi (baza qoidasi): mashqlar hali qoralama bo'lsa,
//      test savolsiz saqlanadi; mashqlar nashr qilingach importni qayta ishga tushiring.
//   5. Faqat lokal baza (localhost / 127.0.0.1). Boshqa muhit — egasining alohida ruxsati bilan.
//   6. `exams.json` — bir nechta bo'limdan umumiy takrorlash testlari (faqat `practice`; dastlabki/yakuniy testlarni
//      tadqiqotchi tuzadi). Faqat `--only` berilmaganda kiritiladi (savollar hamma paketdan).
//   7. Yozuvlar (amaldagi lotin `latn`, kirill `cyrl`, yangi lotin `latn2027`): paketdagi `"script"` (bo'lmasa — `latn`).
//      Har bir yozuvdagi kontent — alohida qatorlar; kod har yozuvda alohida yagona. Lotin bo'lmagan paket mavzusi
//      lotinda shu kodli mavzu bo'lsa — uning varianti (`variant_of`), bo'lmasa — faqat shu yozuvdagi dastur
//      (masalan, `scripts/L-01K.json` — kirill alifbosi, `scripts/L-01Y.json` — yangi lotin alifbosi).
//      `variants/<yozuv>/` — yozuvga bog'liq mavzularning qo'lda moslashtirilgan variantlari (`"origin": "manual"`).
//        node scripts/linguistics-import.mts --dir ../../content/linguistics/scripts
//        node scripts/linguistics-import.mts --dir ../../content/linguistics/variants/cyrl
//   8. `--auto cyrl|latn2027`: qolgan lotin mavzular (L-01 lotin alifbosi va qo'lda moslashtirilgan mavzulardan
//      tashqari) uchun AVTOMATIK o'girilgan qoralama (`origin: auto`) — src/lib/linguistics/variants.ts. Mutaxassis
//      imlo va misollarni moslashtirgach, «moslashtirildi» deb belgilanadi va Admin nashr qiladi.
//        node scripts/linguistics-import.mts --auto cyrl

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { authIdentifier } from "@pilla/shared";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { exerciseEntries, type ExamsFile, type Pack, type PackExercise, type PackTopic, prepareExams, preparePack } from "../src/lib/linguistics/content-pack.ts";
import { isScript, isVariantScript, type Script, transliterate, type VariantScript } from "../src/lib/linguistics/scripts.ts";
import { parseExerciseForm } from "../src/lib/linguistics/shared.ts";
import { mapStrings } from "../src/lib/linguistics/variants.ts";

const { values: args } = parseArgs({
  options: {
    dir: { type: "string", default: path.join(import.meta.dirname, "../../../content/linguistics") },
    only: { type: "string" },
    auto: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const dir = path.resolve(args.dir!);
const auto: VariantScript | null = args.auto === undefined ? null : isVariantScript(args.auto) ? args.auto : null;
if (args.auto !== undefined && !auto) {
  console.error("--auto: cyrl yoki latn2027.");
  process.exit(2);
}
const files = readdirSync(dir)
  .filter((name) => /^L-\d{2}[A-Z]?\.json$/.test(name) && (!args.only || name === `${args.only}.json`))
  // Avtomatik variant: lotin alifbosi (L-01) — faqat lotin; kirill va yangi lotin alifbosi — alohida dasturlar.
  .filter((name) => !auto || name !== "L-01.json")
  .sort();
if (files.length === 0) {
  console.error(`Paket topilmadi: ${dir}${args.only ? ` (${args.only})` : ""}`);
  process.exit(2);
}

type ScriptedPack = Pack & { script?: string; origin?: string };

/** Avtomatik variant: muallif shaklidagi mavzuning barcha matnlari tanlangan yozuvga o'giriladi (kod va tuzilma saqlanadi). */
function autoTopic(topic: PackTopic, script: VariantScript): PackTopic {
  const convert = (text: string) => transliterate(text, script);
  return {
    ...topic,
    title: convert(topic.title),
    objective: convert(topic.objective),
    body: convert(topic.body),
    exercises: topic.exercises.map((exercise) => {
      const { code, kind, difficulty, audience, ...text } = exercise;
      return { code, kind, difficulty, audience, ...(mapStrings(text, convert) as Omit<PackExercise, "code" | "kind" | "difficulty" | "audience">) };
    }),
    test: topic.test ? { ...topic.test, title: convert(topic.test.title), description: convert(topic.test.description) } : undefined,
  };
}

// Avtomatik rejimda qo'lda moslashtirilgan mavzular (variants/<yozuv>/) o'tkazib yuboriladi.
const manualCodes = new Set<string>();
if (auto) {
  const manualDir = path.join(dir, "variants", auto);
  if (existsSync(manualDir)) {
    for (const name of readdirSync(manualDir).filter((file) => file.endsWith(".json"))) {
      for (const topic of (JSON.parse(readFileSync(path.join(manualDir, name), "utf8")) as Pack).topics) manualCodes.add(topic.code);
    }
  }
}

// 1. Tekshiruv — hammasi to'g'ri bo'lmasa, hech narsa yozilmaydi. Kod takrori — har bir yozuv ichida.
const seen = new Map<Script, Set<string>>();
const prepared = files.map((name) => {
  const raw = JSON.parse(readFileSync(path.join(dir, name), "utf8")) as ScriptedPack;
  const script: Script = auto ?? (raw.script === undefined ? "latn" : isScript(raw.script) ? raw.script : (() => {
    console.error(`${name}: noma'lum yozuv «${String(raw.script)}»`);
    process.exit(1);
  })());
  const origin: "manual" | "auto" | null = script === "latn" ? null : auto ? "auto" : "manual";
  const pack: ScriptedPack = auto
    ? { ...raw, script, topics: raw.topics.filter((topic) => !manualCodes.has(topic.code)).map((topic) => autoTopic(topic, auto)) }
    : raw;
  if (!seen.has(script)) seen.set(script, new Set());
  const result = preparePack(pack, seen.get(script)!);
  if (!result.ok) {
    console.error(`${name}: paketda xato\n  ${result.errors.join("\n  ")}`);
    process.exit(1);
  }
  return { name, pack, result, script, origin };
});
const scriptsUsed = [...new Set(prepared.map((item) => item.script))];
const totals = prepared.reduce(
  (sum, item) => ({ topics: sum.topics + item.result.topics.length, exercises: sum.exercises + item.result.topics.reduce((n, topic) => n + topic.exercises.length, 0) }),
  { topics: 0, exercises: 0 },
);
console.log(`Tekshiruv o'tdi: ${files.length} paket, ${totals.topics} mavzu, ${totals.exercises} mashq (yozuv: ${scriptsUsed.join(", ")}${auto ? ", avtomatik" : ""}${manualCodes.size ? `; qo'lda moslashtirilgan ${manualCodes.size} mavzu o'tkazildi` : ""}).`);

// Umumiy takrorlash testlari (exams.json): bir nechta bo'limdan — faqat hamma paket bilan (--only bo'lmasa) kiritiladi.
const examsPath = path.join(dir, "exams.json");
let exams: ReturnType<typeof prepareExams> & { ok: true } = { ok: true, exams: [] };
// Umumiy testlar — lotin to'plamida va avtomatik rejimda (savollari shu yozuvdagi mashqlardan; lotin alifbosi
// mashqlari boshqa yozuvda yo'q — bunday savol topilmasa, test savolsiz qoladi).
const examScript: Script = auto ?? "latn";
if (!args.only && existsSync(examsPath) && scriptsUsed.length === 1 && scriptsUsed[0] === examScript) {
  const file = JSON.parse(readFileSync(examsPath, "utf8")) as ExamsFile;
  const source: ExamsFile = auto
    ? { ...file, exams: file.exams.map((exam) => ({ ...exam, title: transliterate(exam.title, auto), description: transliterate(exam.description, auto) })) }
    : file;
  const exerciseCodes = new Set(prepared.flatMap((item) => item.result.topics.flatMap((topic) => topic.exercises.map((exercise) => exercise.code))));
  // Avtomatik rejimda L-01 va qo'lda moslashtirilgan mashqlar paketda yo'q — tekshiruv uchun lotin to'plami kodlari.
  if (auto) {
    for (const name of readdirSync(dir).filter((file) => /^L-\d{2}\.json$/.test(file))) {
      for (const topic of (JSON.parse(readFileSync(path.join(dir, name), "utf8")) as Pack).topics) for (const exercise of topic.exercises) exerciseCodes.add(exercise.code);
    }
  }
  if (!seen.has(examScript)) seen.set(examScript, new Set());
  const checked = prepareExams(source, exerciseCodes, seen.get(examScript)!);
  if (!checked.ok) {
    console.error(`exams.json: xato\n  ${checked.errors.join("\n  ")}`);
    process.exit(1);
  }
  exams = checked;
  console.log(`Umumiy testlar: ${exams.exams.length} (${exams.exams.map((exam) => `${exam.code} — ${exam.items.length} savol`).join(", ")}).`);
}
if (args["dry-run"]) process.exit(0);

// 2. Seans.
// Ilova muhit nomlari (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`); eski `NEXT_PUBLIC_*` nomlari ham qabul qilinadi.
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const username = process.env.LG_IMPORT_USERNAME ?? "";
const password = process.env.LG_IMPORT_PASSWORD ?? "";
if (!url || !key || !username || !password) {
  console.error("Kerakli muhit o'zgaruvchilari yo'q: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, LG_IMPORT_USERNAME, LG_IMPORT_PASSWORD.");
  process.exit(2);
}
let origin: URL;
try {
  origin = new URL(url);
} catch {
  console.error("SUPABASE_URL noto'g'ri.");
  process.exit(2);
}
if (!["localhost", "127.0.0.1"].includes(origin.hostname)) {
  console.error("To'xtatildi: faqat lokal baza. Boshqa muhitga kiritish egasining alohida ruxsati bilan.");
  process.exit(2);
}

const session: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const signIn = await session.auth.signInWithPassword({ email: authIdentifier(username), password });
if (signIn.error) {
  console.error(`Kirish muvaffaqiyatsiz (${signIn.error.status ?? "?"}). Login va parolni tekshiring.`);
  process.exit(1);
}

type Row = { id: string; status: string; revision: number; origin: string; parent_id?: string | null };
async function byCode(table: "lg_lectures" | "lg_exercises" | "lg_tests", code: string, script: Script): Promise<Row | null> {
  const columns = table === "lg_lectures" ? "id, status, revision, origin, parent_id" : "id, status, revision, origin";
  const { data, error } = await session.from(table).select(columns).eq("code", code).eq("script", script).maybeSingle();
  if (error) throw new Error(`${table} o'qilmadi (${error.code ?? "?"})`);
  return (data as Row | null) ?? null;
}
const KIND_OF = { lg_lectures: "lecture", lg_exercises: "exercise", lg_tests: "test" } as const;
/**
 * Lotin bo'lmagan yangi qator uchun yozuv parametrlari: lotinda shu kodli qator bo'lsa — uning varianti, aks holda faqat
 * shu yozuvdagi kontent. Mavjud qatorni yangilashda yozuv o'zgarmaydi (bazada tekshiriladi).
 */
async function scriptParams(table: "lg_lectures" | "lg_exercises" | "lg_tests", code: string, script: Script, origin: "manual" | "auto" | null, current: Row | null) {
  if (script === "latn") return {};
  if (current) {
    // Avtomatik qoralama ustiga qo'lda moslashtirilgan variant yozilsa — kelib chiqish «moslashtirilgan».
    if (origin === "manual" && current.origin === "auto") {
      const { error } = await session.rpc("lg_mark_variant_manual", { p_kind: KIND_OF[table], p_id: current.id });
      if (error) fail(`${code} (kelib chiqish)`, error);
    }
    return { p_script: script };
  }
  const base = await byCode(table, code, "latn");
  return { p_script: script, p_variant_of: base?.id ?? null, p_origin: origin };
}
const rowOf = (data: unknown) => (Array.isArray(data) ? data[0] : data) as { id: string; revision: number };
function fail(scope: string, error: { code?: string; hint?: string | null; message?: string }): never {
  throw new Error(`${scope}: baza rad etdi (${error.code ?? "?"}${error.hint ? `, ${error.hint}` : ""})`);
}

const report = { created: 0, updated: 0, skipped: 0, testsWithoutItems: 0 };

// 3. Yozish.
for (const { name, pack, result, script, origin } of prepared) {
  for (const topic of result.topics) {
    const source = pack.topics.find((item) => item.code === topic.code)!;
    const lecture = topic.lecture;
    let lectureId: string;
    const existing = await byCode("lg_lectures", topic.code, script);
    if (existing && existing.status !== "draft") {
      report.skipped += 1;
      lectureId = existing.id;
      console.log(`${topic.code}: ${existing.status} — o'zgartirilmadi`);
    } else {
      const { data, error } = await session.rpc("lg_save_lecture", {
        p_id: existing?.id ?? null,
        p_revision: existing?.revision ?? null,
        p_section: lecture.section,
        p_title: lecture.title,
        p_body: lecture.body,
        p_position: lecture.position,
        p_objective: lecture.objective,
        p_source_type: lecture.sourceType,
        p_source_ref: lecture.sourceRef,
        p_code: lecture.code,
        ...(await scriptParams("lg_lectures", topic.code, script, origin, existing)),
        // Paketda kichik mavzu yo'q: Admin interfeysda belgilagan ota mavzu qayta importda saqlanadi.
        p_parent: existing?.parent_id ?? null,
      });
      if (error) fail(topic.code, error);
      lectureId = rowOf(data).id;
      if (existing) report.updated += 1;
      else report.created += 1;
    }

    const exerciseIds = new Map<string, { id: string; status: string }>();
    for (const exercise of source.exercises) {
      const current = await byCode("lg_exercises", exercise.code, script);
      if (current && current.status !== "draft") {
        report.skipped += 1;
        exerciseIds.set(exercise.code, current);
        continue;
      }
      // Haqiqiy mavzu id'si bilan qayta tahlil (forma qoidalari bilan bir xil).
      const form = new FormData();
      for (const [field, value] of exerciseEntries(result.section, lectureId, exercise)) form.append(field, value);
      const parsed = parseExerciseForm(form);
      if (!parsed.ok) throw new Error(`${exercise.code}: ${parsed.field}`);
      const fields = parsed.value;
      const { data, error } = await session.rpc("lg_save_exercise", {
        p_id: current?.id ?? null,
        p_revision: current?.revision ?? null,
        p_section: fields.section,
        p_kind: fields.kind,
        p_prompt: fields.prompt,
        p_options: fields.options,
        p_answer: fields.answer,
        p_explanation: fields.explanation,
        p_difficulty: fields.difficulty,
        p_source_type: fields.sourceType,
        p_source_ref: fields.sourceRef,
        p_audience: fields.audience,
        p_lecture: fields.lecture,
        p_code: fields.code,
        ...(await scriptParams("lg_exercises", exercise.code, script, origin, current)),
      });
      if (error) fail(exercise.code, error);
      exerciseIds.set(exercise.code, { id: rowOf(data).id, status: "draft" });
      if (current) report.updated += 1;
      else report.created += 1;
    }

    if (topic.test) {
      const current = await byCode("lg_tests", topic.test.code, script);
      if (current && current.status !== "draft") {
        report.skipped += 1;
      } else {
        const items = topic.test.items.map((code) => exerciseIds.get(code));
        const ready = items.every((item) => item?.status === "published");
        if (!ready) report.testsWithoutItems += 1;
        const test = topic.test.fields;
        const { error } = await session.rpc("lg_save_test", {
          p_id: current?.id ?? null,
          p_revision: current?.revision ?? null,
          p_title: test.title,
          p_description: test.description,
          p_purpose: test.purpose,
          p_time_limit: test.timeLimit,
          p_items: ready ? items.map((item) => item!.id) : [],
          p_section: test.section,
          p_lecture: lectureId,
          p_code: test.code,
          ...(await scriptParams("lg_tests", topic.test.code, script, origin, current)),
        });
        if (error) fail(topic.test.code, error);
        if (current) report.updated += 1;
        else report.created += 1;
      }
    }
  }
  console.log(`${name}: tayyor`);
}

// Umumiy testlar: savollar faqat hammasi nashr qilingan mashqlardan (baza qoidasi); bo'lim va mavzuga bog'lanmaydi.
for (const exam of exams.exams) {
  const current = await byCode("lg_tests", exam.code, examScript);
  if (current && current.status !== "draft") {
    report.skipped += 1;
    continue;
  }
  const items = await Promise.all(exam.items.map((code) => byCode("lg_exercises", code, examScript)));
  const ready = items.every((item) => item?.status === "published");
  if (!ready) report.testsWithoutItems += 1;
  const { error } = await session.rpc("lg_save_test", {
    p_id: current?.id ?? null,
    p_revision: current?.revision ?? null,
    p_title: exam.fields.title,
    p_description: exam.fields.description,
    p_purpose: exam.fields.purpose,
    p_time_limit: exam.fields.timeLimit,
    p_items: ready ? items.map((item) => item!.id) : [],
    p_section: null,
    p_lecture: null,
    p_code: exam.code,
    ...(await scriptParams("lg_tests", exam.code, examScript, auto ? "auto" : null, current)),
  });
  if (error) fail(exam.code, error);
  if (current) report.updated += 1;
  else report.created += 1;
}
if (exams.exams.length > 0) console.log("exams.json: tayyor");

// Faqat shu seans yopiladi: standart (global) chiqish foydalanuvchining brauzerdagi seanslarini ham bekor qiladi.
await session.auth.signOut({ scope: "local" });
console.log(
  `Natija: yangi ${report.created}, yangilangan ${report.updated}, tegilmagan (nashr/arxiv) ${report.skipped}; ` +
    `savollari keyin qo'shiladigan testlar ${report.testsWithoutItems}. Hech narsa nashr qilinmadi.`,
);
