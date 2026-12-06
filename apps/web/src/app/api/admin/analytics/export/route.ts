import { hasLocale } from "next-intl";
import type { NextRequest } from "next/server";
import { connection } from "next/server";
import { routing } from "@/i18n/routing";
import { analyticsSheets, loadAnalytics } from "@/lib/analytics/server";
import { parseQuery, toCsv } from "@/lib/analytics/shared";
import { buildXlsx } from "@/lib/analytics/xlsx";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/**
 * GET /api/admin/analytics/export?format=csv|xlsx&locale=…&<filtrlar> — analitika markazidagi tanlov bo'yicha jadvallar
 * (umumiy ko'rsatkichlar, bo'laklar, modullar, taqsimot, portfolio). Ruxsat bazada (`admin_analytics` — users.read/all):
 * Admin bo'lmasa 404 (bo'lim mavjudligi oshkor qilinmaydi). Faqat sonlar va guruh nomlari — shaxsiy ma'lumot yo'q.
 */
export async function GET(request: NextRequest): Promise<Response> {
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403, headers: NO_STORE });
  await connection();
  const params = request.nextUrl.searchParams;
  const format = params.get("format");
  if (format !== "csv" && format !== "xlsx") return new Response(null, { status: 400, headers: NO_STORE });
  const requested = params.get("locale") ?? "";
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  try {
    const session = await getSupabaseServerClient();
    const { data: claims } = await session.auth.getClaims();
    if (!claims?.claims?.sub) return new Response(null, { status: 401, headers: NO_STORE });
    const query = parseQuery(params);
    const result = await loadAnalytics(session, query);
    if (!result.ok) return new Response(null, { status: result.reason === "invalid" ? 400 : result.reason === "forbidden" ? 404 : 503, headers: NO_STORE });
    const sheets = await analyticsSheets(result.value, query, locale);
    const name = `pilla-analitika-${result.value.period.from}_${result.value.period.to}`;
    if (format === "csv") {
      return new Response(toCsv(sheets), {
        status: 200,
        headers: { ...NO_STORE, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` },
      });
    }
    const body = buildXlsx(sheets);
    return new Response(body.buffer as ArrayBuffer, {
      status: 200,
      headers: {
        ...NO_STORE,
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${name}.xlsx"`,
      },
    });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return new Response(null, { status: 503, headers: NO_STORE });
  }
}
