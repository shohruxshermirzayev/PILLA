#!/usr/bin/env node
// PILLA — server uchun yangi tasodifiy sirlarni yaratadi va ularni faylga yozadi (ekranga chiqarmaydi).
//
//   node tools/deploy/generate-secrets.mjs /opt/pilla/.env.production
//
// Yoziladi: POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY (JWT_SECRET bilan imzolangan HS256 JWT,
// muddati 5 yil), AI_INTERNAL_SECRET. Qolganini (domen, Gmail App Password, Gemini kaliti, zaxira) egasi
// infra/production/env.production.example bo'yicha o'zi qo'shadi.
// Fayl mavjud bo'lsa ustidan yozilmaydi. Fayl huquqi 0600 (faqat egasi o'qiydi). Sirlar hech qachon repoga yozilmaydi.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const target = process.argv[2];
if (!target) {
  console.error("Foydalanish: node tools/deploy/generate-secrets.mjs <fayl>");
  process.exit(2);
}
if (existsSync(target)) {
  console.error(`Fayl allaqachon bor — ustidan yozilmaydi: ${target}`);
  process.exit(1);
}

const secret = (bytes) => randomBytes(bytes).toString("base64url");
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Supabase kaliti: `role` da'vosi bilan HS256 JWT (anon yoki service_role). */
export function supabaseKey(role, jwtSecret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const header = b64({ alg: "HS256", typ: "JWT" });
  const payload = b64({ role, iss: "supabase", iat: nowSeconds, exp: nowSeconds + 5 * 365 * 24 * 3600 });
  const signature = createHmac("sha256", jwtSecret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

const jwtSecret = secret(48);
const lines = [
  "# Yaratildi: tools/deploy/generate-secrets.mjs. Bu fayl MAXFIY: repoga, chatga, jurnalga yozilmaydi.",
  `POSTGRES_PASSWORD=${randomBytes(32).toString("hex")}`,
  `JWT_SECRET=${jwtSecret}`,
  `ANON_KEY=${supabaseKey("anon", jwtSecret)}`,
  `SERVICE_ROLE_KEY=${supabaseKey("service_role", jwtSecret)}`,
  `AI_INTERNAL_SECRET=${secret(48)}`,
  "",
];
writeFileSync(target, lines.join("\n"), { mode: 0o600, flag: "wx" });
console.log(`Yozildi: ${target} (0600). Endi env.production.example dagi qolgan qatorlarni qo'shing.`);
