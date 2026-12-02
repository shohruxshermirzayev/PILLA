// Mavjud faol Admin parolini o'rnatish — FAQAT lokal ishlab chiqish muhitida (Supabase 127.0.0.1/localhost).
//
//   pnpm --filter @pilla/web admin:password
//
// Qachon kerak: Admin parolini unutganda yoki birinchi Admin yaratilganda parol xato terilganda (boshqa Admin bo'lmasa,
// parolni tiklash kodini beradigan odam yo'q). Ishchi serverda ishlamaydi: u yerda parol Admin bergan tiklash kodi
// bilan tiklanadi (/recover).
//
// Foydalanuvchi nomi va yangi parol so'raladi; parol ekranda ko'rinmaydi, ikki marta kiritiladi, loyiha qoidasi
// (kamida 10 belgi, keng tarqalgan emas, username'ga teng emas) bilan tekshiriladi. Parolni Supabase Auth xeshlab
// saqlaydi; skript uni hech qayerga yozmaydi. Boshqa hisoblarga, rollarga va ikki bosqichli kirishga tegilmaydi.
// Kerak: apps/web/.env.local dagi SUPABASE_URL va SUPABASE_SECRET_KEY. Admin rolini tekshirish uchun lokal PostgreSQL'ga
// faqat o'qish so'rovi yuboriladi (maxfiy kalitli mijozga jadvallar ataylab ochilmagan — D-46): SUPABASE_DB_URL yoki
// lokal standart manzil (supabase/README.md).

import { authIdentifier, normalizeUsername, validatePassword, validateUsername } from "@pilla/shared";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { askNewPassword, createPrompter } from "./prompt.mts";

export type SetPasswordResult =
  | { ok: true; username: string }
  | { ok: false; reason: "not_local" | "invalid_username" | "invalid_password" | "not_found" | "not_admin" | "failed"; detail?: string };

/** Faqat lokal Supabase manzili (ishchi serverdagi hisoblarga bu yo'l bilan tegib bo'lmasin). */
export function isLocalSupabase(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

/** Hisob holati (lokal bazadan o'qiladi). */
export interface AccountLookup {
  (username: string): Promise<{ id: string; status: string; isAdmin: boolean } | null>;
}

/** Lokal PostgreSQL'dan: profil, holat va bekor qilinmagan Admin roli. */
export function databaseLookup(database: pg.Client): AccountLookup {
  return async (username) => {
    const { rows } = await database.query<{ id: string; status: string; is_admin: boolean }>(
      `select p.id::text, p.status::text,
              exists (select 1 from public.user_roles r where r.user_id = p.id and r.role_code = 'admin' and r.revoked_at is null) as is_admin
         from public.profiles p where p.username = $1`,
      [username],
    );
    return rows[0] ? { id: rows[0].id, status: rows[0].status, isAdmin: rows[0].is_admin } : null;
  };
}

/** Mavjud faol Admin'ning parolini o'rnatadi. `admin` — maxfiy kalitli mijoz. */
export async function setAdminPassword(
  admin: SupabaseClient,
  url: string,
  lookup: AccountLookup,
  rawUsername: string,
  password: string,
): Promise<SetPasswordResult> {
  if (!isLocalSupabase(url)) return { ok: false, reason: "not_local" };
  const username = normalizeUsername(rawUsername);
  if (validateUsername(username)) return { ok: false, reason: "invalid_username" };
  const passwordError = validatePassword(password, { username });
  if (passwordError) return { ok: false, reason: "invalid_password", detail: passwordError };

  const account = await lookup(username);
  if (!account) return { ok: false, reason: "not_found" };
  if (account.status !== "active" || !account.isAdmin) return { ok: false, reason: "not_admin" };
  // Profil va Auth hisobi bir xil id bilan bog'langanini tekshirish (texnik email ham mos bo'lishi shart).
  const user = await admin.auth.admin.getUserById(account.id);
  if (user.error || !user.data.user) return { ok: false, reason: "failed", detail: user.error?.code ?? "no_auth_user" };
  if (user.data.user.email !== authIdentifier(username)) return { ok: false, reason: "failed", detail: "identity_mismatch" };

  const updated = await admin.auth.admin.updateUserById(account.id, { password });
  if (updated.error) return { ok: false, reason: "failed", detail: updated.error.code ?? updated.error.message };
  return { ok: true, username };
}

const MESSAGES: Record<Exclude<SetPasswordResult, { ok: true }>["reason"], string> = {
  not_local: "Bu buyruq faqat lokal Supabase (127.0.0.1) bilan ishlaydi. Ishchi serverda parol tiklash kodi bilan tiklanadi",
  invalid_username: "Foydalanuvchi nomi noto'g'ri",
  invalid_password: "Parol qoidaga mos emas (kamida 10 belgi, keng tarqalgan bo'lmasin, foydalanuvchi nomiga teng bo'lmasin)",
  not_found: "Bunday foydalanuvchi yo'q",
  not_admin: "Bu hisob faol Admin emas — parol o'zgartirilmadi",
  failed: "Amal bajarilmadi",
};

async function main(): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("SUPABASE_URL va SUPABASE_SECRET_KEY berilmagan (apps/web/.env.local).");
    return 2;
  }
  if (!isLocalSupabase(url)) {
    console.error(`${MESSAGES.not_local}.`);
    return 2;
  }
  const prompter = createPrompter();
  let username: string;
  let password: string | null;
  try {
    username = await prompter.ask("Admin foydalanuvchi nomi: ");
    password = await askNewPassword(prompter, "Yangi parol (kamida 10 belgi)");
  } finally {
    prompter.close();
  }
  if (password === null) {
    console.error("Parollar uch marta mos kelmadi. Hech narsa o'zgartirilmadi.");
    return 1;
  }
  const databaseUrl = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  if (!isLocalSupabase(databaseUrl.replace(/^postgres(ql)?:/, "http:"))) {
    console.error(`${MESSAGES.not_local}.`);
    return 2;
  }
  const database = new pg.Client({ connectionString: databaseUrl });
  await database.connect();
  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  let result: SetPasswordResult;
  try {
    result = await setAdminPassword(admin, url, databaseLookup(database), username, password);
  } finally {
    await database.end();
  }
  if (!result.ok) {
    console.error(`${MESSAGES[result.reason]}${result.detail ? ` (${result.detail})` : ""}.`);
    return 1;
  }
  console.log(`Parol o'rnatildi: ${result.username}. Endi shu parol bilan kiring.`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => process.exit(code));
}
