// P moduli: ekspert ko'rigi uchun xarita va rubrikaning o'qishga qulay ko'rinishi (JSON manbadan, qo'lda tahrirlanmaydi).
//   node supabase/content/pedagogical-observation/build-review-doc.mjs
// Natija: docs/modules/pedagogical-observation/expert-review/{diagnostic-map,rubric}.v1.{uz,ru}.md
// Har bir band kodi bilan beriladi — ekspert izohini shu kodga bog'lab yozadi (masalan, `lesson_goal.goal_communicated`).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const here = new URL(".", import.meta.url);
const outDir = new URL("../../../docs/modules/pedagogical-observation/expert-review/", here);
mkdirSync(outDir, { recursive: true });
const source = (name) => readFileSync(new URL(name, here), "utf8");
const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
const mapText = source("diagnostic-map.v1.json");
const rubricText = source("rubric.v1.json");
const map = JSON.parse(mapText);
const rubric = JSON.parse(rubricText);

const L = {
  uz: {
    banner:
      "> **QORALAMA — tasdiqlangan ilmiy-metodik material emas.** Sunʼiy intellekt yordamida tayyorlangan; ekspert-metodist koʻrigi va Admin tasdigʻigacha ilovada hech bir dars bu mazmun bilan eʼlon qilinmaydi.",
    source: "Manba",
    generated: "bu fayl `build-review-doc.mjs` bilan yaratilgan, qoʻlda tahrirlanmaydi",
    mapTitle: "Diagnostik kuzatuv xaritasi",
    rubricTitle: "Baholash rubrikasi",
    intro: "Talabaga koʻrsatiladigan kirish matni",
    section: "Boʻlim",
    group: { observation: "kuzatuv", synthesis: "yakuniy tahlil" },
    guidance: "Yoʻl-yoʻriq",
    indicators: "Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas)",
    prompt: "Tahlil topshirigʻi",
    rules: "Talablar",
    required: (min) => `tahlil majburiy, kamida ${min} belgi`,
    optional: "tahlil ixtiyoriy",
    evidence: (min) => `kamida ${min} ta vaqt belgili qayd (dalil)`,
    noEvidence: "dalil-qayd talab qilinmaydi",
    skip: "«Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan)",
    levels: "Darajalar",
    criterion: "Mezon",
    weight: "Vazn",
    focus: "Nimani baholaydi",
    bands: "Natija darajalari (foiz = Σ vazn × daraja / 4)",
    from: "dan",
    note: "Ekspert izohi",
    notePlaceholder: "_(ekspert toʻldiradi)_",
  },
  ru: {
    banner:
      "> **ЧЕРНОВИК — не утверждённый научно-методический материал.** Подготовлен с помощью искусственного интеллекта; до проверки экспертом-методистом и утверждения администратором ни один урок в приложении с этим содержанием не публикуется.",
    source: "Источник",
    generated: "файл создан скриптом `build-review-doc.mjs`, вручную не редактируется",
    mapTitle: "Диагностическая карта наблюдения",
    rubricTitle: "Рубрика оценивания",
    intro: "Вводный текст для студента",
    section: "Раздел",
    group: { observation: "наблюдение", synthesis: "итоговый анализ" },
    guidance: "Указания",
    indicators: "Индикаторы (каждый: наблюдалось / частично / не наблюдалось / неприменимо)",
    prompt: "Задание для анализа",
    rules: "Требования",
    required: (min) => `анализ обязателен, не менее ${min} символов`,
    optional: "анализ необязателен",
    evidence: (min) => `не менее ${min} заметок с отметкой времени (доказательства)`,
    noEvidence: "заметки-доказательства не требуются",
    skip: "можно отметить «Этого этапа на уроке не было» (с обоснованием ≥ 40 символов)",
    levels: "Уровни",
    criterion: "Критерий",
    weight: "Вес",
    focus: "Что оценивает",
    bands: "Уровни результата (процент = Σ вес × уровень / 4)",
    from: "от",
    note: "Комментарий эксперта",
    notePlaceholder: "_(заполняет эксперт)_",
  },
};

const pick = (text, lang) => (text && (text[lang] || text.uz)) || "";

function mapDoc(lang) {
  const t = L[lang];
  const lines = [`# ${t.mapTitle} — ${pick(map.title, lang)} (v${map.version})`, "", t.banner, "", `${t.source}: \`supabase/content/pedagogical-observation/diagnostic-map.v1.json\` (sha256 ${sha(mapText)}…); ${t.generated}.`, ""];
  lines.push(`## ${t.intro}`, "", pick(map.intro, lang), "");
  map.sections.forEach((section, index) => {
    lines.push(`## ${index + 1}. ${pick(section.title, lang)} — \`${section.code}\` (${t.group[section.group]})`, "");
    if (section.guidance && pick(section.guidance, lang)) lines.push(`**${t.guidance}:** ${pick(section.guidance, lang)}`, "");
    if (section.indicators.length) {
      lines.push(`**${t.indicators}:**`, "");
      for (const indicator of section.indicators) lines.push(`- \`${section.code}.${indicator.code}\` — ${pick(indicator.text, lang)}`);
      lines.push("");
    }
    lines.push(`**${t.prompt}:** ${pick(section.analysis.prompt, lang)}`, "");
    const rules = [
      section.analysis.required ? t.required(Math.max(section.analysis.minChars, 1)) : t.optional,
      section.evidence.required ? t.evidence(Math.max(section.evidence.min, 1)) : t.noEvidence,
    ];
    if (section.group === "observation") rules.push(t.skip);
    lines.push(`**${t.rules}:** ${rules.join("; ")}.`, "", `**${t.note}:** ${t.notePlaceholder}`, "");
  });
  return `${lines.join("\n")}\n`;
}

function rubricDoc(lang) {
  const t = L[lang];
  const lines = [`# ${t.rubricTitle} — ${pick(rubric.title, lang)} (v${rubric.version})`, "", t.banner, "", `${t.source}: \`supabase/content/pedagogical-observation/rubric.v1.json\` (sha256 ${sha(rubricText)}…); ${t.generated}.`, ""];
  lines.push(`## ${t.levels}`, "", ...[...rubric.levels].sort((a, b) => a.value - b.value).map((level) => `- ${level.value} — ${pick(level.label, lang)}`), "");
  lines.push(`| ${t.criterion} | ${t.weight} |`, "|---|---|", ...rubric.criteria.map((c) => `| ${pick(c.title, lang)} (\`${c.code}\`) | ${c.weight} |`), "");
  for (const criterion of rubric.criteria) {
    lines.push(`## ${pick(criterion.title, lang)} — \`${criterion.code}\` (${t.weight.toLowerCase()} ${criterion.weight})`, "");
    if (criterion.focus) lines.push(`**${t.focus}:** ${pick(criterion.focus, lang)}`, "");
    for (const value of [4, 3, 2, 1]) {
      const descriptor = criterion.descriptors?.[String(value)];
      const level = rubric.levels.find((item) => item.value === value);
      if (descriptor) lines.push(`- **${value} — ${pick(level?.label, lang)}** (\`${criterion.code}.${value}\`): ${pick(descriptor, lang)}`);
    }
    lines.push("", `**${t.note}:** ${t.notePlaceholder}`, "");
  }
  lines.push(`## ${t.bands}`, "");
  for (const band of rubric.bands) lines.push(`- **${band.min}% ${t.from}** — ${pick(band.label, lang)}${band.summary ? `: ${pick(band.summary, lang)}` : ""}`);
  lines.push("", `**${t.note}:** ${t.notePlaceholder}`, "");
  return `${lines.join("\n")}\n`;
}

for (const lang of ["uz", "ru"]) {
  writeFileSync(new URL(`diagnostic-map.v1.${lang}.md`, outDir), mapDoc(lang));
  writeFileSync(new URL(`rubric.v1.${lang}.md`, outDir), rubricDoc(lang));
}
console.log("yozildi: docs/modules/pedagogical-observation/expert-review/*.md");
