/**
 * Bildirishnomalar: mijoz va server uchun umumiy qiymatlar (bazadagi bilan bir xil —
 * supabase/migrations/20261207130000_notifications.sql). Bildirishnomalarni audit triggeri yozadi; ilova faqat o'qiydi
 * va o'qildi belgisini qo'yadi.
 */
export const NOTIFICATION_LIMITS = {
  pageSize: 30,
} as const;

/** Sarlavhadagi qo'ng'iroq belgisi shuncha vaqtda bir yangilanadi (faqat sahifa ko'rinib turganda). */
export const NOTIFICATIONS_POLL_MS = 60_000;
/** Sahifadan sahifaga o'tganda son shu muddat ichida qayta so'ralmaydi (tab ichidagi kesh). */
export const NOTIFICATIONS_CACHE_MS = 30_000;
/** Belgini darhol yangilash hodisasi (bildirishnomalar sahifasi o'qildi belgisidan keyin yuboradi). */
export const NOTIFICATIONS_REFRESH_EVENT = "pilla:notifications-refresh";
export const NOTIFICATIONS_CACHE_KEY = "pilla.notifications.unread";

/** Bazadagi xarita yozadigan turlar. Matn `Notifications.kinds.<kalit>` dan olinadi; noma'lum tur — umumiy matn. */
export const NOTIFICATION_KINDS = [
  "registration.approved",
  "observation.graded",
  "observation.returned",
  "integration.approved",
  "integration.returned",
  "projects.approved",
  "projects.changes_requested",
  "projects.rejected",
  "projects.evaluation_passed",
  "projects.evaluation_revise",
  "projects.invited",
  "practice.enrolled",
  "practice.accepted",
  "practice.returned",
  "practice.assessment_confirmed",
  "practice.assessment_returned",
  "experts.assigned",
  "linguistics.essay_accepted",
  "linguistics.essay_returned",
  "payments.receipt_submitted",
  "payments.receipt_approved",
  "payments.receipt_rejected",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
type Underscored<K extends string> = K extends `${infer A}.${infer B}` ? `${A}_${B}` : K;
export type NotificationMessageKey = Underscored<NotificationKind> | "other";

const isKind = (value: unknown): value is NotificationKind => typeof value === "string" && (NOTIFICATION_KINDS as readonly string[]).includes(value);

/** Tarjima kaliti (`Notifications.kinds` ichida): nuqta next-intl'da yo'l ajratuvchisi, shuning uchun `_` ga almashadi. */
export function notificationMessageKey(kind: unknown): NotificationMessageKey {
  return isKind(kind) ? (kind.replace(".", "_") as NotificationMessageKey) : "other";
}

/** Matndagi o'zgaruvchilar uchun ma'lumotnoma kalitlari (metadata qiymati ro'yxatda bo'lmasa — `other`). */
export const PRACTICE_ITEMS = ["entry", "lesson", "submission", "portfolio", "report"] as const;
export const EXPERT_MODULES = ["pedagogical_observation", "innovative_lessons", "linguistic_knowledge", "project_learning", "practice_portfolio"] as const;
export const RECEIPT_VERDICTS = ["ok", "suspicious", "unreadable", "unavailable"] as const;
/** Metadata matni (ism, loyiha nomi): faqat qisqa satr, aks holda bo'sh. */
const shortText = (value: unknown) => (typeof value === "string" && value.length <= 200 ? value : "");
const groupedAmount = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? String(value).replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "");
export function pickKey<T extends string>(allowed: readonly T[], value: unknown): T | "other" {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : "other";
}

/**
 * Ilova ichidagi nisbiy manzil (bazadagi cheklov bilan bir xil): `/` bilan boshlanadi, `//` yo'q, faqat xavfsiz belgilar.
 * Boshqa saytga yo'naltirish (`//evil`, `https://…`, `javascript:`) imkonsiz.
 */
export function isSafeNotificationLink(link: unknown): link is string {
  return typeof link === "string" && link.length <= 300 && /^\/[A-Za-z0-9/_?=&#.-]*$/.test(link) && !link.includes("//");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isNotificationId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Belgidagi son: 99 dan ko'pi «99+». */
export const badgeCount = (count: number) => (count > 99 ? "99+" : String(count));

/** Tarjimachi (`Notifications` nomlar maydoni): sahifa va bosh sahifa bir xil matnni ko'rsatadi. */
type NotificationTranslator = (key: string, values?: Record<string, string>) => string;

/** Bildirishnoma matni: tur → `kinds.<kalit>`, o'zgaruvchilar faqat ma'lumotnomadagi kalitlardan (`pickKey`). */
export function notificationText(t: NotificationTranslator, kind: string, metadata: Record<string, unknown>): string {
  const key = notificationMessageKey(kind);
  if (key === "practice_accepted" || key === "practice_returned") return t(`kinds.${key}`, { item: t(`items.${pickKey(PRACTICE_ITEMS, metadata.item)}`) });
  if (key === "experts_assigned") return t(`kinds.${key}`, { module: t(`modules.${pickKey(EXPERT_MODULES, metadata.module)}`) });
  // Karta to'lovi: Adminga — yangi chek (AI xulosasi faqat dastlabki); foydalanuvchiga — qaror.
  if (key === "payments_receipt_submitted") {
    return t(`kinds.${key}`, {
      user: shortText(metadata.user_name),
      project: shortText(metadata.project_title),
      amount: groupedAmount(metadata.amount_uzs),
      verdict: t(`verdicts.${pickKey(RECEIPT_VERDICTS, metadata.verdict)}`),
    });
  }
  if (key === "payments_receipt_approved" || key === "payments_receipt_rejected") return t(`kinds.${key}`, { project: shortText(metadata.project_title) });
  return t(`kinds.${key}`);
}
