/**
 * L-2 — Loyihalar moduli: brauzer va server uchun umumiy turlar, ro'yxatlar va chegaralar. Qiymatlar bazadagi qoidalar
 * bilan bir xil (supabase/migrations/20261205130000_project_learning.sql); baza yakuniy tekshiruvchi.
 */
export const KINDS = [
  "methodical_guide",
  "e_module",
  "lesson_scenario",
  "interactive_material",
  "teaching_resource",
  "research_project",
  "competition_work",
] as const;
export type ProjectKind = (typeof KINDS)[number];

export const PROJECT_STATUSES = ["draft", "submitted", "changes_requested", "approved", "rejected"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const DECISIONS = ["approved", "changes_requested", "rejected"] as const;
export type Decision = (typeof DECISIONS)[number];

export const ORDER_STATUSES = ["pending", "paid", "failed", "cancelled", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ADMIN_SORTS = ["queue", "recent", "updated", "title"] as const;
export type AdminSort = (typeof ADMIN_SORTS)[number];

/** Tarix hodisalari (`pj_events.event`), tarjimasi `Projects.history.events.*`. Noma'lumi — `other`. */
export const HISTORY_EVENTS = [
  "created", "updated", "deleted", "file_added", "file_removed", "member_invited", "member_joined", "member_declined",
  "member_left", "member_removed", "contribution_updated", "consent_given", "submitted", "withdrawn", "decision_approved",
  "decision_changes_requested", "decision_rejected", "listed", "unlisted", "evaluated", "competition_entered", "competition_withdrawn",
] as const;

export const LIMITS = {
  title: { min: 3, max: 200 },
  summary: 1000,
  body: 20000,
  changeNote: 1000,
  decisionNote: 2000,
  contribution: 500,
  fileName: 200,
  query: 100,
} as const;

/** Ruxsat etilgan fayl turlari: kengaytma ↔ MIME (bazadagi `pj_mime_for_ext` va bucket ro'yxati bilan bir xil). */
export const FILE_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  png: "image/png",
  jpg: "image/jpeg",
} as const;
export type FileExtension = keyof typeof FILE_TYPES;

/** Brauzerdagi fayl tanlash oynasi uchun (`accept`). */
export const ACCEPT = ".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg";

export function extensionForMime(mime: string): FileExtension | null {
  const entry = (Object.entries(FILE_TYPES) as [FileExtension, string][]).find(([, value]) => value === mime);
  return entry ? entry[0] : null;
}

/** Fayl nomi bo'yicha MIME (brauzer bermasa yoki noto'g'ri bersa). `.jpeg` → `jpg`. */
export function mimeForFileName(name: string): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "jpeg") return FILE_TYPES.jpg;
  return ext in FILE_TYPES ? FILE_TYPES[ext as FileExtension] : null;
}

/** Fayl nomi: yo'l belgilari va boshqaruv belgilarisiz, 1–200 belgi (bazada ham tekshiriladi). */
export function cleanFileName(raw: string): string | null {
  const name = raw.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").replaceAll("/", "_").replaceAll("\\", "_").trim();
  if (name.length < 1) return null;
  return name.length > LIMITS.fileName ? name.slice(name.length - LIMITS.fileName) : name;
}

/** `[id]` sahifalarini yig'ishda tayyorlash uchun namunaviy parametr (mavjud yozuv emas). */
export const PLACEHOLDER_ID = "00000000-0000-0000-0000-000000000000";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

export const isKind = (value: unknown): value is ProjectKind => typeof value === "string" && (KINDS as readonly string[]).includes(value);
export const isStatus = (value: unknown): value is ProjectStatus => typeof value === "string" && (PROJECT_STATUSES as readonly string[]).includes(value);

/** Buyurtma takrorlanishidan himoya kaliti (bazadagi format bilan bir xil). */
export const isIdempotencyKey = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(value);

/** Interfeys xato kodlari (matnni interfeys tarjima qiladi). */
export type ProjectsError =
  | "notFound"
  | "invalidState"
  | "stale"
  | "invalid"
  | "own"
  | "failed"
  | "signedOut"
  | "rateLimited"
  | "payment"
  | "provider"
  | "owned"
  | "free"
  | "summary"
  | "files"
  | "consent"
  | "quota"
  | "uploads"
  | "duplicate"
  | "member"
  | "members"
  | "username"
  | "owner"
  | "note"
  | "decided"
  | "status"
  | "unpublished";

/** Bazadagi xato (kod va hint) → interfeys kodi. Sabab foydalanuvchiga chiqmaydi. */
export function mapDatabaseError(code: string | undefined, hint?: string | null): ProjectsError {
  if (code === "PL001" || code === "42501") return "notFound";
  if (code === "PL003") return "own";
  if (code === "PL002") {
    switch (hint) {
      case "revision":
        return "stale";
      case "payment":
      case "provider":
      case "owned":
      case "free":
      case "summary":
      case "files":
      case "consent":
      case "quota":
      case "uploads":
      case "duplicate":
      case "member":
      case "members":
      case "owner":
      case "decided":
      case "status":
      case "unpublished":
        return hint;
      default:
        return "invalidState";
    }
  }
  if (code === "22023") {
    if (hint === "username" || hint === "note") return hint;
    return "invalid";
  }
  if (code === "23514") return "invalid";
  return "failed";
}

/** So'm: 10 000 ko'rinishida (narx butun son). */
export function formatUzs(amount: number, locale: string): string {
  return new Intl.NumberFormat(locale === "uz-Cyrl" ? "uz-Cyrl-UZ" : locale, { maximumFractionDigits: 0 }).format(amount);
}

export function formatBytes(bytes: number, locale: string): string {
  const units = ["B", "KB", "MB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(locale === "uz-Cyrl" ? "uz-Cyrl-UZ" : locale, { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value)} ${units[unit]}`;
}
