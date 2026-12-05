"use server";

import { refresh } from "next/cache";
import { INSTITUTION_LOCALES } from "@/lib/admin-console";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Muassasalar ma'lumotnomasi (D-47): qo'shish, nomini tahrirlash, arxivlash/qaytarish. Ruxsat (settings.manage, aal2),
 * nomni tekshirish (uz majburiy, 200 belgigacha), yagonalik va audit — bazada. O'chirish yo'q.
 */
export interface InstitutionActionState {
  attempt: number;
  error?: "taken" | "invalid" | "notFound" | "failed";
  done?: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function nameFrom(formData: FormData): Record<string, string> | null {
  const name: Record<string, string> = {};
  for (const key of INSTITUTION_LOCALES) {
    const value = formData.get(`name_${key}`);
    const text = typeof value === "string" ? value.normalize("NFC").trim().replace(/\s+/g, " ") : "";
    if (text.length > 200) return null;
    if (text) name[key] = text;
  }
  return name.uz && name.uz.length >= 2 ? name : null;
}

async function call(previous: InstitutionActionState, fn: string, args: Record<string, unknown>): Promise<InstitutionActionState> {
  const next = previous.attempt + 1;
  try {
    const session = await getSupabaseServerClient();
    const { error } = await session.rpc(fn, args);
    if (error) {
      if (error.code === "PL013") return { attempt: next, error: "taken" };
      if (error.code === "22023") return { attempt: next, error: "invalid" };
      if (error.code === "PL001") return { attempt: next, error: "notFound" };
      console.error(`[pilla-web] admin.${fn}: ${String(error.code).slice(0, 40)}`);
      return { attempt: next, error: "failed" };
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { attempt: next, error: "failed" };
  }
  refresh();
  return { attempt: next, done: true };
}

export async function createInstitutionAction(previous: InstitutionActionState, formData: FormData): Promise<InstitutionActionState> {
  const name = nameFrom(formData);
  if (!name) return { attempt: previous.attempt + 1, error: "invalid" };
  return call(previous, "create_institution", { p_name: name });
}

export async function updateInstitutionAction(previous: InstitutionActionState, formData: FormData): Promise<InstitutionActionState> {
  const id = formData.get("id");
  const name = nameFrom(formData);
  if (typeof id !== "string" || !UUID.test(id)) return { attempt: previous.attempt + 1, error: "notFound" };
  if (!name) return { attempt: previous.attempt + 1, error: "invalid" };
  return call(previous, "update_institution", { p_id: id, p_name: name });
}

export async function archiveInstitutionAction(previous: InstitutionActionState, formData: FormData): Promise<InstitutionActionState> {
  const id = formData.get("id");
  const archived = formData.get("archived");
  if (typeof id !== "string" || !UUID.test(id) || (archived !== "1" && archived !== "0")) return { attempt: previous.attempt + 1, error: "notFound" };
  return call(previous, "set_institution_archived", { p_id: id, p_archived: archived === "1" });
}
