import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "next-intl";
import { localizedName } from "@/lib/institutions";
import { joinPersonName } from "@/lib/person-name";

/**
 * Admin konsoli: umumiy ko'rinish (dashboard), audit jurnali va muassasalar ma'lumotnomasi. O'qish Adminning o'z seansi
 * bilan: ruxsat bazada (`admin_overview` — users.read; `audit_logs_masked` — audit.read; muassasalar — RLS).
 */
type Loaded<T> = { ok: true; value: T } | { ok: false };
type Counts = Record<string, number>;

export interface Overview {
  generatedAt: string;
  users: { byStatus: Counts; byRole: Counts; testAccounts: number; new7d: number; active7d: number };
  institutions: { id: string; name: string; students: number }[];
  modules: {
    observation: { observations: Counts; submissions: number };
    integration: { lessons: Counts };
    linguistics: { students: number; attempts: number; correct: number; lecturesCompleted: number; tests: Counts };
    projects: { projects: Counts; orders: Counts; testOrders: number; competitionEntries: number };
    practice: { enrollments: Counts; submissions: Counts };
  };
  chat: { threads: Counts; messages7d: number };
  activity: { day: string; events: number; actors: number }[];
}

const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0) || 0);
const counts = (value: unknown): Counts => Object.fromEntries(Object.entries(obj(value)).map(([key, n]) => [key, num(n)]));

export const total = (value: Counts) => Object.values(value).reduce((sum, n) => sum + n, 0);

export async function loadOverview(session: SupabaseClient, locale: Locale): Promise<Loaded<Overview>> {
  const { data, error } = await session.rpc("admin_overview");
  if (error) {
    console.error(`[pilla-web] admin.overview: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  const v = obj(data);
  const users = obj(v.users);
  const modules = obj(v.modules);
  const m = (name: string) => obj(modules[name]);
  const chat = obj(v.chat);
  return {
    ok: true,
    value: {
      generatedAt: String(v.generated_at ?? ""),
      users: { byStatus: counts(users.by_status), byRole: counts(users.by_role), testAccounts: num(users.test_accounts), new7d: num(users.new_7d), active7d: num(users.active_7d) },
      institutions: (Array.isArray(v.institutions) ? v.institutions : []).map((row) => {
        const item = obj(row);
        return { id: String(item.id), name: localizedName(item.name, locale) ?? "", students: num(item.students) };
      }),
      modules: {
        observation: { observations: counts(m("observation").observations), submissions: num(m("observation").submissions) },
        integration: { lessons: counts(m("integration").lessons) },
        linguistics: {
          students: num(m("linguistics").students),
          attempts: num(m("linguistics").attempts),
          correct: num(m("linguistics").correct),
          lecturesCompleted: num(m("linguistics").lectures_completed),
          tests: counts(m("linguistics").tests),
        },
        projects: {
          projects: counts(m("projects").projects),
          orders: counts(m("projects").orders),
          testOrders: num(m("projects").test_orders),
          competitionEntries: num(m("projects").competition_entries),
        },
        practice: { enrollments: counts(m("practice").enrollments), submissions: counts(m("practice").submissions) },
      },
      chat: { threads: counts(chat.threads), messages7d: num(chat.messages_7d) },
      activity: (Array.isArray(v.activity_14d) ? v.activity_14d : []).map((row) => {
        const item = obj(row);
        return { day: String(item.day), events: num(item.events), actors: num(item.actors) };
      }),
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Audit jurnali (niqoblangan ko'rinish: metadata, IP va brauzer ma'lumoti chiqmaydi)
// ---------------------------------------------------------------------------------------------------------------

export const AUDIT_PAGE_SIZE = 50;

export interface AuditEntry {
  seq: number;
  action: string;
  entityType: string | null;
  entityId: string | null;
  createdAt: string;
  actorId: string | null;
  actorName: string | null;
}

/** Filtr: amal nomi boshlanishi (masalan, `chat.` yoki `registrations.`) — faqat harf, raqam, nuqta va pastki chiziq. */
export function parseActionFilter(value: unknown): string {
  return typeof value === "string" && /^[a-z0-9_.]{1,60}$/.test(value) ? value : "";
}

/** Sahifalash `seq` bo'yicha (kalit to'plami): katta jurnalda ham tez, OFFSET yo'q. */
export function parseBefore(value: unknown): number | null {
  return typeof value === "string" && /^\d{1,18}$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

export async function loadAuditPage(
  session: SupabaseClient,
  filters: { action: string; before: number | null },
  locale: Locale,
): Promise<Loaded<{ items: AuditEntry[]; next: number | null }>> {
  let query = session
    .from("audit_logs_masked")
    .select("seq, actor_id, action, entity_type, entity_id, created_at")
    .order("seq", { ascending: false })
    .limit(AUDIT_PAGE_SIZE + 1);
  if (filters.action) query = query.like("action", `${filters.action.replace(/_/g, "\\_")}%`);
  if (filters.before) query = query.lt("seq", filters.before);
  const { data, error } = await query;
  if (error) {
    console.error(`[pilla-web] admin.audit: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  const page = rows.slice(0, AUDIT_PAGE_SIZE);
  const actorIds = [...new Set(page.map((row) => row.actor_id).filter((id): id is string => typeof id === "string"))];
  const names = new Map<string, string>();
  if (actorIds.length > 0) {
    const profiles = await session.from("profiles").select("id, username, first_name, last_name").in("id", actorIds);
    if (profiles.error) return { ok: false };
    for (const row of profiles.data ?? []) {
      // Ism interfeys tilida, foydalanuvchi nomi (login) o'zgarmaydi.
      const full = joinPersonName([row.last_name, row.first_name], locale);
      names.set(String(row.id), full ? `${full} (${String(row.username)})` : String(row.username));
    }
  }
  return {
    ok: true,
    value: {
      items: page.map((row) => ({
        seq: num(row.seq),
        action: String(row.action),
        entityType: typeof row.entity_type === "string" ? row.entity_type : null,
        entityId: typeof row.entity_id === "string" ? row.entity_id : null,
        createdAt: String(row.created_at),
        actorId: typeof row.actor_id === "string" ? row.actor_id : null,
        actorName: typeof row.actor_id === "string" ? (names.get(row.actor_id) ?? null) : null,
      })),
      next: rows.length > AUDIT_PAGE_SIZE ? num(page.at(-1)?.seq) : null,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Muassasalar
// ---------------------------------------------------------------------------------------------------------------

export const INSTITUTION_LOCALES = ["uz", "uz-Cyrl", "ru", "en"] as const;

export interface InstitutionRow {
  id: string;
  label: string;
  name: Partial<Record<(typeof INSTITUTION_LOCALES)[number], string>>;
  archived: boolean;
}

export async function loadInstitutionsAdmin(session: SupabaseClient, locale: Locale): Promise<Loaded<InstitutionRow[]>> {
  const { data, error } = await session.from("institutions").select("id, name, status").order("created_at", { ascending: true }).limit(1000);
  if (error) {
    console.error(`[pilla-web] admin.institutions: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  return {
    ok: true,
    value: (data ?? [])
      .map((row) => {
        const name = obj(row.name);
        return {
          id: String(row.id),
          label: localizedName(row.name, locale) ?? "",
          name: Object.fromEntries(INSTITUTION_LOCALES.filter((key) => typeof name[key] === "string").map((key) => [key, String(name[key])])),
          archived: row.status !== "active",
        };
      })
      .sort((a, b) => Number(a.archived) - Number(b.archived) || a.label.localeCompare(b.label, locale)),
  };
}
