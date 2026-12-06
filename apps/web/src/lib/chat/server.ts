import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hasLocale, type Locale } from "next-intl";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { loadMfaState, mfaSatisfied } from "@/lib/auth/mfa";
import { EnvironmentError } from "@/lib/env";
import { type LimitRule, SlidingWindowLimiter } from "@/lib/observation/rate-limit";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { CHAT_LIMITS, type ChatStatus } from "./shared";

/**
 * Ichki chat o'qish so'rovlari: foydalanuvchining o'z seansi bilan (RLS — egasi o'zinikini, Admin hammasini ko'radi).
 * Admin'ning ismi talabaga ko'rsatilmaydi («Admin jamoasi») — profillar RLS bo'yicha ham yopiq.
 */
export interface ThreadSummary {
  id: string;
  subject: string;
  status: ChatStatus;
  ownerId: string;
  ownerName: string;
  ownerUsername: string;
  lastMessageAt: string;
  lastPreview: string;
  lastFromMe: boolean;
  unread: number;
}

export interface ChatMessage {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  hidden: boolean;
  file: { id: string; name: string; mimeType: string; size: number } | null;
}

export interface ThreadDetail {
  id: string;
  subject: string;
  status: ChatStatus;
  ownerId: string;
  /** Familiya va ism (faqat ism qismlari; bo'sh bo'lsa — `ownerUsername` ko'rsatiladi). */
  ownerName: string;
  ownerUsername: string;
  createdAt: string;
  lastMessageAt: string;
  messages: ChatMessage[];
  /** Eng oxirgi xabarlar ko'rsatilgan, eskilari bor. */
  truncated: boolean;
  /** Qarshi tomon suhbatni shu vaqtgacha o'qigan (`ch_read_receipt`); null — hali o'qimagan yoki noma'lum. */
  readUpTo: string | null;
}

type Loaded<T> = { ok: true; value: T } | { ok: false };

export interface ChatAccess {
  locale: Locale;
  session: SupabaseClient;
  userId: string;
  /** Interfeys ko'rinishi uchun (ruxsatni baza beradi). */
  isAdmin: boolean;
}

/** Faol, MFA talabi bajarilgan har qanday foydalanuvchi (talaba, Expert, Admin). */
export async function requireChatUser(requested: string): Promise<ChatAccess | { unavailable: true; locale: Locale }> {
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
  const mfa = await loadMfaState(session, codes, typeof data?.claims?.aal === "string" ? data.claims.aal : null);
  if (!mfaSatisfied(mfa)) redirect(getPathname({ href: "/app", locale }));
  return { locale, session, userId: String(userId), isAdmin: codes.includes("admin") };
}

const MINUTE = 60_000;
/** Server xotirasidagi qo'shimcha to'siq (asosiy chegara bazada: daqiqasiga 20 xabar, soatiga 10 suhbat, 30 fayl). */
export const CHAT_RATE = {
  write: { name: "ch-write", limit: 40, windowMs: MINUTE },
  upload: { name: "ch-upload", limit: 30, windowMs: 10 * MINUTE },
  download: { name: "ch-download", limit: 120, windowMs: MINUTE },
  /** Holat so'rovlari (ochiq suhbat har 5 s da, belgi har daqiqada). */
  poll: { name: "ch-poll", limit: 60, windowMs: MINUTE },
} as const satisfies Record<string, LimitRule>;

const holder = globalThis as unknown as { __pillaChatLimiter?: SlidingWindowLimiter };
const limiter = (holder.__pillaChatLimiter ??= new SlidingWindowLimiter());

export function allowChatRequest(rule: LimitRule, subject: string | null): { ok: true } | { ok: false; retryAfterMs: number } {
  if (!subject) return { ok: true };
  const result = limiter.take(rule, subject);
  if (!result.ok) console.error(`[pilla-web] chat.rate_limited: ${rule.name}`);
  return result;
}

export async function loadThreads(
  session: SupabaseClient,
  userId: string,
  filters: { status: ChatStatus | null; page: number; query?: string | null },
): Promise<Loaded<{ items: ThreadSummary[]; total: number }>> {
  const { data, error } = await session.rpc("ch_threads_list", {
    p_status: filters.status,
    p_limit: CHAT_LIMITS.pageSize,
    p_offset: (filters.page - 1) * CHAT_LIMITS.pageSize,
    // Qidiruv (mavzu va xabar matni): 2 belgidan qisqa so'rovni baza e'tiborsiz qoldiradi.
    p_query: filters.query ? filters.query.slice(0, CHAT_LIMITS.searchMax) : null,
  });
  if (error) {
    console.error(`[pilla-web] chat.threads: ${String(error.code).slice(0, 40)}`);
    return { ok: false };
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return {
    ok: true,
    value: {
      total: rows.length > 0 ? Number(rows[0]!.total) : 0,
      items: rows.map((row) => ({
        id: String(row.id),
        subject: String(row.subject),
        status: row.status === "closed" ? "closed" : "open",
        ownerId: String(row.owner_id),
        ownerName: String(row.owner_name ?? ""),
        ownerUsername: String(row.owner_username ?? ""),
        lastMessageAt: String(row.last_message_at),
        lastPreview: String(row.last_preview ?? ""),
        lastFromMe: String(row.last_author_id) === userId,
        unread: Number(row.unread ?? 0),
      })),
    },
  };
}

export async function loadThread(session: SupabaseClient, id: string): Promise<Loaded<ThreadDetail | null>> {
  const thread = await session.from("ch_threads").select("id, subject, status, owner_id, created_at, last_message_at").eq("id", id).maybeSingle();
  if (thread.error) {
    console.error(`[pilla-web] chat.thread: ${String(thread.error.code).slice(0, 40)}`);
    return { ok: false };
  }
  if (!thread.data) return { ok: true, value: null };
  // RLS yashirilgan xabarni (matni va fayli bilan) faqat Admin'ga beradi; egasi uning o'rnini — belgisini — alohida
  // funksiyadan oladi (matnsiz), shuning uchun ikkala ro'yxat birlashtiriladi.
  const [messages, hiddenRows, owner, receipt] = await Promise.all([
    session
      .from("ch_messages")
      .select("id, author_id, body, created_at, hidden_at, file_id, ch_files(id, file_name, mime_type, size_bytes)")
      .eq("thread_id", id)
      .order("created_at", { ascending: false })
      .limit(CHAT_LIMITS.messages + 1),
    session.rpc("ch_hidden_messages", { p_thread: id, p_limit: CHAT_LIMITS.messages + 1 }),
    // Egasining ismi: egasi o'zini, Admin hammani ko'radi (profiles RLS).
    session.from("profiles").select("first_name, last_name, username").eq("id", String(thread.data.owner_id)).maybeSingle(),
    session.rpc("ch_read_receipt", { p_thread: id }),
  ]);
  if (messages.error || hiddenRows.error) {
    console.error(`[pilla-web] chat.messages: ${String((messages.error ?? hiddenRows.error)?.code).slice(0, 40)}`);
    return { ok: false };
  }
  const seen = new Set<string>();
  const rows: Record<string, unknown>[] = [
    ...((messages.data ?? []) as Record<string, unknown>[]),
    ...((hiddenRows.data ?? []) as Record<string, unknown>[]).map((row): Record<string, unknown> => ({ ...row, body: "", hidden_at: row.created_at, ch_files: null })),
  ]
    .filter((row) => (seen.has(String(row.id)) ? false : (seen.add(String(row.id)), true)))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const truncated = rows.length > CHAT_LIMITS.messages;
  const ownerRow = (owner.data ?? null) as { first_name?: string; last_name?: string; username?: string } | null;
  return {
    ok: true,
    value: {
      id: String(thread.data.id),
      subject: String(thread.data.subject),
      status: thread.data.status === "closed" ? "closed" : "open",
      ownerId: String(thread.data.owner_id),
      ownerName: ownerRow ? [ownerRow.last_name, ownerRow.first_name].filter(Boolean).join(" ") : "",
      ownerUsername: ownerRow ? String(ownerRow.username ?? "") : "",
      createdAt: String(thread.data.created_at),
      lastMessageAt: String(thread.data.last_message_at),
      truncated,
      // Belgi olinmasa (xato) — ko'rsatilmaydi; suhbat baribir ochiladi.
      readUpTo: !receipt.error && typeof receipt.data === "string" ? receipt.data : null,
      messages: rows
        .slice(0, CHAT_LIMITS.messages)
        .reverse()
        .map((row) => {
          const file = row.ch_files as { id?: string; file_name?: string; mime_type?: string; size_bytes?: number } | null;
          const hidden = row.hidden_at != null;
          return {
            id: String(row.id),
            authorId: String(row.author_id),
            body: hidden ? "" : String(row.body ?? ""),
            createdAt: String(row.created_at),
            hidden,
            file: file?.id && !hidden ? { id: String(file.id), name: String(file.file_name), mimeType: String(file.mime_type), size: Number(file.size_bytes) } : null,
          };
        }),
    },
  };
}

export async function unreadCount(session: SupabaseClient): Promise<number | null> {
  const { data, error } = await session.rpc("ch_unread_count");
  if (error) return null;
  return typeof data === "number" ? data : null;
}
