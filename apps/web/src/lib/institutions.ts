import "server-only";
import type { Locale } from "next-intl";
import type { InstitutionOption } from "@/components/auth/profile-fields";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseAnonClient } from "@/lib/supabase/server";

/** Ko'p tilli nom: tanlangan tildagi qiymat, bo'lmasa o'zbekcha (u har doim bor). */
export function localizedName(name: unknown, locale: Locale): string | null {
  if (name === null || typeof name !== "object") return null;
  const record = name as Record<string, unknown>;
  const value = record[locale] ?? record.uz;
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/**
 * Faol muassasalar ro'yxati (ro'yxatdan o'tish formasi uchun). Ro'yxat ochiq: kirmagan foydalanuvchi ham
 * o'qiy oladi (RLS). Yuklab bo'lmasa `ok: false` — forma muassasa nomini qo'lda yozishga o'tadi.
 */
export async function loadInstitutions(locale: Locale): Promise<{ ok: boolean; items: InstitutionOption[] }> {
  try {
    const { data, error } = await createSupabaseAnonClient()
      .from("institutions")
      .select("id, name")
      .eq("status", "active")
      .abortSignal(AbortSignal.timeout(3000));
    if (error || !data) return { ok: false, items: [] };
    const items = data
      .map((row) => ({ id: String(row.id), label: localizedName(row.name, locale) }))
      .filter((row): row is InstitutionOption => row.label !== null)
      .sort((a, b) => a.label.localeCompare(b.label, locale));
    return { ok: true, items };
  } catch (error) {
    if (error instanceof EnvironmentError) return { ok: false, items: [] };
    throw error;
  }
}
