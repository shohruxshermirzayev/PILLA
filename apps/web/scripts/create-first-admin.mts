// Birinchi Admin hisobini yaratadi (D-48). Faqat server muhitida, bir marta.
//
//   pnpm --filter @pilla/web admin:create
//
// Kerak: SUPABASE_URL va SUPABASE_SECRET_KEY (server muhiti; apps/web/.env.local yoki o'zgaruvchilar).
// Ma'lumotlar so'raladi: foydalanuvchi nomi, ism, familiya, telefon, parol (parol ekranda ko'rinmaydi).
// Avtomatik ishlatish uchun ular ADMIN_USERNAME, ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_PHONE,
// ADMIN_PASSWORD o'zgaruvchilarida berilishi mumkin.
//
// Baza bu amalni faqat tizimda faol Admin bo'lmaganda bajaradi. Keyingi Adminlarni Admin tayinlaydi.
// Admin birinchi kirishda ikki bosqichli kirishni (TOTP) sozlaydi: busiz Admin huquqlari ishlamaydi.
//
// Node.js 24 TypeScript'ni o'zi o'qiydi (turlar olib tashlanadi): yig'ish kerak emas.

import { authIdentifier, normalizeUsername, normalizeUzPhone, validatePassword, validateUsername } from "@pilla/shared";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface FirstAdminInput {
  username: string;
  firstName: string;
  lastName: string;
  phone: string;
  password: string;
}

export type FirstAdminResult =
  | { ok: true; userId: string; username: string }
  | { ok: false; reason: "invalid" | "admin_exists" | "username_taken" | "phone_taken" | "failed"; detail?: string };

/** Qiymatlarni tekshiradi; xato bo'lsa maydon nomi va xato kodi. */
export function validateFirstAdmin(input: FirstAdminInput): string | null {
  const usernameError = validateUsername(input.username);
  if (usernameError) return `username: ${usernameError}`;
  if (input.firstName.trim() === "" || input.firstName.trim().length > 80) return "firstName: required";
  if (input.lastName.trim() === "" || input.lastName.trim().length > 80) return "lastName: required";
  if (!normalizeUzPhone(input.phone)) return "phone: invalid";
  const passwordError = validatePassword(input.password, { username: input.username });
  if (passwordError) return `password: ${passwordError}`;
  return null;
}

/**
 * Auth hisobi + faol Admin profili. Baza qadami bajarilmasa Auth hisobi qaytarib o'chiriladi.
 * `admin` — maxfiy kalitli mijoz.
 */
export async function createFirstAdmin(admin: SupabaseClient, input: FirstAdminInput): Promise<FirstAdminResult> {
  const invalid = validateFirstAdmin(input);
  if (invalid) return { ok: false, reason: "invalid", detail: invalid };
  const username = normalizeUsername(input.username);

  const created = await admin.auth.admin.createUser({
    email: authIdentifier(username),
    password: input.password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    const code = created.error?.code;
    if (code === "email_exists" || code === "user_already_exists") return { ok: false, reason: "username_taken" };
    return { ok: false, reason: "failed", detail: code ?? created.error?.message };
  }
  const userId = created.data.user.id;

  const { error } = await admin.rpc("bootstrap_admin", {
    p_user_id: userId,
    p_username: username,
    p_phone: normalizeUzPhone(input.phone),
    p_first_name: input.firstName,
    p_last_name: input.lastName,
  });
  if (!error) return { ok: true, userId, username };

  await admin.auth.admin.deleteUser(userId);
  if (error.code === "PL002") return { ok: false, reason: "admin_exists" };
  if (error.code === "PL010") return { ok: false, reason: "username_taken" };
  if (error.code === "PL011") return { ok: false, reason: "phone_taken" };
  return { ok: false, reason: "failed", detail: error.code };
}

const MESSAGES: Record<Exclude<FirstAdminResult, { ok: true }>["reason"], string> = {
  invalid: "Qiymat noto'g'ri",
  admin_exists: "Tizimda faol Admin allaqachon bor. Yangi Adminni mavjud Admin tayinlaydi",
  username_taken: "Bu foydalanuvchi nomi band",
  phone_taken: "Bu telefon raqami bilan hisob bor",
  failed: "Amal bajarilmadi",
};

async function ask(question: string, hidden = false): Promise<string> {
  const { createInterface } = await import("node:readline");
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    // Parol terilayotganda ekranga chiqmaydi.
    const output = rl as unknown as { _writeToOutput: (text: string) => void; output: NodeJS.WritableStream };
    output._writeToOutput = (text: string) => {
      if (text.includes(question)) output.output.write(text);
    };
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    }),
  );
}

async function main(): Promise<number> {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("SUPABASE_URL va SUPABASE_SECRET_KEY berilmagan (namuna: repozitoriy ildizidagi .env.example).");
    return 2;
  }
  const input: FirstAdminInput = {
    username: process.env.ADMIN_USERNAME ?? (await ask("Foydalanuvchi nomi: ")),
    firstName: process.env.ADMIN_FIRST_NAME ?? (await ask("Ism: ")),
    lastName: process.env.ADMIN_LAST_NAME ?? (await ask("Familiya: ")),
    phone: process.env.ADMIN_PHONE ?? (await ask("Telefon (+998 XX XXX XX XX): ")),
    password: process.env.ADMIN_PASSWORD ?? (await ask("Parol (kamida 10 belgi): ", true)),
  };
  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await createFirstAdmin(admin, input);
  if (!result.ok) {
    console.error(`${MESSAGES[result.reason]}${result.detail ? ` (${result.detail})` : ""}.`);
    return 1;
  }
  console.log(`Admin yaratildi: ${result.username}. Endi kiring va ikki bosqichli kirishni (TOTP) sozlang.`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => process.exit(code));
}
