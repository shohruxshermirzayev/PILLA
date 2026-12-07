import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireChatUser } from "@/lib/chat/server";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { isSafeNotificationLink, NOTIFICATION_LIMITS } from "./shared";
import { type LimitOutcome, takeLimit } from "@/lib/rate-limit/shared";

/**
 * Bildirishnomalar: foydalanuvchining o'z seansi bilan (baza funksiyalari faqat o'zinikini qaytaradi — RLS va
 * `auth.uid()`). Kirish talabi chat bilan bir xil: faol, MFA talabi bajarilgan har qanday foydalanuvchi.
 */
export const requireNotificationsUser = requireChatUser;

export interface NotificationItem {
  id: string;
  kind: string;
  /** Ilova ichidagi xavfsiz manzil yoki null (havola ko'rsatilmaydi). */
  link: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  read: boolean;
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

const MINUTE = 60_000;
/** Server xotirasidagi to'siq: sarlavha belgisi daqiqada bir so'raydi, sahifa amallari kamdan-kam. */
export const NOTIFICATIONS_RATE = {
  poll: { name: "nt-poll", limit: 60, windowMs: MINUTE },
  write: { name: "nt-write", limit: 60, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaNotificationsLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaNotificationsLimiter ??= new SlidingWindowLimiter());

export async function allowNotificationsRequest(rule: LimitRule, subject: string | null): Promise<LimitOutcome> {
  if (!subject) return { ok: true };
  const result = await takeLimit(rule, subject, limiter);
  if (!result.ok) console.error(`[pilla-web] notifications.rate_limited: ${rule.name}`);
  return result;
}

function toItem(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id),
    kind: String(row.kind),
    link: isSafeNotificationLink(row.link) ? row.link : null,
    metadata: row.metadata !== null && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {},
    createdAt: String(row.created_at),
    read: row.read_at !== null && row.read_at !== undefined,
  };
}

/** Bosh sahifa uchun eng yangi bir nechtasi. Xato bo'lsa null (bo'lim «ma'lumot olinmadi» deydi). */
export async function loadLatestNotifications(session: SupabaseClient, limit: number): Promise<NotificationItem[] | null> {
  const { data, error } = await session.rpc("notifications_list", { p_limit: limit, p_before: null });
  if (error) {
    console.error(`[pilla-web] notifications.latest: ${String(error.code).slice(0, 40)}`);
    return null;
  }
  return ((data ?? []) as Record<string, unknown>[]).map(toItem);
}

/** Bitta sahifa (eng yangisi birinchi) va keyingi sahifa bor-yo'qligi (`before` — oldingi sahifaning oxirgisi). */
export async function loadNotifications(session: SupabaseClient, before: string | null): Promise<Loaded<{ items: NotificationItem[]; more: boolean }>> {
  const { data, error } = await session.rpc("notifications_list", { p_limit: NOTIFICATION_LIMITS.pageSize + 1, p_before: before });
  if (error) {
    console.error(`[pilla-web] notifications.list: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return {
    ok: true,
    value: {
      more: rows.length > NOTIFICATION_LIMITS.pageSize,
      items: rows.slice(0, NOTIFICATION_LIMITS.pageSize).map(toItem),
    },
  };
}

export async function notificationsUnreadCount(session: SupabaseClient): Promise<number | null> {
  const { data, error } = await session.rpc("notifications_unread_count");
  if (error) return null;
  return typeof data === "number" ? data : null;
}
