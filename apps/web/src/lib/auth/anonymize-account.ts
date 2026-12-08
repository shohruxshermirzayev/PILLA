import "server-only";
import { DATABASE_ERRORS } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Hisobni o'chirish (anonimlashtirish) — Admin amali (audit H3; baza mexanizmi: 20261201100000_data_retention.sql §3).
 *
 *   1. `anonymize_profile` Adminning o'z seansi bilan: ruxsat (users.manage, aal2), o'zini va oxirgi Adminni o'chirmaslik,
 *      shaxsiy maydonlarni qaytarib bo'lmas tozalash, rollar va seanslar bekor, audit — bazada, bitta tranzaksiyada.
 *      Karta cheklari: faol chek bekor, fayllar keyingi `receipts-purge` da o'chadi (20261215100000, alohida branch).
 *   2. Auth hisobi YUMSHOQ o'chiriladi (maxfiy kalit): username'dan hosil qilingan email bo'shaydi, kirib bo'lmaydi.
 *   3. Yopiq videolar (`private-videos/<user_id>/`) Storage API orqali o'chiriladi.
 *
 * 2–3 bajarilmasa (tarmoq), amalni qayta bosish xavfsiz: profil allaqachon anonim bo'lsa (PL002) faqat tozalash qayta
 * uriniladi. Boshqa modullardagi fayllar (dars videolari, portfolio, chat ilovalari, loyihalar) o'chirilmaydi — saqlash
 * muddatlari egasi va yurist qarorini kutmoqda (docs/legal/README.md).
 */
export type AnonymizeError = "notFound" | "ownAccount" | "lastAdmin" | "cleanupFailed" | "failed";
export type AnonymizeResult = { ok: true; videosRemoved: number } | { ok: false; error: AnonymizeError };

const PRIVATE_VIDEOS = "private-videos";
const PAGE = 100;

export async function anonymizeAccount(deps: { session: SupabaseClient; admin: SupabaseClient; log?: (event: string, fields: Record<string, unknown>) => void }, userId: string): Promise<AnonymizeResult> {
  const log = deps.log ?? ((event, fields) => console.error(`[pilla-web] ${event} ${JSON.stringify(fields)}`));
  const { error } = await deps.session.rpc("anonymize_profile", { p_user_id: userId });
  if (error && error.code !== DATABASE_ERRORS.invalidState) {
    if (error.code === DATABASE_ERRORS.notFound) return { ok: false, error: "notFound" };
    if (error.code === DATABASE_ERRORS.ownAccount) return { ok: false, error: "ownAccount" };
    if (error.code === DATABASE_ERRORS.lastAdmin) return { ok: false, error: "lastAdmin" };
    log("admin.anonymize", { code: error.code ?? "unknown" });
    return { ok: false, error: "failed" };
  }

  // Bu yerga faqat ruxsati bor Admin yetadi: `anonymize_profile` ruxsatni holatdan oldin tekshiradi (PL001).
  const { error: authError } = await deps.admin.auth.admin.deleteUser(userId, true);
  if (authError && authError.status !== 404) {
    log("admin.anonymize.auth", { status: authError.status ?? 0 });
    return { ok: false, error: "cleanupFailed" };
  }

  let removed = 0;
  // Cheklangan sikl: o'chirish jim muvaffaqiyatsiz bo'lsa ham ro'yxat cheksiz qaytmasin (500 talik foydalanuvchi limitidan ko'p).
  for (let page = 0; page < 20; page += 1) {
    const { data, error: listError } = await deps.admin.storage.from(PRIVATE_VIDEOS).list(userId, { limit: PAGE });
    if (listError) {
      log("admin.anonymize.storage", { step: "list" });
      return { ok: false, error: "cleanupFailed" };
    }
    const names = (data ?? []).filter((item) => item.id !== null).map((item) => `${userId}/${item.name}`);
    if (names.length === 0) break;
    const { error: removeError } = await deps.admin.storage.from(PRIVATE_VIDEOS).remove(names);
    if (removeError) {
      log("admin.anonymize.storage", { step: "remove" });
      return { ok: false, error: "cleanupFailed" };
    }
    removed += names.length;
    if (names.length < PAGE) break;
  }
  return { ok: true, videosRemoved: removed };
}
