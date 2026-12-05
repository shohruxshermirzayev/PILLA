// Yuklama sinovi uchun seans cookie'lari: ilovadagi bilan aynan bir xil (`@supabase/ssr`, nom `pilla-session`).
// Har hisob haqiqiy parol bilan kiradi (Auth'da seans yaratiladi — bazadagi seansga bog'liq kirish tekshiruvi ishlaydi).
//   node tools/load/sessions.mjs <papka> [talabalar soni=300]
// `<papka>/accounts.json` (seed.mjs) o'qiladi, `<papka>/sessions.json` yoziladi (tokenlar — repoga qo'shilmaydi).
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assertLocal } from "./support.mjs";

const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { createServerClient } = require("@supabase/ssr");

const DIR = process.argv[2];
const COUNT = Number(process.argv[3] ?? 300);
const { url, publishable } = assertLocal();
const accounts = JSON.parse(readFileSync(join(DIR, "accounts.json"), "utf8"));

async function signIn(username) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const jar = new Map();
    const client = createServerClient(url, publishable, {
      cookieOptions: { name: "pilla-session", httpOnly: true, secure: false, sameSite: "lax", path: "/" },
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (list) => {
          for (const { name, value } of list) value ? jar.set(name, value) : jar.delete(name);
        },
      },
    });
    const { error } = await client.auth.signInWithPassword({ email: `${username}@users.pilla.invalid`, password: accounts.password });
    if (!error) return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    if (error.status !== 429) throw new Error(`${username}: ${error.status} ${error.code ?? ""}`);
    // Auth'ning IP bo'yicha chegarasi (sinov steki standarti): kutib qayta urinadi.
    await new Promise((resolve) => setTimeout(resolve, 15_000));
  }
  throw new Error(`${username}: 429 davom etdi`);
}

const out = [];
const students = accounts.students.slice(0, COUNT);
for (const [index, student] of students.entries()) {
  out.push({ role: "student", cookie: await signIn(student.username), enrollment: student.enrollment });
  if ((index + 1) % 50 === 0) console.log(`seanslar: ${index + 1}/${students.length}`);
}
for (const expert of accounts.experts) out.push({ role: "expert", cookie: await signIn(expert) });
writeFileSync(join(DIR, "sessions.json"), JSON.stringify(out), { mode: 0o600 });
console.log(`yozildi: ${out.length} seans`);
