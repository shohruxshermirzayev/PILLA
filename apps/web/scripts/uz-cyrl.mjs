// O'zbek kirill (`uz-Cyrl`) tarjimasini o'zbek lotin (`uz`) matnidan yaratadi (D-33).
//
// - Matn `latinToCyrillic` bilan o'giriladi (@pilla/shared, testlari bor).
// - KEEP_KEYS dagi qiymatlar o'zgarmaydi (brend, inglizcha shior, tillarning o'z nomlari).
// - PROTECTED so'zlar matn ichida ham lotincha qoladi.
// - `messages/uz-Cyrl.overrides.json` — inson ko'rib chiqib tuzatgan qiymatlar; ular ustun.
//
// `uz-Cyrl.json` qo'lda tahrirlanmaydi: tuzatish overrides fayliga yoziladi va
// `pnpm i18n:cyrl` bilan qayta yaratiladi. Tarjima tekshiruvi fayl eskirgan bo'lsa yig'ishni to'xtatadi.

import { latinToCyrillic } from '@pilla/shared';

/** Nuqta bilan ajratilgan kalit yo'li; `*` — shu ostidagi hammasi. */
const KEEP_KEYS = ['Common.brand', 'Common.tagline', 'Locale.uz', 'Locale.uz-Cyrl', 'Locale.ru', 'Locale.en'];

// Brend va xalqaro qisqartmalar: kirill matnida ham lotincha yoziladi ("AI mentor" → "AI ментор").
// Xizmat va format nomlari hamda cookie nomlari (Maxfiylik siyosatida) ham o'zgarmaydi.
const PROTECTED = [
  'PILLA',
  'AI',
  'Google',
  'Gemini',
  'Gmail',
  'API',
  'HTTPS',
  'Office',
  'NEXT_LOCALE',
  'pilla-session',
  'pilla-signup',
  'pilla_lg_script',
  'cookie',
  'Cookie',
  // Fayl formatlari va klaviatura tugmalari: kirillchaga o'girilsa «ДОCХ», «Cтрл» kabi aralash yozuv chiqardi.
  'PDF',
  'DOCX',
  'PPTX',
  'XLSX',
  'PNG',
  'JPG',
  'JPEG',
  'WebP',
  'MP4',
  'Ctrl',
  'Cmd',
  'Enter',
];
// Faqat alohida so'z sifatida: boshqa so'z ichidagi harflar ketma-ketligiga tegilmaydi.
const protectedPattern = new RegExp(`\\b(${PROTECTED.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g');

function transliterateValue(value) {
  return value
    .split(protectedPattern)
    .map((part) => (PROTECTED.includes(part) ? part : latinToCyrillic(part)))
    .join('');
}

function walk(node, path, overrides) {
  if (node !== null && typeof node === 'object') {
    return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, walk(child, path ? `${path}.${key}` : key, overrides)]));
  }
  if (Object.hasOwn(overrides, path)) return overrides[path];
  if (typeof node !== 'string' || KEEP_KEYS.includes(path)) return node;
  return transliterateValue(node);
}

/** `uz` daraxtidan `uz-Cyrl` daraxtini yaratadi. `overrides` — `{ "Home.hero.title": "..." }`. */
export function buildUzCyrl(uzTree, overrides = {}) {
  return walk(uzTree, '', overrides);
}

export function serialize(tree) {
  return `${JSON.stringify(tree, null, 2)}\n`;
}
