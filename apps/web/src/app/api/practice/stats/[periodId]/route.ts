import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { json, NO_STORE } from "@/lib/observation/http";
import { allowPracticeRequest, PRACTICE_LIMITS } from "@/lib/practice/rate-limit";
import { loadStats } from "@/lib/practice/server";
import { csvCell, isCrossSiteRequest, isUuid } from "@/lib/practice/shared";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type Context = { params: Promise<{ periodId: string }> };

const COLUMNS = [
  ["username", "username"],
  ["studentName", "student"],
  ["groupName", "group"],
  ["courseYear", "course"],
  ["studyForm", "study_form"],
  ["place", "place"],
  ["supervisorName", "supervisor"],
  ["status", "status"],
  ["entriesAccepted", "diary_accepted"],
  ["entriesSubmitted", "diary_submitted"],
  ["observedAccepted", "observed_lessons"],
  ["taughtAccepted", "taught_lessons"],
  ["tasksRequired", "tasks_required"],
  ["tasksAccepted", "tasks_accepted"],
  ["tasksOverdue", "tasks_overdue"],
  ["portfolioAccepted", "portfolio_accepted"],
  ["reportStatus", "report"],
  ["assessmentStatus", "assessment"],
  ["assessmentPercent", "percent"],
] as const;

/**
 * GET /api/practice/stats/{periodId} — davr statistikasi CSV (Excel uchun UTF-8 BOM). Ruxsat bazada (`pp_stats`): Admin —
 * hamma talaba va login; rahbar — faqat o'z talabalari, loginsiz. Har bir eksport audit jurnaliga yoziladi.
 */
export async function GET(request: NextRequest, { params }: Context): Promise<Response> {
  if (isCrossSiteRequest(request.headers)) return new Response(null, { status: 403, headers: NO_STORE });
  await connection();
  const { periodId } = await params;
  if (!isUuid(periodId)) return new Response(null, { status: 404, headers: NO_STORE });
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ error: "signedOut" }, 401);
    const allowed = await allowPracticeRequest(PRACTICE_LIMITS.export, String(userId));
    if (!allowed.ok) return Response.json({ error: "rateLimited" }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } });
    const stats = await loadStats(session, periodId, true);
    if (!stats.ok) return json({ error: "failed" }, 503);
    if (!stats.value) return new Response(null, { status: 404, headers: NO_STORE });
    const lines = [COLUMNS.map(([, header]) => csvCell(header)).join(",")];
    for (const row of stats.value) lines.push(COLUMNS.map(([key]) => csvCell(row[key])).join(","));
    return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="practice-${periodId.slice(0, 8)}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return json({ error: "failed" }, 503);
  }
}
