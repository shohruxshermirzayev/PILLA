import { STUDY_FORMS } from "@/lib/study-forms";

/**
 * Admin analitika markazi — brauzer va server uchun umumiy qism (server-only emas): so'rov parametrlari (davr, bo'lak,
 * filtrlar), bazadan kelgan javobni turga keltirish va eksport jadvallari (CSV, Excel, chop etish bir xil ma'lumotdan).
 * Raqamlar faqat `admin_analytics` dan (supabase/migrations/20261209100000_admin_analytics.sql) — bu yerda hisoblanmaydi.
 */

export const MODULES = ["observation", "integration", "linguistics", "projects", "practice"] as const;
export type ModuleKey = (typeof MODULES)[number];
export const BUCKETS = ["day", "week", "month", "year"] as const;
export type Bucket = (typeof BUCKETS)[number];
export const PRESETS = ["7d", "30d", "90d", "365d", "all", "custom"] as const;
export type Preset = (typeof PRESETS)[number];
export { STUDY_FORMS } from "@/lib/study-forms";

export interface AnalyticsFilters {
  institution?: string;
  faculty?: string;
  specialization?: string;
  group?: string;
  course?: number;
  studyForm?: string;
  module?: ModuleKey;
}

export interface AnalyticsQuery {
  preset: Preset;
  /** null — butun davr (birinchi haqiqiy hisobdan). */
  from: string | null;
  to: string;
  bucket: Bucket | null;
  filters: AnalyticsFilters;
}

type Counts = Record<string, number>;

export interface SeriesPoint {
  start: string;
  end: string;
  new: number;
  total: number;
  active: number;
  modules: Record<ModuleKey, number>;
  tasks: { exercises: number; tests: number; assignments: number };
}

export interface Share {
  label: string;
  n: number;
}

export interface Analytics {
  generatedAt: string;
  timezone: string;
  period: { from: string; to: string; requestedTo: string; bucket: Bucket };
  excludedTestAccounts: number;
  kpis: {
    total: number;
    byStatus: Counts;
    newToday: number;
    new7d: number;
    new30d: number;
    newInPeriod: number;
    activeInPeriod: number;
    activeAccounts: number;
    inactiveInPeriod: number;
  };
  series: SeriesPoint[];
  modules: Record<ModuleKey, { events: number; students: number }>;
  tasks: { exercises: number; exercisesCorrect: number; tests: number; assignments: number; lectures: number };
  distribution: {
    faculty: Share[];
    specialization: Share[];
    course: Share[];
    studyForm: Share[];
    institution: { id: string; name: unknown; n: number }[];
    unspecified: number;
  };
  portfolio: { projects: Counts; projectsNew: number; portfolioItems: Counts; portfolioNew: number; competitionEntries: number };
  options: { institutions: { id: string; name: unknown }[]; faculties: string[]; specializations: string[]; groups: string[]; studyForms: string[] };
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TEXT = 200;

/** Kalendar sanasi (YYYY-MM-DD) haqiqiymi — 2026-02-30 kabi qiymatlar rad etiladi. */
export function isDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function shiftDate(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Toshkent bo'yicha bugungi sana (kun chegarasi bazadagi bilan bir xil). */
export function tashkentToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

function param(params: Params, key: string): string {
  const raw = params instanceof URLSearchParams ? params.get(key) : params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim().slice(0, MAX_TEXT) : "";
}

/**
 * URL parametrlaridan so'rov. Noto'g'ri qiymat jim tuzatiladi (standart davr — 30 kun), shuning uchun sahifa har doim
 * ochiladi; bazadagi tekshiruv baribir yakuniy.
 */
export function parseQuery(params: Params, today: string = tashkentToday()): AnalyticsQuery {
  const presetRaw = param(params, "period");
  let preset: Preset = (PRESETS as readonly string[]).includes(presetRaw) ? (presetRaw as Preset) : "30d";
  let from: string | null;
  let to = today;
  if (preset === "custom") {
    const f = param(params, "from");
    const t = param(params, "to");
    if (isDate(f) && isDate(t) && f <= t && t <= today && Date.parse(t) - Date.parse(f) <= 3660 * 86_400_000) {
      from = f;
      to = t;
    } else {
      preset = "30d";
      from = shiftDate(today, -29);
    }
  } else if (preset === "all") {
    from = null;
  } else {
    from = shiftDate(today, -(Number.parseInt(preset, 10) - 1));
  }
  const bucketRaw = param(params, "bucket");
  const bucket = (BUCKETS as readonly string[]).includes(bucketRaw) ? (bucketRaw as Bucket) : null;

  const filters: AnalyticsFilters = {};
  const institution = param(params, "institution");
  if (UUID.test(institution)) filters.institution = institution.toLowerCase();
  for (const key of ["faculty", "specialization", "group"] as const) {
    const value = param(params, key);
    if (value) filters[key] = value;
  }
  const course = Number.parseInt(param(params, "course"), 10);
  if (Number.isInteger(course) && course >= 1 && course <= 6) filters.course = course;
  const studyForm = param(params, "studyForm");
  if ((STUDY_FORMS as readonly string[]).includes(studyForm)) filters.studyForm = studyForm;
  const moduleKey = param(params, "module");
  if ((MODULES as readonly string[]).includes(moduleKey)) filters.module = moduleKey as ModuleKey;
  return { preset, from, to, bucket, filters };
}

/** So'rovni URL parametrlariga (sahifa, taqdimot, hisobot va eksport havolalari bir xil tanlovni saqlaydi). */
export function querySearch(query: AnalyticsQuery): string {
  const out = new URLSearchParams();
  out.set("period", query.preset);
  if (query.preset === "custom" && query.from) {
    out.set("from", query.from);
    out.set("to", query.to);
  }
  if (query.bucket) out.set("bucket", query.bucket);
  const f = query.filters;
  if (f.institution) out.set("institution", f.institution);
  if (f.faculty) out.set("faculty", f.faculty);
  if (f.specialization) out.set("specialization", f.specialization);
  if (f.group) out.set("group", f.group);
  if (f.course) out.set("course", String(f.course));
  if (f.studyForm) out.set("studyForm", f.studyForm);
  if (f.module) out.set("module", f.module);
  return out.toString();
}

/** Bazaga yuboriladigan filtr obyekti (kalit nomlari bazadagi bilan bir xil). */
export function rpcFilters(filters: AnalyticsFilters): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (filters.institution) out.institution = filters.institution;
  if (filters.faculty) out.faculty = filters.faculty;
  if (filters.specialization) out.specialization = filters.specialization;
  if (filters.group) out.group = filters.group;
  if (filters.course) out.course = filters.course;
  if (filters.studyForm) out.study_form = filters.studyForm;
  if (filters.module) out.module = filters.module;
  return out;
}

export const hasFilters = (filters: AnalyticsFilters) => Object.keys(filters).length > 0;

const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : Number(value ?? 0) || 0);
const str = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
const counts = (value: unknown): Counts => Object.fromEntries(Object.entries(obj(value)).map(([key, n]) => [key, num(n)]));
const shares = (value: unknown): Share[] => arr(value).map((row) => ({ label: str(obj(row).label), n: num(obj(row).n) }));
const moduleCounts = (value: unknown) => Object.fromEntries(MODULES.map((key) => [key, num(obj(value)[key])])) as Record<ModuleKey, number>;

/** `admin_analytics` javobini turga keltiradi (yo'q maydon — 0 yoki bo'sh). */
export function parseAnalytics(data: unknown): Analytics {
  const v = obj(data);
  const period = obj(v.period);
  const k = obj(v.kpis);
  const tasks = obj(v.tasks);
  const dist = obj(v.distribution);
  const pf = obj(v.portfolio);
  const options = obj(v.options);
  const modules = obj(v.modules);
  const bucket = str(period.bucket);
  const activeAccounts = num(k.active_accounts);
  const activeInPeriod = num(k.active_in_period);
  return {
    generatedAt: str(v.generated_at),
    timezone: str(v.timezone) || "Asia/Tashkent",
    period: { from: str(period.from), to: str(period.to), requestedTo: str(period.requested_to), bucket: ((BUCKETS as readonly string[]).includes(bucket) ? bucket : "day") as Bucket },
    excludedTestAccounts: num(obj(v.excluded).test_accounts),
    kpis: {
      total: num(k.total),
      byStatus: counts(k.by_status),
      newToday: num(k.new_today),
      new7d: num(k.new_7d),
      new30d: num(k.new_30d),
      newInPeriod: num(k.new_in_period),
      activeInPeriod,
      activeAccounts,
      // Faol holatdagi hisoblardan davrda hech narsa qilmaganlar (manfiy bo'lmaydi: faollar orasida holati boshqa bo'lganlar bo'lishi mumkin).
      inactiveInPeriod: Math.max(0, activeAccounts - activeInPeriod),
    },
    series: arr(v.series).map((row) => {
      const point = obj(row);
      const t = obj(point.tasks);
      return {
        start: str(point.start),
        end: str(point.end),
        new: num(point.new),
        total: num(point.total),
        active: num(point.active),
        modules: moduleCounts(point.modules),
        tasks: { exercises: num(t.exercises), tests: num(t.tests), assignments: num(t.assignments) },
      };
    }),
    modules: Object.fromEntries(MODULES.map((key) => [key, { events: num(obj(modules[key]).events), students: num(obj(modules[key]).students) }])) as Analytics["modules"],
    tasks: { exercises: num(tasks.exercises), exercisesCorrect: num(tasks.exercises_correct), tests: num(tasks.tests), assignments: num(tasks.assignments), lectures: num(tasks.lectures) },
    distribution: {
      faculty: shares(dist.faculty),
      specialization: shares(dist.specialization),
      course: shares(dist.course),
      studyForm: shares(dist.study_form),
      institution: arr(dist.institution).map((row) => ({ id: str(obj(row).id), name: obj(row).name, n: num(obj(row).n) })),
      unspecified: num(dist.unspecified),
    },
    portfolio: {
      projects: counts(pf.projects),
      projectsNew: num(pf.projects_new),
      portfolioItems: counts(pf.portfolio_items),
      portfolioNew: num(pf.portfolio_new),
      competitionEntries: num(pf.competition_entries),
    },
    options: {
      institutions: arr(options.institutions).map((row) => ({ id: str(obj(row).id), name: obj(row).name })),
      faculties: arr(options.faculties).map(str).filter(Boolean),
      specializations: arr(options.specializations).map(str).filter(Boolean),
      groups: arr(options.groups).map(str).filter(Boolean),
      studyForms: arr(options.study_forms).map(str).filter(Boolean),
    },
  };
}

/** Ko'pi bilan N ta qator: eng katta N−1 guruh va qolgani «boshqalar» ga yig'iladi (grafik o'qiladigan bo'lsin; jadvalda hammasi). */
export function topShares(items: Share[], limit: number, otherLabel: string): Share[] {
  if (items.length <= limit) return items;
  const head = items.slice(0, limit - 1);
  const rest = items.slice(limit - 1).reduce((sum, item) => sum + item.n, 0);
  return [...head, { label: otherLabel, n: rest }];
}

export type Cell = string | number;
export interface Sheet {
  name: string;
  rows: Cell[][];
}

/** CSV katagi: formula sifatida o'qilmasin (=, +, -, @ bilan boshlansa — apostrof), qo'shtirnoq ichida. */
export function csvCell(value: Cell): string {
  let text = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Bir nechta jadvalni bitta CSV ga (bo'limlar orasida bo'sh qator va sarlavha). Excel uchun UTF-8 BOM bilan. */
export function toCsv(sheets: Sheet[]): string {
  const lines: string[] = [];
  sheets.forEach((sheet, index) => {
    if (index > 0) lines.push("");
    lines.push(csvCell(sheet.name));
    for (const row of sheet.rows) lines.push(row.map(csvCell).join(","));
  });
  return `﻿${lines.join("\r\n")}\r\n`;
}
