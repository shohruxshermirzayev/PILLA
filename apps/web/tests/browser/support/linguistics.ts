/**
 * L-1 bo'limlari nomi (o'zbekcha) — bazadagi boshlang'ich katalog (supabase/migrations/20261210100000_linguistic_admin_content.sql,
 * `lg_sections`). Bo'lim nomi endi tarjima faylida emas, bazada: testlar shu nomlarni kutadi.
 */
export const SECTION_TITLES = {
  alphabet: "Alifbo va yozuv",
  phonetics: "Fonetika",
  orthography: "Orfoepiya va imlo",
  lexicology: "Leksikologiya va frazeologiya",
  morphemics: "Morfemika",
  word_formation: "Soʻz yasalishi",
  morphology: "Morfologiya",
  syntax: "Sintaksis",
  punctuation: "Punktuatsiya",
  text: "Matn va nutq madaniyati",
  methodology: "Boshlangʻich taʼlim metodikasi",
} as const;
