/**
 * Besh modul. Harflar birga PILLA so'zini tashkil qiladi
 * (docs/MODULE_SPECIFICATIONS.md). Tartib tavsiya etilgan o'quv yo'li: P → I → L → L → A.
 * `code` bazadagi modul qiymati.
 */
export const MODULES = [
  { code: 'pedagogy', letter: 'P' },
  { code: 'integration', letter: 'I' },
  { code: 'linguistics', letter: 'L' },
  { code: 'projects', letter: 'L' },
  { code: 'practice', letter: 'A' },
] as const;

export type ModuleCode = (typeof MODULES)[number]['code'];

/**
 * Kompetensiya darajalari (2-versiya §8): Boshlang'ich, Rivojlanayotgan, Yetarli, Yuqori.
 * Akademik baho va gamifikatsiya darajalaridan alohida.
 */
export const COMPETENCY_LEVELS = ['beginner', 'developing', 'sufficient', 'high'] as const;

export type CompetencyLevel = (typeof COMPETENCY_LEVELS)[number];
