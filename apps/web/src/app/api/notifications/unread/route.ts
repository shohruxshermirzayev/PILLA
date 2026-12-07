import { connection } from "next/server";
import { EnvironmentError } from "@/lib/env";
import { allowNotificationsRequest, NOTIFICATIONS_RATE, notificationsUnreadCount } from "@/lib/notifications/server";
import { json } from "@/lib/observation/http";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/** GET /api/notifications/unread — o'qilmagan bildirishnomalar soni (sarlavhadagi qo'ng'iroq uchun). Kirmagan foydalanuvchiga — 0. */
export async function GET(): Promise<Response> {
  await connection();
  try {
    const session = await getSupabaseServerClient();
    const { data } = await session.auth.getClaims();
    const userId = data?.claims?.sub;
    if (!userId) return json({ count: 0 });
    if (!(await allowNotificationsRequest(NOTIFICATIONS_RATE.poll, `u:${String(userId)}`)).ok) return json({ error: "rateLimited" }, 429);
    const count = await notificationsUnreadCount(session);
    return count === null ? json({ error: "failed" }, 503) : json({ count });
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    return json({ error: "failed" }, 503);
  }
}
