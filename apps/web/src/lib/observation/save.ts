import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { allowObservationRequest, OBSERVATION_LIMITS, sessionSubject } from "./rate-limit";
import { isSignedOut, loadMap, mapDatabaseError } from "./server";
import { type Answers, canonicalJson, clampPosition as position, isUuid, type SaveResult, sanitizeAnswers } from "./shared";

/*
 * Javoblarni saqlash — route handler (`POST /api/observation/answers/{id}`) orqali chaqiriladi, server amali orqali emas:
 * server amali joriy sahifa manziliga yuboriladi va sahifadan ilova ichida chiqish paytida (Next yangi sahifaga o'tib
 * bo'lganda) u sahifa to'plamida bo'lmagani uchun bajarilmasdi — oxirgi matn bazaga yetmasdi (2026-12-03 brauzer testi).
 * Doimiy manzil `keepalive` bilan oyna yopilganda ham yetib boradi.
 */

/**
 * Avtosaqlash: javoblar (xaritaga moslab tozalanadi) va videodagi oxirgi joy. `revision` — brauzer oxirgi ko'rgan
 * javoblar versiyasi; boshqa oyna yoki qurilmada yangiroq javob saqlangan bo'lsa `stale` qaytadi va hech narsa yozilmaydi.
 */
export async function saveAnswers(observationId: string, answers: Answers, at: number | null, revision: number, unacknowledged: readonly Answers[] = []): Promise<SaveResult> {
  if (!isUuid(observationId) || !Number.isSafeInteger(revision) || revision < 0) return { ok: false, error: "notFound" };
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return { ok: false, error: "failed" };
  }
  if (!(await allowObservationRequest(OBSERVATION_LIMITS.save, await sessionSubject(session))).ok) return { ok: false, error: "rateLimited" };
  // Xarita darsdan olinadi (RLS: talaba faqat o'z kuzatuvini va e'lon qilingan darsni ko'radi).
  const { data: row, error } = await session.from("po_observations").select("lesson_id, po_lessons(map_id)").eq("id", observationId).maybeSingle();
  if (error) return { ok: false, error: (await isSignedOut(session)) ? "signedOut" : "failed" };
  const mapId = (row?.po_lessons as { map_id?: string } | null)?.map_id;
  // RLS kirmagan foydalanuvchidan qatorni yashiradi: «topilmadi» o'rniga seans tugaganini aytish.
  if (!row || !mapId) return { ok: false, error: (await isSignedOut(session)) ? "signedOut" : "notFound" };
  const map = await loadMap(session, mapId);
  if (!map.ok) return { ok: false, error: "failed" };
  if (!map.value) return { ok: false, error: "notFound" };
  const structure = map.value.structure;
  const clean = sanitizeAnswers(structure, answers);
  // Bazadagi chegara baytlarda (octet_length): kirill va ʻ/ʼ 2 bayt.
  if (Buffer.byteLength(JSON.stringify(clean), "utf8") >= 200_000) return { ok: false, error: "invalid" };
  const { data: saved, error: saveError } = await session.rpc("po_save_observation", { p_id: observationId, p_answers: clean, p_position: position(at), p_revision: revision });
  if (saveError) {
    if (saveError.hint === "stale") {
      // Oldingi saqlash bazaga yozilgan, lekin javobi yo'qolgan bo'lishi mumkin (tarmoq uzildi). Bazadagi javoblar aynan
      // shu oynaniki bo'lsa — bu ziddiyat emas: versiya qabul qilinadi.
      const { data: current } = await session.from("po_observations").select("answers, answers_revision").eq("id", observationId).maybeSingle();
      if (current && canonicalJson(current.answers) === canonicalJson(clean)) {
        return { ok: true, savedAt: new Date().toISOString(), revision: Number(current.answers_revision) };
      }
      // Bazada aynan shu oynaning natijasi noma'lum saqlashlaridan biri turibdi (javobi yo'qolgan, keyin talaba yozishda
      // davom etgan): bu ham ziddiyat emas — yangi javoblar bazadagi versiya bilan bir marta qayta yoziladi (versiya
      // tekshiruvi saqlanadi). Boshqa oyna yoki qurilmaning javobi bo'lsa — `stale`.
      const stored = current ? canonicalJson(current.answers) : null;
      if (current && unacknowledged.some((candidate) => canonicalJson(sanitizeAnswers(structure, candidate)) === stored)) {
        const { data: retried, error: retryError } = await session.rpc("po_save_observation", {
          p_id: observationId,
          p_answers: clean,
          p_position: position(at),
          p_revision: Number(current.answers_revision),
        });
        if (!retryError) return { ok: true, savedAt: new Date().toISOString(), revision: Number(retried) };
        if (retryError.hint === "stale") return { ok: false, error: "stale" };
        const mapped = mapDatabaseError(retryError.code);
        if (mapped === "failed") console.error(`[pilla-web] observation.save: ${retryError.code}`);
        return { ok: false, error: mapped };
      }
      return { ok: false, error: "stale" };
    }
    const mapped = mapDatabaseError(saveError.code);
    if (mapped === "failed") console.error(`[pilla-web] observation.save: ${saveError.code}`);
    return { ok: false, error: mapped };
  }
  return { ok: true, savedAt: new Date().toISOString(), revision: Number(saved) };
}

