// P moduli: diagnostik xarita va rubrika qoralamalarini (v1) migratsiyaga aylantiradi.
//   node supabase/content/pedagogical-observation/build-seed.mjs
// Natija: supabase/migrations/20261202100100_po_seed_content.sql. Manba — shu papkadagi JSON fayllar (egasi yoki
// Expert ko'rib chiqadi). Migratsiya versiyalarni QORALAMA sifatida qo'shadi; tasdiqlashni Admin interfeysda qiladi.
import { readFileSync, writeFileSync } from "node:fs";

const here = new URL(".", import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here), "utf8"));
const map = read("diagnostic-map.v1.json");
const rubric = read("rubric.v1.json");

const TAG = "$" + "po" + "$";
const split = ({ code, version, title, ...structure }) => ({ code, version, title, structure });
const quote = (value) => {
  const text = JSON.stringify(value);
  if (text.includes(TAG)) throw new Error("matnda ajratuvchi teg bor");
  return `${TAG}${text}${TAG}::jsonb`;
};
const row = (table, { code, version, title, structure }) =>
  `insert into public.${table} (code, version, title, structure)\nvalues ('${code}', ${version}, ${quote(title)}, ${quote(structure)})\non conflict (code, version) do nothing;`;

const sql = `-- P moduli: diagnostik kuzatuv xaritasi va baholash rubrikasining birinchi versiyalari — QORALAMA.
-- Manba: supabase/content/pedagogical-observation/*.v1.json; yaratilgan: build-seed.mjs (qo'lda tahrirlanmaydi).
-- Pedagogik mazmun loyiha egasi yoki vakolatli mutaxassis (Expert) ko'rib chiqib, Admin tasdiqlamaguncha yakuniy emas
-- (D-63 tamoyili; docs/modules/pedagogical-observation/docs/pedagogical-methodology.md). Tasdiqlanmagan versiya bilan
-- dars e'lon qilinmaydi.

${row("po_maps", split(map))}

${row("po_rubrics", split(rubric))}
`;
writeFileSync(new URL("../../migrations/20261202100100_po_seed_content.sql", here), sql);
console.log("yozildi: supabase/migrations/20261202100100_po_seed_content.sql");
