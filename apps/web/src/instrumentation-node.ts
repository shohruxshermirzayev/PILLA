import { deployEnvironment, deploymentFindings, formatFinding } from "./lib/deploy-check";
import { EnvironmentError, serverEnv } from "./lib/env";
import { installJsonConsole } from "./lib/log/json-console";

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

/**
 * `DEPLOY_ENV` berilgan serverda (ishchi yoki sinov) — joylash qoidalari (`lib/deploy-check.ts`). Xato bo'lsa ishchi
 * rejimdagi server ishga tushmaydi; ogohlantirishlar jurnalga yoziladi. Jurnalda faqat qoida kodi va o'zgaruvchi nomi.
 */
export function validateDeploymentAtStartup(): void {
  // `next build` ham instrumentation'ni yuklaydi. Docker yig'ishida DEPLOY_ENV va SITE_URL build argumenti sifatida
  // beriladi (robots.txt, sitemap va meta teglar uchun), lekin sirlar yo'q — tekshiruv faqat server ishga tushganda.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const findings = deploymentFindings(process.env);
  for (const finding of findings) {
    (finding.level === "error" ? console.error : console.warn)(`[pilla-web] deploy_check ${formatFinding(finding)}`);
  }
  if (findings.some((finding) => finding.level === "error") && process.env.NODE_ENV === "production") process.exit(1);
  if (deployEnvironment(process.env) && process.env.SUPABASE_SECRET_KEY) void reportStaffMfaFlag();
}

/**
 * Xodimlar uchun majburiy TOTP (`staff_mfa_required`, docs/deploy/ADMIN-MFA.md) yoqilmagan bo'lsa — jurnalda ogohlantirish.
 * Server ishga tushishini to'xtatmaydi: birinchi Admin TOTP'ni yoqishi uchun bayroq dastlab o'chiq bo'ladi.
 */
async function reportStaffMfaFlag(): Promise<void> {
  try {
    const { createSupabaseAdminClient } = await import("./lib/supabase/admin");
    const { data, error } = await createSupabaseAdminClient().rpc("staff_mfa_required");
    if (error) console.warn("[pilla-web] deploy_check [warning] DB_UNREACHABLE_OR_NOT_MIGRATED (SUPABASE_URL)");
    else if (data !== true) console.warn("[pilla-web] deploy_check [warning] STAFF_MFA_NOT_REQUIRED ()");
  } catch {
    console.warn("[pilla-web] deploy_check [warning] DB_UNREACHABLE_OR_NOT_MIGRATED (SUPABASE_URL)");
  }
}

/** `LOG_FORMAT=json` — jurnal bitta qatorli JSON (`lib/log/json-console.ts`). Konteynerda yoqilgan (Dockerfile). */
export function installJsonLogging(): void {
  if (process.env.LOG_FORMAT === "json") installJsonConsole("web");
}
