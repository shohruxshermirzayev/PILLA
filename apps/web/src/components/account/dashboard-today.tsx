import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { notificationText } from "@/lib/notifications/shared";
import type { RecentActivity } from "@/lib/progress";
import type { NextStep } from "@/lib/progress-shared";

const chevron = (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
    <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Bosh sahifa: «Keyingi qadamlar» (talaba — `my_progress()` sonlaridan, uydirilgan vazifa yo'q) va «So'nggi faollik»
 * (eng yangi bildirishnomalar, o'qilmagan xabarlar). Ma'lumot olinmasa — shu bo'lim o'zi aytadi, sahifa ochilaveradi.
 */
export function DashboardToday({ steps, activity }: { steps: NextStep[] | null; activity: RecentActivity }) {
  const t = useTranslations("Account.home.today");
  const tn = useTranslations("Notifications");
  const format = useFormatter();
  const translate = tn as unknown as Parameters<typeof notificationText>[0];

  return (
    <div className={`mt-10 grid gap-6 ${steps ? "lg:grid-cols-2" : ""} lg:items-start`}>
      {steps && (
        <section aria-labelledby="dashboard-steps" className="card p-5 sm:p-6">
          <h2 id="dashboard-steps" className="font-serif text-xl font-medium">
            {t("steps.title")}
          </h2>
          {steps.length === 0 ? (
            <p className="mt-3 text-[0.95rem] text-muted">{t("steps.empty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {steps.map((step) => (
                <li key={step.key}>
                  <Link href={step.href} className="flex min-h-12 items-center justify-between gap-3 py-2.5 text-[0.95rem] underline-offset-4 hover:underline">
                    <span className="min-w-0 break-words">{t(`steps.${step.key}`, { count: step.count })}</span>
                    {chevron}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="dashboard-activity" className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="dashboard-activity" className="font-serif text-xl font-medium">
            {t("activity.title")}
          </h2>
          {activity.notificationsUnread !== null && activity.notificationsUnread > 0 && (
            <p className="text-sm text-muted">{tn("unreadCount", { count: activity.notificationsUnread })}</p>
          )}
        </div>
        {activity.notifications === null ? (
          <p className="mt-3 text-[0.95rem] text-muted">{t("activity.unavailable")}</p>
        ) : activity.notifications.length === 0 ? (
          <p className="mt-3 text-[0.95rem] text-muted">{t("activity.empty")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {activity.notifications.map((item) => (
              <li key={item.id} className="grid gap-1 py-2.5">
                <span className={`min-w-0 text-[0.95rem] break-words ${item.read ? "" : "font-semibold"}`}>
                  {notificationText(translate, item.kind, item.metadata)}
                  {!item.read && <span className="sr-only"> ({tn("new")})</span>}
                </span>
                <time dateTime={item.createdAt} className="text-sm text-muted">
                  {format.dateTime(new Date(item.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/notifications" className="btn btn-secondary text-[0.95rem]">
            {t("activity.all")}
          </Link>
          <Link href="/messages" className="btn btn-secondary text-[0.95rem]">
            {activity.messagesUnread !== null && activity.messagesUnread > 0
              ? t("activity.messagesUnread", { count: activity.messagesUnread })
              : t("activity.messages")}
          </Link>
        </div>
      </section>
    </div>
  );
}
