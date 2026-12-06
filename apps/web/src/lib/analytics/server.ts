import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { type Analytics, type AnalyticsQuery, MODULES, parseAnalytics, rpcFilters, type Sheet } from "@/lib/analytics/shared";
import { localizedName } from "@/lib/institutions";

/**
 * Admin analitika: o'qish Adminning o'z seansi bilan, ruxsat bazada (`admin_analytics` — users.read/all). Xato sababi
 * javobga chiqmaydi, jurnalga faqat texnik kod.
 */
export type LoadedAnalytics = { ok: true; value: Analytics } | { ok: false; reason: "invalid" | "forbidden" | "failed" };

export async function loadAnalytics(session: SupabaseClient, query: AnalyticsQuery): Promise<LoadedAnalytics> {
  const { data, error } = await session.rpc("admin_analytics", {
    p_from: query.from,
    p_to: query.to,
    p_bucket: query.bucket,
    p_filters: rpcFilters(query.filters),
  });
  if (error) {
    const reason = error.code === "22023" ? "invalid" : error.code === "PL001" ? "forbidden" : "failed";
    // Kutilgan javoblar (noto'g'ri davr, ruxsat yo'q) jurnalni to'ldirmaydi; faqat kutilmagan xato yoziladi.
    if (reason === "failed") console.error(`[pilla-web] admin.analytics: ${String(error.code).slice(0, 40)}`);
    return { ok: false, reason };
  }
  return { ok: true, value: parseAnalytics(data) };
}

/** Tanlangan filtrlarni odam o'qiydigan matnga (hisobot, taqdimot va eksport sarlavhasi). */
export async function describeFilters(a: Analytics, query: AnalyticsQuery, locale: Locale): Promise<string[]> {
  const t = await getTranslations({ locale, namespace: "Admin.analytics" });
  const tf = await getTranslations({ locale, namespace: "Auth.fields" });
  const f = query.filters;
  const out: string[] = [];
  if (f.institution) {
    const match = a.options.institutions.find((item) => item.id === f.institution);
    out.push(`${t("filters.institution")}: ${(match && localizedName(match.name, locale)) || "—"}`);
  }
  if (f.faculty) out.push(`${t("filters.faculty")}: ${f.faculty}`);
  if (f.specialization) out.push(`${t("filters.specialization")}: ${f.specialization}`);
  if (f.course) out.push(`${t("filters.course")}: ${f.course}`);
  if (f.group) out.push(`${t("filters.group")}: ${f.group}`);
  if (f.studyForm) out.push(`${t("filters.studyForm")}: ${tf(`studyForm.options.${f.studyForm}` as Parameters<typeof tf>[0])}`);
  if (f.module) out.push(`${t("filters.module")}: ${t(`modules.${f.module}` as Parameters<typeof t>[0])}`);
  return out;
}

/** Eksport jadvallari: CSV va Excel bir xil ma'lumotdan. Faqat sonlar va guruh nomlari — shaxsiy ma'lumot yo'q. */
export async function analyticsSheets(a: Analytics, query: AnalyticsQuery, locale: Locale): Promise<Sheet[]> {
  const t = await getTranslations({ locale, namespace: "Admin.analytics" });
  const filters = await describeFilters(a, query, locale);
  const tf = await getTranslations({ locale, namespace: "Auth.fields" });
  const label = (key: string) => t(key as Parameters<typeof t>[0]);
  const status = (group: "projectStatuses" | "portfolioStatuses", key: string) => (t.has(`${group}.${key}` as Parameters<typeof t>[0]) ? label(`${group}.${key}`) : key);
  return [
    {
      name: t("export.sheets.summary"),
      rows: [
        [t("export.columns.metric"), t("export.columns.value")],
        [t("export.meta.generated"), a.generatedAt],
        [t("export.meta.period"), `${a.period.from} — ${a.period.to}`],
        [t("export.meta.bucket"), label(`buckets.${a.period.bucket}`)],
        [t("export.meta.timezone"), a.timezone],
        [t("export.meta.filters"), filters.length ? filters.join("; ") : t("export.meta.noFilters")],
        [t("export.meta.source"), t("source")],
        [t("export.meta.excluded"), a.excludedTestAccounts],
        [t("kpi.total"), a.kpis.total],
        [t("kpi.newToday"), a.kpis.newToday],
        [t("kpi.new7d"), a.kpis.new7d],
        [t("kpi.new30d"), a.kpis.new30d],
        [t("kpi.newInPeriod"), a.kpis.newInPeriod],
        [t("kpi.activeInPeriod"), a.kpis.activeInPeriod],
        [t("kpi.inactiveInPeriod"), a.kpis.inactiveInPeriod],
        [t("kpi.activeAccounts"), a.kpis.activeAccounts],
        [t("tasks.exercises"), a.tasks.exercises],
        [t("tasks.exercisesCorrect"), a.tasks.exercisesCorrect],
        [t("tasks.tests"), a.tasks.tests],
        [t("tasks.assignments"), a.tasks.assignments],
        [t("tasks.lectures"), a.tasks.lectures],
      ],
    },
    {
      name: t("export.sheets.series"),
      rows: [
        [
          t("export.columns.start"),
          t("export.columns.end"),
          t("series.new"),
          t("series.total"),
          t("series.active"),
          ...MODULES.map((key) => label(`modules.${key}`)),
          t("tasks.exercises"),
          t("tasks.tests"),
          t("tasks.assignments"),
        ],
        ...a.series.map((p) => [p.start, p.end, p.new, p.total, p.active, ...MODULES.map((key) => p.modules[key]), p.tasks.exercises, p.tasks.tests, p.tasks.assignments]),
      ],
    },
    {
      name: t("export.sheets.modules"),
      rows: [[t("export.columns.module"), t("export.columns.events"), t("export.columns.students")], ...MODULES.map((key) => [label(`modules.${key}`), a.modules[key].events, a.modules[key].students])],
    },
    {
      name: t("export.sheets.distribution"),
      rows: [
        [t("export.columns.dimension"), t("export.columns.group"), t("export.columns.users")],
        ...a.distribution.institution.map((row) => [t("filters.institution"), localizedName(row.name, locale) ?? "—", row.n]),
        ...a.distribution.faculty.map((row) => [t("filters.faculty"), row.label, row.n]),
        ...a.distribution.specialization.map((row) => [t("filters.specialization"), row.label, row.n]),
        ...a.distribution.course.map((row) => [t("filters.course"), row.label, row.n]),
        ...a.distribution.studyForm.map((row) => [t("filters.studyForm"), tf.has(`studyForm.options.${row.label}` as Parameters<typeof tf>[0]) ? tf(`studyForm.options.${row.label}` as Parameters<typeof tf>[0]) : row.label, row.n]),
        [t("distribution.unspecified"), "—", a.distribution.unspecified],
      ],
    },
    {
      name: t("export.sheets.portfolio"),
      rows: [
        [t("export.columns.metric"), t("export.columns.group"), t("export.columns.value")],
        ...Object.entries(a.portfolio.projects).map(([key, n]) => [t("portfolio.projects"), status("projectStatuses", key), n]),
        [t("portfolio.projectsNew"), "—", a.portfolio.projectsNew],
        ...Object.entries(a.portfolio.portfolioItems).map(([key, n]) => [t("portfolio.items"), status("portfolioStatuses", key), n]),
        [t("portfolio.itemsNew"), "—", a.portfolio.portfolioNew],
        [t("portfolio.competition"), "—", a.portfolio.competitionEntries],
      ],
    },
  ];
}
