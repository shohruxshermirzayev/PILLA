// Tarjima fayllarini tekshiradi (docs/12-lokalizatsiya.md §3, §6, §8):
//   1. Har bir tilda aynan bir xil kalitlar bor (yo'q yoki ortiqcha kalit — xato).
//   2. Bo'sh qiymat yo'q.
//   3. Har bir tarjimada manbadagi bilan bir xil o'zgaruvchilar bor ({number} kabi).
//   4. O'zbekcha matnda oʻ/gʻ va tutuq belgisi me'yoriy ko'rinishda.
//
//   node scripts/i18n-check.mjs         tekshiradi; xato bo'lsa 1 kodi bilan chiqadi
//   node scripts/i18n-check.mjs --fix   o'zbekcha apostroflarni me'yorga keltiradi
//
// Yig'ish (build) shu tekshiruvdan boshlanadi: yarim tarjima qilingan
// interfeys ishchi muhitga chiqmaydi.

import { readFile, writeFile } from "node:fs/promises";
import { DEFAULT_LOCALE, LOCALES, normalizeUzbekApostrophes } from "@pilla/shared";

const messagesDir = new URL("../messages/", import.meta.url);
const fix = process.argv.includes("--fix");

const load = async (locale) => JSON.parse(await readFile(new URL(`${locale}.json`, messagesDir), "utf8"));

/** Ichma-ich obyektni "Home.hero.title" → matn ko'rinishiga yoyadi. */
function flatten(node, prefix = "", out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object") flatten(value, path, out);
    else out.set(path, value);
  }
  return out;
}

/** ICU xabaridagi o'zgaruvchilar nomi: "{number}-bosqich" → ["number"]. */
function placeholders(text) {
  return [...new Set([...String(text).matchAll(/\{\s*([A-Za-z0-9_]+)/g)].map((m) => m[1]))].sort();
}

/** Obyektdagi har bir matnni o'zgartiradi; o'zgargan qiymatlar sonini qaytaradi. */
function mapStrings(node, transform) {
  let changed = 0;
  for (const [key, value] of Object.entries(node)) {
    if (value !== null && typeof value === "object") {
      changed += mapStrings(value, transform);
    } else if (typeof value === "string") {
      const next = transform(value);
      if (next !== value) {
        node[key] = next;
        changed += 1;
      }
    }
  }
  return changed;
}

const errors = [];
const trees = Object.fromEntries(await Promise.all(LOCALES.map(async (locale) => [locale, await load(locale)])));

// O'zbekcha matn: apostroflar me'yoriy ko'rinishda bo'lishi shart.
const uzbek = trees.uz;
if (fix) {
  const changed = mapStrings(uzbek, normalizeUzbekApostrophes);
  if (changed > 0) {
    await writeFile(new URL("uz.json", messagesDir), `${JSON.stringify(uzbek, null, 2)}\n`);
    console.log(`uz.json: ${changed} ta qiymat me'yorga keltirildi`);
  }
} else {
  for (const [path, value] of flatten(uzbek)) {
    if (typeof value === "string" && normalizeUzbekApostrophes(value) !== value) {
      errors.push(`uz: "${path}" da me'yoriy bo'lmagan apostrof bor (tuzatish: pnpm i18n:fix)`);
    }
  }
}

const source = flatten(trees[DEFAULT_LOCALE]);

for (const locale of LOCALES) {
  const flat = flatten(trees[locale]);

  for (const [path, value] of flat) {
    if (typeof value !== "string") errors.push(`${locale}: "${path}" matn emas`);
    else if (value.trim() === "") errors.push(`${locale}: "${path}" bo'sh`);
  }

  if (locale === DEFAULT_LOCALE) continue;

  for (const path of source.keys()) {
    if (!flat.has(path)) errors.push(`${locale}: "${path}" tarjimasi yo'q`);
  }
  for (const path of flat.keys()) {
    if (!source.has(path)) errors.push(`${locale}: "${path}" ortiqcha (manbada yo'q)`);
  }
  for (const [path, value] of flat) {
    if (!source.has(path)) continue;
    const expected = placeholders(source.get(path)).join(", ");
    const actual = placeholders(value).join(", ");
    if (expected !== actual) {
      errors.push(`${locale}: "${path}" o'zgaruvchilari mos emas (manbada: {${expected}}, tarjimada: {${actual}})`);
    }
  }
}

if (errors.length > 0) {
  console.error(`Tarjima tekshiruvi: ${errors.length} ta xato\n`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(`Tarjima tekshiruvi o'tdi: ${LOCALES.join(", ")} — har birida ${source.size} ta kalit`);
