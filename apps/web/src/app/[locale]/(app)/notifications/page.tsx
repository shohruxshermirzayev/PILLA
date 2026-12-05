import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusPanel } from "@/components/account/account-sections";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ChatEmpty } from "@/components/chat/chat";
import { FormMessage } from "@/components/forms/fields";
import { pageClass, smallButton, titleClass } from "@/components/integration/ui";
import { NotificationsCountSync } from "@/components/notifications/notifications";
import { Link } from "@/i18n/navigation";
import { loadNotifications, notificationsUnreadCount, requireNotificationsUser } from "@/lib/notifications/server";
import { EXPERT_MODULES, isNotificationId, notificationMessageKey, pickKey, PRACTICE_ITEMS } from "@/lib/notifications/shared";
import { markAllNotificationsRead, openNotification } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Notifications.title")} — ${t("Common.brand")}` };
}

/**
 * Bildirishnomalar: boshqa odamning amali foydalanuvchiga taalluqli bo'lganda (baholandi, qaytarildi, tasdiqlandi,
 * biriktirildi). Eng yangisi birinchi, «Ko'proq» — kursor bilan (`?before=<id>`). Bildirishnomani ochish uni o'qilgan
 * deb belgilaydi va tegishli sahifaga olib boradi (server action, POST).
 */
export default async function NotificationsPage({ params, searchParams }: PageProps<"/[locale]/notifications">) {
  const t = await getTranslations("Notifications");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Notifications params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Notifications({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/notifications">["params"];
  searchParams: PageProps<"/[locale]/notifications">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireNotificationsUser(requested);
  const t = await getTranslations("Notifications");
  if ("unavailable" in access) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const format = await getFormatter();
  const search = await searchParams;
  const before = isNotificationId(search.before) ? search.before.toLowerCase() : null;

  const [loaded, unread] = await Promise.all([loadNotifications(access.session, before), notificationsUnreadCount(access.session)]);
  if (!loaded.ok) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const { items, more } = loaded.value;

  const text = (kind: string, metadata: Record<string, unknown>) => {
    const key = notificationMessageKey(kind);
    if (key === "practice_accepted" || key === "practice_returned") return t(`kinds.${key}`, { item: t(`items.${pickKey(PRACTICE_ITEMS, metadata.item)}`) });
    if (key === "experts_assigned") return t(`kinds.${key}`, { module: t(`modules.${pickKey(EXPERT_MODULES, metadata.module)}`) });
    return t(`kinds.${key}`);
  };

  return (
    <>
      {unread !== null && <NotificationsCountSync count={unread} />}
      <h1 className={titleClass}>{t("title")}</h1>
      <p className="mt-3 max-w-2xl text-muted">{t("intro")}</p>

      <div className="mt-6 grid gap-3">
        {search.read === "1" && <FormMessage tone="success">{t("markedAll")}</FormMessage>}
        {search.error === "1" && <FormMessage tone="error">{t("errors.failed")}</FormMessage>}
      </div>

      <section aria-labelledby="notifications-list" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="notifications-list" className="sr-only">
            {t("list")}
          </h2>
          {unread !== null && unread > 0 && <p className="text-[0.95rem] text-muted">{t("unreadCount", { count: unread })}</p>}
          {unread !== null && unread > 0 && (
            <form action={markAllNotificationsRead}>
              <input type="hidden" name="locale" value={access.locale} />
              <button type="submit" className={smallButton}>
                {t("markAll")}
              </button>
            </form>
          )}
        </div>

        {items.length === 0 ? (
          <div className="mt-5">
            <ChatEmpty>{before ? t("emptyPage") : t("empty")}</ChatEmpty>
          </div>
        ) : (
          <ul className="mt-5 divide-y divide-line rounded-2xl border border-line bg-surface">
            {items.map((item) => {
              const body = (
                <>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className={`min-w-0 break-words ${item.read ? "" : "font-semibold"}`}>{text(item.kind, item.metadata)}</span>
                    <time dateTime={item.createdAt} className="text-sm text-muted">
                      {format.dateTime(new Date(item.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </span>
                  {!item.read && (
                    <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-2.5 py-0.5 text-sm font-semibold text-primary-fg">{t("new")}</span>
                  )}
                </>
              );
              return (
                <li key={item.id}>
                  {item.link ? (
                    <form action={openNotification}>
                      <input type="hidden" name="locale" value={access.locale} />
                      <input type="hidden" name="id" value={item.id} />
                      <button
                        type="submit"
                        className="grid w-full gap-1.5 px-5 py-4 text-left transition-colors duration-150 hover:bg-surface-2 focus-visible:bg-surface-2 sm:px-6"
                      >
                        {body}
                      </button>
                    </form>
                  ) : (
                    <div className="grid gap-1.5 px-5 py-4 sm:px-6">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {(more || before) && (
          <nav aria-label={t("pages")} className="mt-5 flex flex-wrap items-center gap-3">
            {before && (
              <Link href="/notifications" className={smallButton}>
                {t("newest")}
              </Link>
            )}
            {more && items.length > 0 && (
              <Link href={{ pathname: "/notifications", query: { before: items.at(-1)!.id } }} rel="next" className={smallButton}>
                {t("more")}
              </Link>
            )}
          </nav>
        )}
      </section>
    </>
  );
}
