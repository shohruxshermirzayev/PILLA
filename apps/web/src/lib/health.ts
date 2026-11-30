import type { SupabaseClient } from "@supabase/supabase-js";

export type CheckState = "up" | "down";

export interface HealthReport {
  status: "ok" | "degraded";
  service: "pilla-web";
  time: string;
  checks: {
    database: CheckState;
  };
}

/** Baza shu vaqt ichida javob bermasa "ishlamayapti" deb hisoblanadi. */
export const DATABASE_TIMEOUT_MS = 2000;

/**
 * Bazaga yetib borish tekshiruvi: Supabase REST API orqali `public.health()` chaqiriladi.
 * Javob kelsa, API shlyuzi, REST xizmati va baza ishlayapti.
 *
 * Xato sababi ataylab qaytarilmaydi: ichki tafsilot (manzil, port, xato matni) tashqariga chiqmasin.
 */
export async function checkDatabase(
  client: Pick<SupabaseClient, "rpc">,
  timeoutMs: number = DATABASE_TIMEOUT_MS,
): Promise<CheckState> {
  try {
    const { data, error } = await client.rpc("health").abortSignal(AbortSignal.timeout(timeoutMs));
    return !error && data === "ok" ? "up" : "down";
  } catch {
    return "down";
  }
}

export function buildHealthReport(database: CheckState, now: Date = new Date()): HealthReport {
  return {
    status: database === "up" ? "ok" : "degraded",
    service: "pilla-web",
    time: now.toISOString(),
    checks: { database },
  };
}
