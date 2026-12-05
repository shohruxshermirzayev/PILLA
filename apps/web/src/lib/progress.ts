import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { type MyProgress, parseMyProgress } from "./progress-shared";

/** Foydalanuvchining o'z seansi bilan (baza faqat o'zinikini qaytaradi). Xato bo'lsa null — bosh sahifa progresssiz ochiladi. */
export async function loadMyProgress(): Promise<MyProgress | null> {
  try {
    const session = await getSupabaseServerClient();
    const { data, error } = await session.rpc("my_progress");
    if (error) {
      console.error(`[pilla-web] account.progress: ${String(error.code).slice(0, 40)}`);
      return null;
    }
    return parseMyProgress(data);
  } catch {
    return null;
  }
}
