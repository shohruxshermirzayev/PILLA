import "server-only";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { createSupabaseAnonClient } from "@/lib/supabase/server";
import { loadOwnerPhoto, loadPublishedAchievements, type PublicAchievement } from "./server";

/**
 * Ochiq portfolio sahifasi uchun: e'lon qilingan yutuqlar, kirmagan foydalanuvchi (anon) nomidan. Hamma bir xil
 * ro'yxatni ko'radi — Admin ham (qoralamalar faqat Admin bo'limida).
 */
export async function publishedAchievements(): Promise<{ ok: true; items: PublicAchievement[] } | { ok: false }> {
  await connection();
  try {
    return await loadPublishedAchievements(createSupabaseAnonClient());
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { ok: false };
  }
}

/** Ochiq sahifa sarlavhasidagi surat (yo'q bo'lsa `null`). */
export async function ownerPhoto(): Promise<{ version: string } | null> {
  await connection();
  try {
    return await loadOwnerPhoto(createSupabaseAnonClient());
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return null;
  }
}
