import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusPanel } from "@/components/account/account-sections";
import { FormSkeleton } from "@/components/auth/auth-page";
import { ChatButtonForm, Composer, ThreadWatcher } from "@/components/chat/chat";
import { pageClass, titleClass } from "@/components/integration/ui";
import { Link } from "@/i18n/navigation";
import { loadThread, requireChatUser } from "@/lib/chat/server";
import { deliveryState, isChatId } from "@/lib/chat/shared";
import { PLACEHOLDER_ID } from "@/lib/practice/shared";
import { hideMessage, sendMessage, setThreadStatus } from "../actions";
import { localizePersonName } from "@/lib/person-name";

/** Sahifa qobig'i oldindan tayyorlanadi (identifikator — namuna); suhbatning o'zi so'rov vaqtida o'qiladi. */
export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Chat.thread")} — ${t("Common.brand")}` };
}

/** Bitta suhbat: xabarlar (eng oxirgi 200 tasi), fayllar, yozish, yopish/qayta ochish, Admin uchun moderatsiya. */
export default async function ThreadPage({ params }: PageProps<"/[locale]/messages/[id]">) {
  const t = await getTranslations("Chat");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("thread")} />}>
        <Thread params={params} />
      </Suspense>
    </div>
  );
}

function size(bytes: number): string {
  return bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function Thread({ params }: { params: PageProps<"/[locale]/messages/[id]">["params"] }) {
  const { locale: requested, id } = await params;
  if (!isChatId(id)) notFound();
  const access = await requireChatUser(requested);
  const t = await getTranslations("Chat");
  if ("unavailable" in access) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const format = await getFormatter();
  const result = await loadThread(access.session, id.toLowerCase());
  if (!result.ok) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const thread = result.value;
  if (!thread) notFound();
  const isOwner = thread.ownerId === access.userId;
  const closed = thread.status === "closed";
  // Talaba yopiq suhbatga yoza olmaydi (Admin yozsa, suhbat qayta ochiladi — baza qoidasi).
  const canWrite = !closed || access.isAdmin;
  // «Yuborildi / O'qildi» — faqat o'z oxirgi xabari ostida (har xabarda takrorlanmaydi).
  const lastMine = [...thread.messages].reverse().find((message) => message.authorId === access.userId && !message.hidden)?.id ?? null;
  // Murojaat egasining ismi interfeys tilida (faqat ko'rinish); ism bo'lmasa — foydalanuvchi nomi.
  const ownerLabel = localizePersonName(thread.ownerName, access.locale) || thread.ownerUsername;
  const authorLabel = (authorId: string) => (authorId === access.userId ? t("you") : authorId === thread.ownerId ? ownerLabel || t("student") : t("adminTeam"));

  return (
    <>
      <p>
        <Link href="/messages" className="text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
          {t("back")}
        </Link>
      </p>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className={`${titleClass} break-words`}>{thread.subject}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.95rem] text-muted">
            <span className="rounded-full border border-line px-2.5 py-0.5 text-sm text-ink">{t(`statuses.${thread.status}`)}</span>
            {access.isAdmin && !isOwner && <span>{ownerLabel}</span>}
            <span>{t("started", { date: format.dateTime(new Date(thread.createdAt), { dateStyle: "medium" }) })}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!closed && (isOwner || access.isAdmin) && (
            <ChatButtonForm action={setThreadStatus} hidden={{ thread: thread.id, status: "closed" }} label={t("close")} confirm={t("closeConfirm")} />
          )}
          {closed && access.isAdmin && <ChatButtonForm action={setThreadStatus} hidden={{ thread: thread.id, status: "open" }} label={t("reopen")} />}
        </div>
      </div>

      {thread.truncated && <p className="mt-6 text-sm text-muted">{t("truncated")}</p>}

      <ol aria-label={t("messages")} className="mt-8 grid gap-4">
        {thread.messages.map((message) => {
          const mine = message.authorId === access.userId;
          return (
            <li key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <article
                aria-label={authorLabel(message.authorId)}
                className={`grid max-w-[min(36rem,92%)] gap-2 rounded-2xl border px-4 py-3 ${mine ? "border-transparent bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]" : "border-line bg-surface"}`}
              >
                <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted">
                  <span className="font-medium text-ink">{authorLabel(message.authorId)}</span>
                  <time dateTime={message.createdAt}>{format.dateTime(new Date(message.createdAt), { dateStyle: "short", timeStyle: "short" })}</time>
                </header>
                {message.hidden ? (
                  <p className="text-[0.95rem] text-muted italic">{t("hidden")}</p>
                ) : (
                  <>
                    {message.body && <p className="text-[1rem] leading-relaxed break-words whitespace-pre-wrap">{message.body}</p>}
                    {message.file && (
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.95rem]">
                        <a href={`/api/chat/files/${message.file.id}`} target="_blank" rel="noopener" className="font-medium text-primary underline-offset-4 hover:underline">
                          {message.file.name}
                        </a>
                        <span className="text-sm text-muted">{size(message.file.size)}</span>
                        <a href={`/api/chat/files/${message.file.id}?download=1`} className="text-sm underline-offset-4 hover:underline">
                          {t("download")}
                        </a>
                      </p>
                    )}
                  </>
                )}
                {message.id === lastMine && (
                  <p className="text-right text-sm text-muted" data-testid="delivery">
                    {t(`delivery.${deliveryState(message.createdAt, thread.readUpTo)}`)}
                  </p>
                )}
                {access.isAdmin && !message.hidden && !mine && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted">{t("moderate")}</summary>
                    <div className="mt-2">
                      <ChatButtonForm action={hideMessage} hidden={{ message: message.id }} label={t("hide")} reason={t("fields.reason")} tone="danger" />
                    </div>
                  </details>
                )}
              </article>
            </li>
          );
        })}
      </ol>

      <section aria-label={t("composer")} className="mt-8 card p-5 sm:p-6">
        {canWrite ? (
          <>
            {closed && <p className="mb-3 text-sm text-muted">{t("adminReopensHint")}</p>}
            <Composer action={sendMessage} threadId={thread.id} />
          </>
        ) : (
          <p className="text-muted">{t("closedHint")}</p>
        )}
      </section>
      <ThreadWatcher threadId={thread.id} lastMessageAt={thread.lastMessageAt} readUpTo={thread.readUpTo} />
    </>
  );
}
