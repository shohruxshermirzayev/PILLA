/**
 * Besh modul. Harflar birga PILLA so'zini tashkil qiladi
 * (docs/01-mahsulot-goyasi-va-qamrov.md §2). `code` bazadagi `courses.module` qiymati.
 */
export const MODULES = [
  { code: 'pedagogy', letter: 'P' },
  { code: 'integration', letter: 'I' },
  { code: 'linguistics', letter: 'L' },
  { code: 'projects', letter: 'L' },
  { code: 'practice', letter: 'A' },
] as const;

export type ModuleCode = (typeof MODULES)[number]['code'];

/** Rivojlanish yo'lining besh bosqichi (docs/01 §4). */
export const STAGES = [
  { number: 1, code: 'learner' },
  { number: 2, code: 'developing' },
  { number: 3, code: 'creator' },
  { number: 4, code: 'practitioner' },
  { number: 5, code: 'educator' },
] as const;

export type StageNumber = (typeof STAGES)[number]['number'];
export type StageCode = (typeof STAGES)[number]['code'];
