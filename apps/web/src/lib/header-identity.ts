import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/** Sarlavhada ko'rsatiladigan rol: bir nechta bo'lsa — eng yuqorisi. */
export const HEADER_ROLES = ["admin", "tech_admin", "expert", "student"] as const;
export type HeaderRole = (typeof HEADER_ROLES)[number];

export interface HeaderIdentity {
  firstName: string;
  lastName: string;
  username: string;
  /** Faqat tasdiqlangan (faol) hisob uchun; ariza kutilayotgan bo'lsa — `null`. */
  role: HeaderRole | null;
}

/**
 * Sarlavhadagi profil: kirgan foydalanuvchining o'z seansi bilan, so'rov vaqtida (oldindan tayyorlanmaydi, keshlanmaydi —
 * boshqa foydalanuvchining ismi hech qachon ko'rinmaydi). Profil va rollar faqat `id = auth.uid()` filtri bilan
 * (Admin seansida RLS hammani qaytaradi). Rol — `user_roles` dagi amaldagi global rol, hisob sahifasidagi bilan bir xil
 * manba (`loadAccount`). Bir so'rov ichida bir marta o'qiladi (`cache`): tugma va panel bir xil ma'lumotni ko'rsatadi.
 */
export const loadHeaderIdentity = cache(async (): Promise<HeaderIdentity | null> => {
  await connection();
  let supabase;
  try {
    supabase = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return null;
    throw error;
  }
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return null;
  const userId = String(claims.claims.sub);
  const [profile, roles] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name, username, status").eq("id", userId).maybeSingle(),
    supabase.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null),
  ]);
  if (profile.error || !profile.data) return null;
  const codes = profile.data.status === "active" ? (roles.data ?? []).map((row) => String(row.role_code)) : [];
  return {
    firstName: String(profile.data.first_name ?? ""),
    lastName: String(profile.data.last_name ?? ""),
    username: String(profile.data.username ?? ""),
    role: HEADER_ROLES.find((role) => codes.includes(role)) ?? null,
  };
});

/** Bosh harflar: ism va familiyaning birinchi harfi (Unicode: «Oʻ», kirill ham to'g'ri). */
export function initials(identity: Pick<HeaderIdentity, "firstName" | "lastName" | "username">): string {
  const first = (word: string) => Array.from(word.trim())[0] ?? "";
  const letters = `${first(identity.firstName)}${first(identity.lastName)}`;
  return (letters || first(identity.username) || "?").toLocaleUpperCase("uz");
}
