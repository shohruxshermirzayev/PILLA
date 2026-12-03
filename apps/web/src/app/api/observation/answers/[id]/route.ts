import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { isSameOrigin, json, NO_STORE } from "@/lib/observation/http";
import { saveAnswers } from "@/lib/observation/save";
import { isUuid, parseSaveRequest, SAVE_BODY_MAX_BYTES } from "@/lib/observation/shared";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/observation/answers/{id} — kuzatuv javoblarini avtosaqlash (tana: `{ answers, at, revision, unacknowledged }`).
 * Doimiy manzil: sahifadan ilova ichida chiqish paytida ham bajariladi va brauzer `keepalive` bilan yuborishi mumkin
 * (oyna yopilganda ham yetib boradi). Javob — `SaveResult` (mantiqiy xato ham 200 bilan; shakl xatosi — 400).
 * Ruxsat va holat bazada (`po_save_observation`); boshqa saytdan yuborilgan so'rov rad etiladi.
 */
export async function POST(request: NextRequest, { params }: Context): Promise<Response> {
  await connection();
  if (!isSameOrigin(request)) return new Response(null, { status: 403, headers: NO_STORE });
  const { id } = await params;
  if (!isUuid(id)) return json({ ok: false, error: "notFound" }, 404);
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (contentType !== "application/json") return json({ ok: false, error: "invalid" }, 415);
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > SAVE_BODY_MAX_BYTES) return json({ ok: false, error: "invalid" }, 413);
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > SAVE_BODY_MAX_BYTES) return json({ ok: false, error: "invalid" }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "invalid" }, 400);
  }
  const input = parseSaveRequest(raw);
  if (!input) return json({ ok: false, error: "invalid" }, 400);
  const result = await saveAnswers(id, input.answers, input.at, input.revision, input.unacknowledged);
  if (!result.ok && result.error === "rateLimited") return Response.json(result, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  return json(result);
}
