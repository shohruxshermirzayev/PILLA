// Yuklama sinovi hisoblarini (`ld_` prefiksli, `is_test_account = true`) va ularning ma'lumotlarini sinov bazasidan
// o'chirish. Testlardagi bilan bir xil tozalash tartibi (`supabase/tests/support/api.ts` → removeTestAccounts).
//   node tools/load/cleanup.mjs
import { register } from "node:module";
import { createRequire } from "node:module";
import { assertLocal } from "./support.mjs";

// Test yordamchisi TypeScript'da va `./x.js` deb import qiladi: Node turlarni o'zi olib tashlaydi, kengaytmani esa shu
// kichik hook `.ts` ga almashtiradi.
register(
  "data:text/javascript," +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  try { return await next(specifier, context); }
  catch (error) {
    if (specifier.startsWith(".") && specifier.endsWith(".js")) return next(specifier.slice(0, -3) + ".ts", context);
    throw error;
  }
}`),
);

const { url, secret, publishable, dbUrl } = assertLocal();
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const pg = require("pg");
const { removeTestAccounts } = await import("../../supabase/tests/support/api.ts");

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const { rows } = await db.query("select id::text from public.profiles where username like 'ld\\_%' and is_test_account");
const orphans = await db.query(
  "select u.id::text from auth.users u where u.email like 'ld\\_%@users.pilla.invalid' and not exists (select 1 from public.profiles p where p.id = u.id)",
);
const ids = [...rows.map((r) => r.id), ...orphans.rows.map((r) => r.id)];
console.log(`o'chiriladi: ${ids.length} hisob`);
// Bitta chaqiruvda: davr Admin'niki, biriktirishlar talaba va rahbarlarniki — tartibni yordamchining o'zi belgilaydi.
await removeTestAccounts(db, { url, publicKey: publishable, secretKey: secret }, ids);
const left = await db.query("select count(*)::int as n from public.profiles where username like 'ld\\_%'");
console.log(`qoldi: ${left.rows[0].n}`);
await db.end();
