import { transliterate, type VariantScript } from "./scripts.ts";

/**
 * L moduli: lotin asl nusxadan boshqa yozuvdagi AVTOMATIK QORALAMA (ma'ruza, mashq va kaliti, sinov, yozma topshiriq).
 * Faqat matn maydonlari o'giriladi; tuzilma (tur, variantlar soni, to'g'ri javob indekslari, qiyinlik, kod) saqlanadi.
 * Natija `origin = auto` bilan qoralama sifatida saqlanadi: mutaxassis imlo va misollarni moslashtiradi (so'z tanlovi,
 * shu yozuvga xos qoidalar), shundan keyingina nashr qilinadi. Brauzer, server va importerda ishlaydi.
 */

/** JSON qiymatidagi barcha matnlarni o'giradi (massiv va obyekt ichida ham); son va mantiqiy qiymatlar o'zgarmaydi. */
export function mapStrings(value: unknown, convert: (text: string) => string): unknown {
  if (typeof value === "string") return convert(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, convert));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, mapStrings(item, convert)]));
  }
  return value;
}

export interface LectureText {
  title: string;
  body: string;
  objective: string;
}

export function lectureVariant<T extends LectureText>(base: T, script: VariantScript): T {
  return { ...base, title: transliterate(base.title, script), body: transliterate(base.body, script), objective: transliterate(base.objective, script) };
}

export interface ExerciseText {
  prompt: string;
  options: unknown;
  explanation: string;
  answer: unknown;
}

/** Mashq: savol, variantlar, izoh va qabul qilinadigan javob matnlari (indeksli javoblar o'zgarmaydi). */
export function exerciseVariant<T extends ExerciseText>(base: T, script: VariantScript): T {
  const convert = (text: string) => transliterate(text, script);
  return {
    ...base,
    prompt: convert(base.prompt),
    options: mapStrings(base.options, convert),
    explanation: convert(base.explanation),
    answer: mapStrings(base.answer, convert),
  };
}

export interface TestText {
  title: string;
  description: string;
}

export function testVariant<T extends TestText>(base: T, script: VariantScript): T {
  return { ...base, title: transliterate(base.title, script), description: transliterate(base.description, script) };
}

export interface EssayTaskText {
  title: string;
  prompt: string;
  criteria: string;
}

export function essayTaskVariant<T extends EssayTaskText>(base: T, script: VariantScript): T {
  return { ...base, title: transliterate(base.title, script), prompt: transliterate(base.prompt, script), criteria: transliterate(base.criteria, script) };
}
