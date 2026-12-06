"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState } from "react";
import { type ExpertReviewState, type ReviewKind, setExpertReviewAction } from "@/app/[locale]/(app)/linguistics/actions";
import type { ContentStatus } from "@/lib/linguistics/shared";
import { quietButton } from "./ui";

/**
 * Ekspert ko'rigi belgisi: kim (o'zi yoki boshqa Expert) va qachon ko'rib chiqqan. Belgini faqat biriktirilgan Expert
 * qo'yadi; Admin ko'radi va nashr qarorini o'zi qiladi. Tahrirdan keyin belgi bazada avtomatik o'chadi.
 */
export function ExpertReviewPanel({
  kind,
  id,
  status,
  review,
  userId,
  isExpert,
}: {
  kind: ReviewKind;
  id: string;
  status: ContentStatus;
  review: { by: string; at: string } | null;
  userId: string;
  isExpert: boolean;
}) {
  const t = useTranslations("Linguistics.expertReview");
  const format = useFormatter();
  const [state, action, pending] = useActionState<ExpertReviewState, FormData>(setExpertReviewAction, { attempt: 0 });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  const canChange = isExpert && status !== "archived";
  return (
    <section aria-labelledby={`lg-expert-review-${id}`} className="rounded-xl border border-line bg-surface px-4 py-4">
      <h2 id={`lg-expert-review-${id}`} className="font-medium">
        {t("title")}
      </h2>
      <p className="mt-1 flex items-start gap-2 text-[0.95rem]">
        <span aria-hidden="true" className={`mt-2 h-2 w-2 shrink-0 rounded-full ${review ? "bg-success" : "bg-muted"}`} />
        <span>
          {review
            ? t(review.by === userId ? "doneByYou" : "done", { date: format.dateTime(new Date(review.at), { dateStyle: "medium", timeStyle: "short" }) })
            : t("notYet")}
        </span>
      </p>
      {!review && !isExpert && (status === "draft" || status === "review") && <p className="mt-2 text-sm text-muted">{t("adminHint")}</p>}
      {state.error && (
        <p role="alert" className="mt-2 text-[0.95rem] text-danger">
          {t(`errors.${state.error === "notFound" || state.error === "invalidState" ? state.error : "failed"}`)}
        </p>
      )}
      {canChange && (
        <form onSubmit={submit} className="mt-3 grid gap-2">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="reviewed" value={review ? "false" : "true"} />
          {!review && <p className="text-sm text-muted">{t("expertHint")}</p>}
          <div>
            <button type="submit" disabled={pending} className={quietButton}>
              {review ? t("remove") : t("mark")}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

/** Ro'yxatdagi qisqa belgi: ekspert ko'rgan kontent. */
export function ExpertReviewedMark() {
  const t = useTranslations("Linguistics.expertReview");
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm whitespace-nowrap text-ink">
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-success" />
      {t("short")}
    </span>
  );
}
