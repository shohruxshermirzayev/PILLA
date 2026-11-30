import { EnvironmentError, serverEnv } from "./lib/env";

/**
 * Node.js serveri ishga tushganda muhit o'zgaruvchilarini tekshiradi (`src/instrumentation.ts` chaqiradi).
 *
 * Ishchi rejimda noto'g'ri sozlama serverni to'xtatadi: yarim sozlangan server ishlab turgandan ko'ra
 * umuman ishga tushmagani ma'qul. Ishlab chiqish rejimida faqat ogohlantirish chiqadi, shunda ochiq
 * sahifalar ustida Supabase'siz ham ishlash mumkin.
 */
export function validateEnvironmentAtStartup(): void {
  try {
    serverEnv();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    if (process.env.NODE_ENV === "production") {
      console.error(`[pilla-web] ${error.message}`);
      process.exit(1);
    }
    console.warn(`[pilla-web] ${error.message} Salomatlik manzili "degraded" qaytaradi.`);
  }
}
