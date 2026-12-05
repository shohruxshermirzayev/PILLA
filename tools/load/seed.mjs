// Yuklama sinovi uchun ma'lumot (FAQAT SINOV bazasi): 1 Admin, 20 rahbar, 2000 talaba (20 guruh × 100), bitta ochiq
// amaliyot davri, har talabaga 5 ta kundalik yozuvi. Hisoblar `ld_` prefiksi va `is_test_account = true` bilan.
//
// Ishga tushirish (sinov steki muhit o'zgaruvchilari bilan, docs/LOAD-TEST.md):
//   node tools/load/seed.mjs <chiqish-papkasi>
// Chiqish papkasiga `accounts.json` (parol bilan — repoga qo'shilmaydi) yoziladi. Parollar ekranga chiqmaydi.
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { assertLocal, adminRequest, mapLimit } from "./support.mjs";

const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const pg = require("pg");

const OUT = process.argv[2];
if (!OUT) throw new Error("chiqish papkasi kerak: node tools/load/seed.mjs <papka>");
const STUDENTS = Number(process.env.LOAD_STUDENTS ?? 2000);
const GROUPS = 20;
const ENTRIES = Number(process.env.LOAD_ENTRIES ?? 5);
const { url, secret, dbUrl } = assertLocal();

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const existing = await db.query("select count(*)::int as n from public.profiles where username like 'ld\\_%'");
if (existing.rows[0].n > 0) throw new Error(`bazada ${existing.rows[0].n} ta ld_ hisobi bor — avval: node tools/load/cleanup.mjs`);

const password = `Yuklama-${randomBytes(9).toString("base64url")}`;
const inst = (await db.query("select id from public.institutions order by created_at limit 1")).rows[0]?.id;
if (!inst) throw new Error("muassasa yo'q");

async function createAuth(username) {
  const res = await adminRequest(url, secret, "/auth/v1/admin/users", {
    email: `${username}@users.pilla.invalid`,
    password,
    email_confirm: true,
  });
  if (!res.id) throw new Error(`auth ${username}: ${res.msg ?? res.message ?? "xato"}`);
  return res.id;
}

const t0 = Date.now();
const admin = { username: "ld_admin" };
const experts = Array.from({ length: GROUPS }, (_, i) => ({ username: `ld_r${String(i + 1).padStart(2, "0")}` }));
const students = Array.from({ length: STUDENTS }, (_, i) => ({
  username: `ld_s${String(i + 1).padStart(4, "0")}`,
  group: `LD-${String((i % GROUPS) + 1).padStart(2, "0")}`,
}));
const all = [admin, ...experts, ...students];
let done = 0;
await mapLimit(all, 16, async (account) => {
  account.id = await createAuth(account.username);
  if (++done % 250 === 0) console.log(`auth: ${done}/${all.length}`);
});
console.log(`auth hisoblari: ${all.length} (${Math.round((Date.now() - t0) / 1000)} s)`);

let phone = 9_800_000;
const profileRows = all.map((a) => {
  phone += 1;
  const student = "group" in a;
  return [a.id, a.username, `+99898${phone}`, student ? inst : null, student ? 3 : null, student ? a.group : null];
});
for (let i = 0; i < profileRows.length; i += 500) {
  const chunk = profileRows.slice(i, i + 500);
  const values = chunk.map((_, j) => `($${j * 6 + 1}::uuid, $${j * 6 + 2}, $${j * 6 + 3}, 'active', true, 'FAQAT SINOV', 'Yuklama', $${j * 6 + 4}::uuid, $${j * 6 + 5}::smallint, $${j * 6 + 6})`);
  await db.query(
    `insert into public.profiles (id, username, phone, status, is_test_account, first_name, last_name, institution_id, course_year, group_name) values ${values.join(",")}`,
    chunk.flat(),
  );
}
await db.query("insert into public.user_roles (user_id, role_code) select unnest($1::uuid[]), 'student'", [students.map((s) => s.id)]);
await db.query("insert into public.user_roles (user_id, role_code) select unnest($1::uuid[]), 'expert'", [experts.map((e) => e.id)]);
await db.query("insert into public.user_roles (user_id, role_code) values ($1, 'admin')", [admin.id]);
await db.query(
  "insert into public.expert_assignments (expert_id, institution_id, group_name, module_code, assigned_by) select e, $2, g, 'practice_portfolio', $3 from unnest($1::uuid[], $4::text[]) as t(e, g)",
  [experts.map((e) => e.id), inst, admin.id, experts.map((_, i) => `LD-${String(i + 1).padStart(2, "0")}`)],
);
console.log("profillar, rollar, rahbar biriktirishlari");

/** Funksiyani foydalanuvchi nomidan chaqirish (ilova yo'li bilan bir xil: `authenticated` roli, RLS va tekshiruvlar). */
async function as(userId, sql, params) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated", aal: "aal2" })]);
    await db.query("set local role authenticated");
    const result = await db.query(sql, params);
    await db.query("commit");
    return result.rows;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
}

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const [place] = await as(admin.id, "select public.pp_save_place(null, 'FAQAT SINOV maktabi', 'Namangan', 'Namangan', '1-uy', true) as id", []);
const [period] = await as(
  admin.id,
  "select * from public.pp_save_period(null, null, 'FAQAT SINOV yuklama davri', '2026-2027', $1::date, $2::date, '{3}'::smallint[], $3::uuid, '{}'::jsonb)",
  [day(-30), day(30), inst],
);
await as(admin.id, "select public.pp_set_period_status($1, 'open')", [period.id]);
for (let g = 0; g < GROUPS; g += 1) {
  await as(admin.id, "select * from public.pp_enroll_group($1, $2, 3::smallint, $3, 'full_time', $4, $5)", [
    period.id,
    inst,
    `LD-${String(g + 1).padStart(2, "0")}`,
    place.id,
    experts[g].id,
  ]);
}
const enrollments = new Map(
  (await db.query("select student_id::text, id::text from public.pp_enrollments where period_id = $1", [period.id])).rows.map((r) => [r.student_id, r.id]),
);
if (enrollments.size !== STUDENTS) throw new Error(`biriktirildi: ${enrollments.size}/${STUDENTS}`);
console.log(`davr ochildi, biriktirildi: ${enrollments.size}`);

const text = "FAQAT SINOV: darsni kuzatdim, o'quvchilar bilan guruhda ishladim va natijalarni yozib oldim.";
let entries = 0;
const t1 = Date.now();
for (const student of students) {
  student.enrollment = enrollments.get(student.id);
  for (let k = 0; k < ENTRIES; k += 1) {
    await as(student.id, "select * from public.pp_save_entry($1, null, null, $2::date, 'Maktab', $3, $3, $3, $3)", [
      student.enrollment,
      day(-(k + 1)),
      text,
    ]);
    entries += 1;
  }
  if (entries % 2000 === 0) console.log(`kundalik: ${entries}`);
}
console.log(`kundalik yozuvlari: ${entries} (${Math.round((Date.now() - t1) / 1000)} s)`);
await db.end();

mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "accounts.json"),
  JSON.stringify({ password, period: period.id, admin: admin.username, experts: experts.map((e) => e.username), students: students.map((s) => ({ username: s.username, enrollment: s.enrollment })) }),
  { mode: 0o600 },
);
console.log(`tayyor: ${Math.round((Date.now() - t0) / 1000)} s; hisoblar ro'yxati: ${join(OUT, "accounts.json")}`);
