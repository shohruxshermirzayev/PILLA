import { mailConfigProblems } from "./email/mail-config.ts";
import { EnvironmentError, parseServerEnv } from "./env.ts";

/**
 * Ishchi (`production`) va sinov (`staging`) serveri sozlamasini tekshirish (`DEPLOY_ENV`).
 *
 * Oddiy muhit sxemasi (`env.ts`) faqat qiymatlar shaklini tekshiradi: lokal ishlab chiqishda ko'p narsa ixtiyoriy.
 * Bu yerda — serverga joylashda xavfli yoki chala sozlamalar: sinov to'lovi yoqilgani, `SITE_URL` HTTPS emasligi,
 * proksi soni aniq berilmagani, pochta chala sozlangani va h.k.
 *
 * Kim chaqiradi: `src/instrumentation-node.ts` (server ishga tushganda: xato bo'lsa ishchi server ishga tushmaydi) va
 * `pnpm --filter @pilla/web check:deploy-env` (joylashdan oldin qo'lda). Natijada faqat o'zgaruvchi nomlari va qoida
 * kodi bo'ladi — qiymat (parol, kalit, manzil) hech qachon.
 */
export type DeployEnvironment = "production" | "staging";

export interface DeployFinding {
  level: "error" | "warning";
  /** Qoida kodi: `SITE_URL_NOT_HTTPS`, `PAYMENTS_TEST_MODE_ON` va h.k. */
  code: string;
  /** Tegishli o'zgaruvchilar nomlari. */
  variables: string[];
}

/** `DEPLOY_ENV` qiymati. Berilmagan bo'lsa — `null` (lokal yoki CI: tekshiruv bajarilmaydi). */
export function deployEnvironment(raw: Record<string, string | undefined>): DeployEnvironment | "invalid" | null {
  const value = raw.DEPLOY_ENV?.trim();
  if (!value) return null;
  return value === "production" || value === "staging" ? value : "invalid";
}

const LOCAL_HOST = /^(127\.\d+\.\d+\.\d+|localhost|\[::1\])$/i;

export function deploymentFindings(raw: Record<string, string | undefined>): DeployFinding[] {
  const target = deployEnvironment(raw);
  if (target === null) return [];
  if (target === "invalid") return [{ level: "error", code: "DEPLOY_ENV_INVALID", variables: ["DEPLOY_ENV"] }];

  const findings: DeployFinding[] = [];
  const error = (code: string, ...variables: string[]) => findings.push({ level: "error", code, variables });
  const warning = (code: string, ...variables: string[]) => findings.push({ level: "warning", code, variables });
  /** Ishchi serverda — xato, sinov serverida — ogohlantirish. */
  const strict = (code: string, ...variables: string[]) =>
    (target === "production" ? error : warning)(code, ...variables);

  let env;
  try {
    env = parseServerEnv(raw);
  } catch (caught) {
    if (caught instanceof EnvironmentError) return [{ level: "error", code: "ENV_INVALID", variables: caught.variables }];
    throw caught;
  }

  if (raw.NODE_ENV !== "production") warning("NODE_ENV_NOT_PRODUCTION", "NODE_ENV");
  if (!env.SUPABASE_SECRET_KEY) error("SUPABASE_SECRET_KEY_MISSING", "SUPABASE_SECRET_KEY");

  // Xatlardagi havolalar va kanonik manzillar shundan: HTTPS bo'lmasa parol tiklash havolasi ochiq tarmoqdan o'tadi.
  if (!env.SITE_URL) error("SITE_URL_MISSING", "SITE_URL");
  else {
    const site = new URL(env.SITE_URL);
    if (site.protocol !== "https:") error("SITE_URL_NOT_HTTPS", "SITE_URL");
    if (LOCAL_HOST.test(site.hostname)) error("SITE_URL_LOCAL", "SITE_URL");
  }

  // Standart qiymatga (1) jim tayanilmaydi: Caddy oldida yana CDN bo'lsa son 2, aks holda mijoz IP'ni soxtalashtiradi.
  if (raw.TRUSTED_PROXY_COUNT === undefined || raw.TRUSTED_PROXY_COUNT.trim() === "") {
    error("TRUSTED_PROXY_COUNT_IMPLICIT", "TRUSTED_PROXY_COUNT");
  } else if (env.TRUSTED_PROXY_COUNT === 0) {
    warning("TRUSTED_PROXY_COUNT_ZERO", "TRUSTED_PROXY_COUNT");
  }

  // Kampus NAT/proksi: butun auditoriya bitta manzildan chiqsa, IP chegaralari semestr boshida ro'yxatdan o'tishni
  // to'xtatadi (H2). Universitet tashqi manzillari ma'lum bo'lgach berilishi kerak.
  if (!env.RATE_LIMIT_SHARED_NETWORKS) warning("RATE_LIMIT_SHARED_NETWORKS_UNSET", "RATE_LIMIT_SHARED_NETWORKS");

  if (env.PAYMENTS_TEST_MODE === "on") error("PAYMENTS_TEST_MODE_ON", "PAYMENTS_TEST_MODE");
  if (env.SESSION_COOKIE_SCOPE) strict("SESSION_COOKIE_SCOPE_SET", "SESSION_COOKIE_SCOPE");

  if (!env.SMTP_HOST) strict("SMTP_MISSING", "SMTP_HOST");
  // Kod nomining boshi — o'zgaruvchi: SMTP_PASSWORD_NOT_APP_PASSWORD → SMTP_PASSWORD.
  for (const problem of mailConfigProblems(env)) error(`MAIL_${problem}`, problem.split("_").slice(0, 2).join("_"));

  if (Boolean(env.AI_SERVICE_URL) !== Boolean(env.AI_INTERNAL_SECRET)) {
    error("AI_PARTIAL", "AI_SERVICE_URL", "AI_INTERNAL_SECRET");
  }

  // Modullar chegarasi xotirada bo'lsa, har bir nusxa o'z hisobini yuritadi (lib/rate-limit/shared.ts).
  const replicas = Number(raw.WEB_REPLICAS ?? "1");
  if (!Number.isInteger(replicas) || replicas < 1) error("WEB_REPLICAS_INVALID", "WEB_REPLICAS");
  else if (replicas > 1 && env.RATE_LIMIT_STORE !== "database") error("RATE_LIMIT_NOT_SHARED", "RATE_LIMIT_STORE", "WEB_REPLICAS");

  return findings;
}

/** Jurnal uchun bir qator: `[error] SITE_URL_NOT_HTTPS (SITE_URL)`. */
export function formatFinding(finding: DeployFinding): string {
  return `[${finding.level}] ${finding.code} (${finding.variables.join(", ")})`;
}
