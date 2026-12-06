import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusPanel } from "@/components/account/account-sections";
import { FormSkeleton } from "@/components/auth/auth-page";
import { inputClass } from "@/components/forms/fields";
import { ChatEmpty, NewThreadForm } from "@/components/chat/chat";
import { pageClass, sectionTitleClass, smallButton, titleClass } from "@/components/integration/ui";
import { Link } from "@/i18n/navigation";
import { parsePage } from "@/lib/admin";
import { loadThreads, requireChatUser } from "@/lib/chat/server";
import { CHAT_LIMITS, type ChatStatus, isChatId, isChatStatus } from "@/lib/chat/shared";
import { startThread } from "./actions";
import { joinPersonName, localizePersonName } from "@/lib/person-name";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Chat.title")} — ${t("Common.brand")}` };
}

/**
 * Ichki xabarlar: talaba — Admin jamoasi bilan suhbatlari; Admin — barcha suhbatlar (holat bo'yicha filtr) va
 * tanlangan foydalanuvchiga yangi suhbat (`?to=<id>`, «Foydalanuvchilar» sahifasidan). Tashqi messenjer emas.
 */
export default async function MessagesPage({ params, searchParams }: PageProps<"/[locale]/messages">) {
  const t = await getTranslations("Chat");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("title")} />}>
        <Messages params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Messages({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/messages">["params"];
  searchParams: PageProps<"/[locale]/messages">["searchParams"];
}) {
  const { locale: requested } = await params;
  const access = await requireChatUser(requested);
  const t = await getTranslations("Chat");
  if ("unavailable" in access) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const format = await getFormatter();
  const search = await searchParams;
  const status: ChatStatus | null = access.isAdmin ? (isChatStatus(search.status) ? search.status : null) : null;
  const page = parsePage(search.page);
  const to = access.isAdmin && isChatId(search.to) ? search.to.toLowerCase() : null;
  const q = typeof search.q === "string" ? search.q.trim().slice(0, CHAT_LIMITS.searchMax) : "";
  const searching = q.length >= CHAT_LIMITS.searchMin;

  const [threads, recipient] = await Promise.all([
    loadThreads(access.session, access.userId, { status, page, query: searching ? q : null }),
    to ? access.session.from("profiles").select("id, first_name, last_name, username").eq("id", to).maybeSingle() : Promise.resolve(null),
  ]);
  if (!threads.ok) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const recipientName = recipient?.data
    ? joinPersonName([recipient.data.last_name, recipient.data.first_name], access.locale) || String(recipient.data.username ?? "")
    : null;
  const { items, total } = threads.value;
  const pages = Math.max(1, Math.ceil(total / CHAT_LIMITS.pageSize));
  const query = (next: Record<string, string | number | null>) => {
    const merged: Record<string, string> = {};
    if (status) merged.status = status;
    if (searching) merged.q = q;
    for (const [key, value] of Object.entries(next)) {
      if (value === null) delete merged[key];
      else merged[key] = String(value);
    }
    return merged;
  };

  return (
    <>
      <h1 className={titleClass}>{t("title")}</h1>
      <p className="mt-3 max-w-2xl text-muted">{access.isAdmin ? t("introAdmin") : t("intro")}</p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
        <section aria-labelledby="threads-title">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="threads-title" className={sectionTitleClass}>
              {t("threads")}
            </h2>
            {access.isAdmin && (
              <nav aria-label={t("filter")} className="flex flex-wrap gap-2">
                {([null, "open", "closed"] as const).map((value) => (
                  <Link
                    key={value ?? "all"}
                    href={{ pathname: "/messages", query: { ...(value ? { status: value } : {}), ...(searching ? { q } : {}) } }}
                    aria-current={status === value ? "page" : undefined}
                    className={`${smallButton} aria-[current=page]:border-ink aria-[current=page]:font-semibold`}
                  >
                    {value ? t(`statuses.${value}`) : t("all")}
                  </Link>
                ))}
              </nav>
            )}
          </div>

          <form method="get" role="search" className="mt-5 flex flex-wrap items-end gap-3">
            {status && <input type="hidden" name="status" value={status} />}
            <div className="min-w-0 flex-1 basis-56">
              <label htmlFor="threads-q" className="text-[0.95rem] font-medium">
                {t("search")}
              </label>
              <input
                id="threads-q"
                name="q"
                type="search"
                defaultValue={q}
                minLength={CHAT_LIMITS.searchMin}
                maxLength={CHAT_LIMITS.searchMax}
                placeholder={t("searchPlaceholder")}
                className={`${inputClass} mt-2`}
              />
            </div>
            <button type="submit" className={smallButton}>
              {t("searchSubmit")}
            </button>
            {searching && (
              <Link href={{ pathname: "/messages", query: status ? { status } : {} }} className={smallButton}>
                {t("searchClear")}
              </Link>
            )}
          </form>
          {searching && (
            <p role="status" className="mt-3 text-[0.95rem] text-muted">
              {t("searchResults", { count: total, query: q })}
            </p>
          )}

          {items.length === 0 ? (
            <div className="mt-5">
              <ChatEmpty>{searching ? t("searchEmpty") : access.isAdmin ? t("emptyAdmin") : t("empty")}</ChatEmpty>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-line card">
              {items.map((thread) => (
                <li key={thread.id}>
                  <Link href={`/messages/${thread.id}`} className="grid gap-1 px-5 py-4 transition-colors duration-150 hover:bg-surface-2 sm:px-6">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className={thread.unread > 0 ? "font-semibold" : "font-medium"}>{thread.subject}</span>
                      <time dateTime={thread.lastMessageAt} className="text-sm text-muted">
                        {format.dateTime(new Date(thread.lastMessageAt), { dateStyle: "medium", timeStyle: "short" })}
                      </time>
                    </span>
                    {access.isAdmin && <span className="text-sm text-muted">{localizePersonName(thread.ownerName, access.locale) || thread.ownerUsername}</span>}
                    <span className="flex flex-wrap items-center gap-2 text-[0.95rem] text-muted">
                      {thread.lastFromMe && <span>{t("you")}:</span>}
                      <span className="line-clamp-1 min-w-0 flex-1">{thread.lastPreview || t("fileOnly")}</span>
                      {thread.status === "closed" && <span className="rounded-full border border-line px-2.5 py-0.5 text-sm">{t("statuses.closed")}</span>}
                      {thread.unread > 0 && (
                        <span className="rounded-full bg-primary px-2.5 py-0.5 text-sm font-semibold text-primary-fg">{t("unread", { count: thread.unread })}</span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {pages > 1 && (
            <nav aria-label={t("pages")} className="mt-5 flex flex-wrap items-center gap-3">
              {page > 1 && (
                <Link href={{ pathname: "/messages", query: query({ page: page - 1 }) }} rel="prev" className={smallButton}>
                  {t("previous")}
                </Link>
              )}
              <span className="text-sm text-muted">{t("pageOf", { page, pages })}</span>
              {page < pages && (
                <Link href={{ pathname: "/messages", query: query({ page: page + 1 }) }} rel="next" className={smallButton}>
                  {t("next")}
                </Link>
              )}
            </nav>
          )}
        </section>

        <section aria-labelledby="new-thread-title" className="card p-5 sm:p-6">
          <h2 id="new-thread-title" className={sectionTitleClass}>
            {t("newThread")}
          </h2>
          {access.isAdmin ? (
            to && recipientName ? (
              <>
                <p className="mt-2 mb-4 text-[0.95rem] text-muted">{t("toUser", { name: recipientName })}</p>
                <NewThreadForm action={startThread} locale={access.locale} owner={to} />
              </>
            ) : (
              <p className="mt-2 text-[0.95rem] text-muted">
                {t("adminStartHint")}{" "}
                <Link href="/admin/users" className="font-medium text-primary underline-offset-4 hover:underline">
                  {t("adminUsersLink")}
                </Link>
              </p>
            )
          ) : (
            <>
              <p className="mt-2 mb-4 text-[0.95rem] text-muted">{t("toAdmins")}</p>
              <NewThreadForm action={startThread} locale={access.locale} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
