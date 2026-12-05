import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unreadCount } from "@/lib/chat/server";
import { loadLatestNotifications, type NotificationItem, notificationsUnreadCount } from "@/lib/notifications/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { type MyProgress, type NextStep, nextStepsOf, parseMyProgress } from "./progress-shared";

/** Foydalanuvchining o'z seansi bilan (baza faqat o'zinikini qaytaradi). Xato bo'lsa null — bosh sahifa progresssiz ochiladi. */
export async function loadMyProgress(): Promise<{ progress: MyProgress | null; steps: NextStep[] } | null> {
  try {
    const session = await getSupabaseServerClient();
    const { data, error } = await session.rpc("my_progress");
    if (error) {
      console.error(`[pilla-web] account.progress: ${String(error.code).slice(0, 40)}`);
      return null;
    }
    return { progress: parseMyProgress(data), steps: nextStepsOf(data) };
  } catch {
    return null;
  }
}

/** Bosh sahifadagi «So'nggi faollik»: eng yangi bildirishnomalar va o'qilmaganlar soni. `null` — ma'lumot olinmadi. */
export interface RecentActivity {
  notifications: NotificationItem[] | null;
  notificationsUnread: number | null;
  messagesUnread: number | null;
}

export async function loadRecentActivity(session?: SupabaseClient): Promise<RecentActivity> {
  try {
    const client = session ?? (await getSupabaseServerClient());
    const [notifications, notificationsUnread, messagesUnread] = await Promise.all([
      loadLatestNotifications(client, 3),
      notificationsUnreadCount(client),
      unreadCount(client),
    ]);
    return { notifications, notificationsUnread, messagesUnread };
  } catch {
    return { notifications: null, notificationsUnread: null, messagesUnread: null };
  }
}
