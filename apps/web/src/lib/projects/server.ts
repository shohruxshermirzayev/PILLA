import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  type CompetitionStatus,
  type EvaluationOutcome,
  isCompetitionStatus,
  isKind,
  isStatus,
  type OrderStatus,
  ORDER_STATUSES,
  type ProjectKind,
  type ProjectStatus,
} from "./shared";

export { mapDatabaseError, type ProjectsError } from "./shared";

/**
 * L-2 — Loyihalar moduli, server qatlami: kirish tekshiruvi va o'qish. Ruxsat bazada (RLS va SECURITY DEFINER
 * funksiyalar); bu yerdagi tekshiruv foydalanuvchini to'g'ri sahifaga olib boradi va bo'limlarni ko'rsatadi.
 */
export interface ProjectsAccess {
  locale: Locale;
  session: SupabaseClient;
  userId: string;
  /** Loyiha yarata oladi: Student, Expert yoki Admin. */
  canAuthor: boolean;
  /** Moderatsiya (Admin, `projects.moderate`). */
  canModerate: boolean;
  /** To'lov hisobotlari (Admin, `payments.read`). */
  canSeePayments: boolean;
  /** Expert roli: biriktirilgan talabalarning topshirilgan loyihalarini ko'rib chiqadi va baholaydi (D-64). */
  isExpert: boolean;
}

export type ProjectsGuard = ProjectsAccess | { unavailable: true; locale: Locale };

export async function requireProjectsUser(requested: string, need: "member" | "author" | "moderator" = "member"): Promise<ProjectsGuard> {
  await connection();
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  let session: SupabaseClient;
  try {
    session = await getSupabaseServerClient();
  } catch (error) {
    if (error instanceof EnvironmentError) return { unavailable: true, locale };
    throw error;
  }
  const { data, error } = await session.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    if (error?.name === "AuthRetryableFetchError") return { unavailable: true, locale };
    redirect(getPathname({ href: "/login", locale }));
  }
  const { data: profile, error: profileError } = await session.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (profileError) return { unavailable: true, locale };
  if (profile?.status !== "active") redirect(getPathname({ href: "/app", locale }));

  const roles = await session.from("user_roles").select("role_code").eq("user_id", userId).is("revoked_at", null).is("scope_type", null);
  if (roles.error) return { unavailable: true, locale };
  const codes = (roles.data ?? []).map((row) => String(row.role_code));
  // TOTP yoqilgan, lekin seans kod bilan tasdiqlanmagan — hisob sahifasiga (D-67).
  const mfa = await loadMfaState(session, codes, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
  if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));

  const canAuthor = codes.some((code) => code === "student" || code === "expert" || code === "admin");
  const canModerate = codes.includes("admin");
  const access: ProjectsAccess = { locale, session, userId: String(userId), canAuthor, canModerate, canSeePayments: canModerate, isExpert: codes.includes("expert") };
  if (need === "author" && !canAuthor) notFound();
  if (need === "moderator" && !canModerate) notFound();
  return access;
}

export type Loaded<T> = { ok: true; value: T } | { ok: false };

function failed(scope: string, error: { code?: string | null } | null): { ok: false } {
  console.error(`[pilla-web] projects.load.${scope} code=${error?.code ? String(error.code).slice(0, 40) : "empty"}`);
  return { ok: false };
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const num = (value: unknown) => (typeof value === "number" ? value : Number(value ?? 0));
const kindOf = (value: unknown): ProjectKind => (isKind(value) ? value : "teaching_resource");
const statusOf = (value: unknown): ProjectStatus => (isStatus(value) ? value : "draft");

export interface Project {
  id: string;
  ownerId: string;
  kind: ProjectKind;
  title: string;
  summary: string;
  body: string;
  allowDownload: boolean;
  status: ProjectStatus;
  revision: number;
  publishedVersion: number | null;
  listed: boolean;
  firstSubmittedAt: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const PROJECT_COLUMNS =
  "id, owner_id, kind, title, summary, body, allow_download, status, revision, published_version, listed, first_submitted_at, submitted_at, published_at, created_at, updated_at";

function toProject(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    kind: kindOf(row.kind),
    title: String(row.title ?? ""),
    summary: String(row.summary ?? ""),
    body: String(row.body ?? ""),
    allowDownload: row.allow_download === true,
    status: statusOf(row.status),
    revision: num(row.revision),
    publishedVersion: row.published_version === null || row.published_version === undefined ? null : num(row.published_version),
    listed: row.listed === true,
    firstSubmittedAt: str(row.first_submitted_at),
    submittedAt: str(row.submitted_at),
    publishedAt: str(row.published_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export interface MyProjects {
  projects: Project[];
  /** Menga yuborilgan hammualliflik takliflari. */
  invitations: Project[];
}

/** Foydalanuvchining o'z loyihalari (egasi yoki faol hammuallif) va takliflar. Admin uchun ham faqat o'ziniki. */
export async function loadMyProjects(session: SupabaseClient, userId: string): Promise<Loaded<MyProjects>> {
  const memberships = await session.from("pj_members").select("project_id, status").eq("user_id", userId).in("status", ["active", "invited"]).limit(500);
  if (memberships.error) return failed("memberships", memberships.error);
  const rows = (memberships.data ?? []) as { project_id: string; status: string }[];
  if (rows.length === 0) return { ok: true, value: { projects: [], invitations: [] } };
  const { data, error } = await session
    .from("pj_projects")
    .select(PROJECT_COLUMNS)
    .in("id", rows.map((row) => row.project_id))
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) return failed("myProjects", error);
  const invited = new Set(rows.filter((row) => row.status === "invited").map((row) => row.project_id));
  const projects = ((data ?? []) as Record<string, unknown>[]).map(toProject);
  return { ok: true, value: { projects: projects.filter((p) => !invited.has(p.id)), invitations: projects.filter((p) => invited.has(p.id)) } };
}

export interface Person {
  userId: string;
  name: string;
  role: "owner" | "coauthor";
  status: "invited" | "active" | "declined" | "left" | "removed";
  contribution: string;
  consented: boolean;
}

export interface ProjectFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: string;
}

export interface ProjectVersion {
  id: string;
  versionNo: number;
  title: string;
  kind: ProjectKind;
  summary: string;
  body: string;
  allowDownload: boolean;
  changeNote: string;
  submittedAt: string;
  decision: "pending" | "approved" | "changes_requested" | "rejected" | "withdrawn";
  decidedAt: string | null;
  decisionNote: string | null;
  files: ProjectFile[];
  authors: { name: string; role: string; contribution: string }[];
}

export interface HistoryEntry {
  id: string;
  event: string;
  details: Record<string, unknown>;
  createdAt: string;
  actorKind: "author" | "staff" | "system";
  actorName: string | null;
}

export interface ProjectSettings {
  uploadsEnabled: boolean;
  maxFileBytes: number;
  maxFiles: number;
  termsVersion: string;
  priceUzs: number;
  testMode: boolean;
}

export interface ProjectWorkspace {
  project: Project;
  people: Person[];
  files: ProjectFile[];
  versions: ProjectVersion[];
  history: HistoryEntry[];
  settings: ProjectSettings;
}

const toFile = (row: Record<string, unknown>): ProjectFile => ({
  id: String(row.id),
  name: String(row.file_name ?? ""),
  mime: String(row.mime_type ?? ""),
  size: num(row.size_bytes),
  createdAt: String(row.created_at ?? ""),
});

export async function loadSettings(session: SupabaseClient): Promise<Loaded<ProjectSettings>> {
  const { data, error } = await session.rpc("pj_settings");
  if (error) return failed("settings", error);
  const row = ((Array.isArray(data) ? data[0] : data) ?? {}) as Record<string, unknown>;
  return {
    ok: true,
    value: {
      uploadsEnabled: row.uploads_enabled !== false,
      maxFileBytes: num(row.max_file_bytes) || 20971520,
      maxFiles: num(row.max_files_per_project) || 20,
      termsVersion: String(row.terms_version ?? ""),
      priceUzs: num(row.download_price_uzs) || 10000,
      testMode: row.payments_test_mode === true,
    },
  };
}

/** Loyiha ish maydoni: ishchi nusxa, mualliflar, fayllar, versiyalar (qaror va izoh bilan), tarix. RLS: ko'ra oladiganlar. */
export async function loadWorkspace(session: SupabaseClient, id: string): Promise<Loaded<ProjectWorkspace | null>> {
  const project = await session.from("pj_projects").select(PROJECT_COLUMNS).eq("id", id).is("deleted_at", null).maybeSingle();
  if (project.error) return failed("project", project.error);
  if (!project.data) return { ok: true, value: null };
  const [people, files, versions, history, settings] = await Promise.all([
    session.rpc("pj_people", { p_project: id }),
    session.from("pj_files").select("id, file_name, mime_type, size_bytes, created_at").eq("project_id", id).is("removed_at", null).order("created_at"),
    session
      .from("pj_versions")
      .select("id, version_no, kind, title, summary, body, allow_download, change_note, submitted_at, decision, decided_at, decision_note, pj_version_files(pj_files(id, file_name, mime_type, size_bytes, created_at)), pj_version_authors(user_id, role, contribution)")
      .eq("project_id", id)
      .order("version_no", { ascending: false })
      .limit(100),
    session.rpc("pj_history", { p_project: id }),
    loadSettings(session),
  ]);
  if (people.error) return failed("people", people.error);
  if (files.error) return failed("files", files.error);
  if (versions.error) return failed("versions", versions.error);
  if (history.error) return failed("history", history.error);
  if (!settings.ok) return settings;
  const personRows = (people.data ?? []) as Record<string, unknown>[];
  const names = new Map(personRows.map((row) => [String(row.user_id), `${String(row.first_name ?? "")} ${String(row.last_name ?? "")}`.trim()]));
  return {
    ok: true,
    value: {
      project: toProject(project.data as Record<string, unknown>),
      people: personRows.map((row) => ({
        userId: String(row.user_id),
        name: names.get(String(row.user_id)) ?? "",
        role: row.role === "owner" ? "owner" : "coauthor",
        status: (["invited", "active", "declined", "left", "removed"].includes(String(row.status)) ? row.status : "active") as Person["status"],
        contribution: String(row.contribution ?? ""),
        consented: row.consented === true,
      })),
      files: ((files.data ?? []) as Record<string, unknown>[]).map(toFile),
      versions: ((versions.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        versionNo: num(row.version_no),
        title: String(row.title ?? ""),
        kind: kindOf(row.kind),
        summary: String(row.summary ?? ""),
        body: String(row.body ?? ""),
        allowDownload: row.allow_download === true,
        changeNote: String(row.change_note ?? ""),
        submittedAt: String(row.submitted_at),
        decision: (["pending", "approved", "changes_requested", "rejected", "withdrawn"].includes(String(row.decision)) ? row.decision : "pending") as ProjectVersion["decision"],
        decidedAt: str(row.decided_at),
        decisionNote: str(row.decision_note),
        files: ((row.pj_version_files ?? []) as { pj_files: Record<string, unknown> | null }[])
          .map((link) => link.pj_files)
          .filter((file): file is Record<string, unknown> => Boolean(file))
          .map(toFile)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        authors: ((row.pj_version_authors ?? []) as Record<string, unknown>[])
          .map((author) => ({ name: names.get(String(author.user_id)) ?? "", role: String(author.role ?? ""), contribution: String(author.contribution ?? "") }))
          .sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : a.name.localeCompare(b.name))),
      })),
      history: ((history.data ?? []) as Record<string, unknown>[]).map((row) => ({
        id: String(row.id),
        event: String(row.event ?? ""),
        details: (row.details ?? {}) as Record<string, unknown>,
        createdAt: String(row.created_at),
        actorKind: row.actor_kind === "author" ? "author" : row.actor_kind === "staff" ? "staff" : "system",
        actorName: str(row.actor_name),
      })),
      settings: settings.value,
    },
  };
}

export interface CatalogItem {
  id: string;
  kind: ProjectKind;
  title: string;
  summary: string;
  versionNo: number;
  publishedAt: string | null;
  authors: string;
  fileCount: number;
  allowDownload: boolean;
}

export async function loadCatalog(session: SupabaseClient, query: string | null, kind: ProjectKind | null): Promise<Loaded<CatalogItem[]>> {
  const { data, error } = await session.rpc("pj_catalog", { p_query: query, p_kind: kind });
  if (error) return failed("catalog", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      kind: kindOf(row.kind),
      title: String(row.title ?? ""),
      summary: String(row.summary ?? ""),
      versionNo: num(row.version_no),
      publishedAt: str(row.published_at),
      authors: String(row.authors ?? ""),
      fileCount: num(row.file_count),
      allowDownload: row.allow_download === true,
    })),
  };
}

export type DownloadAccess = "author" | "moderator" | "reviewer" | "purchased" | "payment" | "none";

export interface CatalogProject {
  id: string;
  kind: ProjectKind;
  title: string;
  summary: string;
  body: string;
  versionNo: number;
  publishedAt: string | null;
  listed: boolean;
  allowDownload: boolean;
  priceUzs: number;
  access: DownloadAccess;
  pendingOrder: string | null;
  authors: { name: string; role: string; contribution: string }[];
  files: { id: string; name: string; mime: string; size: number }[];
  awards: { competition: string; place: number | null; award: string | null }[];
}

export async function loadCatalogProject(session: SupabaseClient, id: string): Promise<Loaded<CatalogProject | null>> {
  const { data, error } = await session.rpc("pj_catalog_project", { p_id: id });
  if (error) return failed("catalogProject", error);
  if (!data) return { ok: true, value: null };
  const row = data as Record<string, unknown>;
  const access = String(row.access ?? "none");
  return {
    ok: true,
    value: {
      id: String(row.id),
      kind: kindOf(row.kind),
      title: String(row.title ?? ""),
      summary: String(row.summary ?? ""),
      body: String(row.body ?? ""),
      versionNo: num(row.version_no),
      publishedAt: str(row.published_at),
      listed: row.listed === true,
      allowDownload: row.allow_download === true,
      priceUzs: num(row.price_uzs) || 10000,
      access: (["author", "moderator", "reviewer", "purchased", "payment", "none"].includes(access) ? access : "none") as DownloadAccess,
      pendingOrder: str(row.pending_order),
      authors: ((row.authors ?? []) as Record<string, unknown>[]).map((a) => ({ name: String(a.name ?? ""), role: String(a.role ?? ""), contribution: String(a.contribution ?? "") })),
      files: ((row.files ?? []) as Record<string, unknown>[]).map((f) => ({ id: String(f.id), name: String(f.name ?? ""), mime: String(f.mime ?? ""), size: num(f.size) })),
      awards: ((row.awards ?? []) as Record<string, unknown>[]).map((a) => ({
        competition: String(a.competition ?? ""),
        place: a.place === null || a.place === undefined ? null : num(a.place),
        award: str(a.award),
      })),
    },
  };
}

export interface AdminQueueItem {
  id: string;
  kind: ProjectKind;
  title: string;
  status: ProjectStatus;
  ownerName: string;
  authors: number;
  versions: number;
  pendingVersion: string | null;
  pendingVersionNo: number | null;
  publishedVersion: number | null;
  listed: boolean;
  submittedAt: string | null;
  updatedAt: string;
  downloads: number;
}

export async function loadAdminQueue(
  session: SupabaseClient,
  filters: { query: string | null; status: ProjectStatus | null; sort: string },
): Promise<Loaded<AdminQueueItem[]>> {
  const { data, error } = await session.rpc("pj_admin_projects", { p_query: filters.query, p_status: filters.status, p_sort: filters.sort });
  if (error) return failed("adminQueue", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      kind: kindOf(row.kind),
      title: String(row.title ?? ""),
      status: statusOf(row.status),
      ownerName: String(row.owner_name ?? ""),
      authors: num(row.authors),
      versions: num(row.versions),
      pendingVersion: str(row.pending_version),
      pendingVersionNo: row.pending_version_no === null || row.pending_version_no === undefined ? null : num(row.pending_version_no),
      publishedVersion: row.published_version === null || row.published_version === undefined ? null : num(row.published_version),
      listed: row.listed === true,
      submittedAt: str(row.submitted_at),
      updatedAt: String(row.updated_at),
      downloads: num(row.downloads),
    })),
  };
}

export type JsonObject = Record<string, unknown>;

export async function loadAdminOverview(session: SupabaseClient): Promise<Loaded<JsonObject | null>> {
  const { data, error } = await session.rpc("pj_admin_overview");
  if (error) return failed("adminOverview", error);
  return { ok: true, value: (data ?? null) as JsonObject | null };
}

export async function loadPaymentOverview(session: SupabaseClient): Promise<Loaded<JsonObject | null>> {
  const { data, error } = await session.rpc("pj_payment_overview");
  if (error) return failed("paymentOverview", error);
  return { ok: true, value: (data ?? null) as JsonObject | null };
}

export interface OrderRow {
  id: string;
  projectId: string;
  projectTitle: string;
  amountUzs: number;
  provider: string;
  isTest: boolean;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  entitled: boolean;
  userName?: string;
}

const orderStatus = (value: unknown): OrderStatus => ((ORDER_STATUSES as readonly string[]).includes(String(value)) ? (value as OrderStatus) : "pending");

export async function loadMyOrders(session: SupabaseClient): Promise<Loaded<OrderRow[]>> {
  const { data, error } = await session.rpc("pj_my_orders");
  if (error) return failed("myOrders", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      projectId: String(row.project_id),
      projectTitle: String(row.project_title ?? ""),
      amountUzs: num(row.amount_uzs),
      provider: String(row.provider ?? ""),
      isTest: row.is_test === true,
      status: orderStatus(row.status),
      createdAt: String(row.created_at),
      paidAt: str(row.paid_at),
      entitled: row.entitled === true,
    })),
  };
}

export async function loadPaymentOrders(session: SupabaseClient): Promise<Loaded<OrderRow[]>> {
  const { data, error } = await session.rpc("pj_payment_orders", { p_status: null, p_test: null });
  if (error) return failed("paymentOrders", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      projectId: String(row.project_id),
      projectTitle: String(row.project_title ?? ""),
      amountUzs: num(row.amount_uzs),
      provider: String(row.provider ?? ""),
      isTest: row.is_test === true,
      status: orderStatus(row.status),
      createdAt: String(row.created_at),
      paidAt: str(row.paid_at),
      entitled: false,
      userName: String(row.user_name ?? ""),
    })),
  };
}

export interface OrderDetail {
  id: string;
  projectId: string;
  amountUzs: number;
  provider: string;
  isTest: boolean;
  status: OrderStatus;
}

/** Foydalanuvchining o'z buyurtmasi (RLS: o'ziniki yoki to'lov hisobotini ko'radigan Admin). */
export async function loadOrder(session: SupabaseClient, id: string, userId: string): Promise<Loaded<OrderDetail | null>> {
  const { data, error } = await session.from("pj_orders").select("id, project_id, amount_uzs, provider, is_test, status").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) return failed("order", error);
  if (!data) return { ok: true, value: null };
  const row = data as Record<string, unknown>;
  return {
    ok: true,
    value: { id: String(row.id), projectId: String(row.project_id), amountUzs: num(row.amount_uzs), provider: String(row.provider), isTest: row.is_test === true, status: orderStatus(row.status) },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Ko'rib chiqish (Expert), baholash va himoya
// ---------------------------------------------------------------------------------------------------------------

/**
 * Expert uchun: unga biriktirilgan talabalarning topshirilgan loyihalari (RLS — `pj_is_reviewer`), o'zi muallif
 * bo'lganlari chiqarib tashlanadi. Admin uchun ishlatilmaydi (Admin moderatsiya navbatidan foydalanadi).
 */
export async function loadReviewProjects(session: SupabaseClient, userId: string): Promise<Loaded<Project[]>> {
  const memberships = await session.from("pj_members").select("project_id").eq("user_id", userId).limit(500);
  if (memberships.error) return failed("reviewMemberships", memberships.error);
  const mine = new Set(((memberships.data ?? []) as { project_id: string }[]).map((row) => row.project_id));
  const { data, error } = await session
    .from("pj_projects")
    .select(PROJECT_COLUMNS)
    .not("first_submitted_at", "is", null)
    .is("deleted_at", null)
    .order("submitted_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (error) return failed("reviewProjects", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toProject).filter((project) => !mine.has(project.id)) };
}

export interface Evaluation {
  id: string;
  versionId: string;
  reviewerId: string;
  outcome: EvaluationOutcome;
  comment: string;
  defendedOn: string | null;
  createdAt: string;
}

/** Baholash va himoya xulosalari (Expert yoki Admin). RLS: loyihani ko'ra oladiganlar (mualliflar ham). */
export async function loadEvaluations(session: SupabaseClient, projectId: string): Promise<Loaded<Evaluation[]>> {
  const { data, error } = await session
    .from("pj_evaluations")
    .select("id, version_id, reviewer_id, outcome, comment, defended_on, created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return failed("evaluations", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      id: String(row.id),
      versionId: String(row.version_id),
      reviewerId: String(row.reviewer_id),
      outcome: row.outcome === "revise" ? "revise" : "passed",
      comment: String(row.comment ?? ""),
      defendedOn: str(row.defended_on),
      createdAt: String(row.created_at),
    })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Tanlovlar
// ---------------------------------------------------------------------------------------------------------------

export interface Competition {
  id: string;
  title: string;
  description: string;
  /** Qatnashishi mumkin bo'lgan loyiha turlari; bo'sh — hammasi. */
  kinds: ProjectKind[];
  startsOn: string | null;
  endsOn: string | null;
  status: CompetitionStatus;
  revision: number;
  createdAt: string;
  finishedAt: string | null;
}

const COMPETITION_COLUMNS = "id, title, description, kinds, starts_on, ends_on, status, revision, created_at, finished_at";

function toCompetition(row: Record<string, unknown>): Competition {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    kinds: (Array.isArray(row.kinds) ? row.kinds : []).filter(isKind),
    startsOn: str(row.starts_on),
    endsOn: str(row.ends_on),
    status: isCompetitionStatus(row.status) ? row.status : "draft",
    revision: num(row.revision),
    createdAt: String(row.created_at),
    finishedAt: str(row.finished_at),
  };
}

/** Tanlovlar: faol foydalanuvchiga — e'lon qilinganlari (qoralamasiz), Admin'ga — hammasi (RLS). */
export async function loadCompetitions(session: SupabaseClient): Promise<Loaded<Competition[]>> {
  const { data, error } = await session.from("pj_competitions").select(COMPETITION_COLUMNS).order("created_at", { ascending: false }).limit(200);
  if (error) return failed("competitions", error);
  return { ok: true, value: ((data ?? []) as Record<string, unknown>[]).map(toCompetition) };
}

export async function loadCompetition(session: SupabaseClient, id: string): Promise<Loaded<Competition | null>> {
  const { data, error } = await session.from("pj_competitions").select(COMPETITION_COLUMNS).eq("id", id).maybeSingle();
  if (error) return failed("competition", error);
  return { ok: true, value: data ? toCompetition(data as Record<string, unknown>) : null };
}

export interface CompetitionEntry {
  entryId: string;
  projectId: string;
  title: string;
  kind: ProjectKind;
  authors: string;
  versionNo: number;
  enteredAt: string;
  /** O'rin va mukofot: natija e'lon qilingach (Admin'ga doim). */
  place: number | null;
  award: string | null;
  /** So'rov egasi shu loyiha muallifi. */
  mine: boolean;
}

export async function loadCompetitionEntries(session: SupabaseClient, id: string): Promise<Loaded<CompetitionEntry[]>> {
  const { data, error } = await session.rpc("pj_competition_entries_list", { p_competition: id });
  if (error) return failed("competitionEntries", error);
  return {
    ok: true,
    value: ((data ?? []) as Record<string, unknown>[]).map((row) => ({
      entryId: String(row.entry_id),
      projectId: String(row.project_id),
      title: String(row.title ?? ""),
      kind: kindOf(row.kind),
      authors: String(row.authors ?? ""),
      versionNo: num(row.version_no),
      enteredAt: String(row.entered_at),
      place: row.place === null || row.place === undefined ? null : num(row.place),
      award: str(row.award),
      mine: row.mine === true,
    })),
  };
}

export interface EnterableProject {
  id: string;
  /** Nashr qilingan (katalogdagi) versiya nomi va turi — tanlovga shu versiya kiradi. */
  title: string;
  kind: ProjectKind;
}

/** Tanlovga qatnashtirish mumkin bo'lgan loyihalar: foydalanuvchi egasi, tasdiqlangan va katalogda. */
export async function loadEnterableProjects(session: SupabaseClient, userId: string): Promise<Loaded<EnterableProject[]>> {
  const projects = await session
    .from("pj_projects")
    .select("id, published_version")
    .eq("owner_id", userId)
    .eq("listed", true)
    .not("published_version", "is", null)
    .is("deleted_at", null)
    .limit(200);
  if (projects.error) return failed("enterable", projects.error);
  const rows = (projects.data ?? []) as { id: string; published_version: number }[];
  if (rows.length === 0) return { ok: true, value: [] };
  const versions = await session
    .from("pj_versions")
    .select("project_id, version_no, title, kind")
    .in("project_id", rows.map((row) => row.id));
  if (versions.error) return failed("enterableVersions", versions.error);
  const published = new Map(rows.map((row) => [row.id, num(row.published_version)]));
  return {
    ok: true,
    value: ((versions.data ?? []) as Record<string, unknown>[])
      .filter((row) => published.get(String(row.project_id)) === num(row.version_no))
      .map((row) => ({ id: String(row.project_id), title: String(row.title ?? ""), kind: kindOf(row.kind) }))
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}
