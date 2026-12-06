/**
 * Ichki chat: mijoz va server uchun umumiy qiymatlar (bazadagi cheklovlar bilan bir xil —
 * supabase/migrations/20261207100000_internal_chat.sql). Tashqi messenjer bilan bog'lanish yo'q.
 */
/** Yopiq bucket: yozish va o'qish faqat server orqali (ruxsat bazada tekshirilgandan keyin). */
export const CHAT_BUCKET = "chat-files";

export const CHAT_LIMITS = {
  subjectMin: 2,
  subjectMax: 120,
  bodyMax: 4000,
  fileBytes: 10_485_760,
  pageSize: 30,
  /** Suhbatda ko'rsatiladigan eng oxirgi xabarlar soni. */
  messages: 200,
  /** Qidiruv so'rovi (bazadagi bilan bir xil): 2–100 belgi. */
  searchMin: 2,
  searchMax: 100,
} as const;

/** Ochiq suhbat sahifasi yangi xabarni shuncha vaqtda bir tekshiradi (faqat sahifa ko'rinib turganda). */
export const THREAD_POLL_MS = 5_000;
/** Sarlavhadagi o'qilmaganlar belgisi. */
export const UNREAD_POLL_MS = 60_000;
/** Sahifadan sahifaga o'tganda o'qilmaganlar soni shu muddat ichida qayta so'ralmaydi (tab ichidagi kesh). */
export const UNREAD_CACHE_MS = 30_000;

export const CHAT_STATUSES = ["open", "closed"] as const;
export type ChatStatus = (typeof CHAT_STATUSES)[number];
export const isChatStatus = (value: unknown): value is ChatStatus => typeof value === "string" && (CHAT_STATUSES as readonly string[]).includes(value);

export type ChatError = "notFound" | "closed" | "rateLimited" | "invalid" | "signedOut" | "failed" | "duplicate";

/** Baza xato kodi → interfeys xatosi (PL001 topilmadi, PL002 holat, PL004 juda tez-tez, 22023 maydon). */
export function mapChatError(code: unknown, hint?: unknown): ChatError {
  if (code === "PL001") return "notFound";
  if (code === "PL002") return hint === "duplicate" ? "duplicate" : "closed";
  if (code === "PL004") return "rateLimited";
  if (code === "22023") return "invalid";
  return "failed";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isChatId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Xabar matni: NFC, Windows qator oxirlari, chetdagi bo'shliqlarsiz. */
export const cleanBody = (value: unknown): string => (typeof value === "string" ? value.normalize("NFC").replace(/\r\n/g, "\n").trim() : "");

/** O'z xabari holati: qarshi tomon shu xabar vaqtigacha (yoki keyin) o'qigan bo'lsa — «o'qildi». */
export function deliveryState(messageAt: string, readUpTo: string | null): "read" | "sent" {
  if (!readUpTo) return "sent";
  return new Date(readUpTo).getTime() >= new Date(messageAt).getTime() ? "read" : "sent";
}
