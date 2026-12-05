"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState } from "react";
import { type MarkLectureState, markLectureAction } from "@/app/[locale]/(app)/linguistics/actions";
import { primaryButton, quietButton } from "./ui";

/** «O'rganildi» belgisi: talaba mavzuni o'zi belgilaydi yoki belgini olib tashlaydi (holat bazada saqlanadi). */
export function MarkTopicButton({ lectureId, done }: { lectureId: string; done: boolean }) {
  const t = useTranslations("Linguistics.topic");
  const tErrors = useTranslations("Linguistics.errors");
  const [state, action, pending] = useActionState<MarkLectureState, FormData>(markLectureAction, { attempt: 0 });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="grid gap-2"
    >
      <input type="hidden" name="lecture" value={lectureId} />
      <input type="hidden" name="done" value={done ? "false" : "true"} />
      <div>
        <button type="submit" disabled={pending} aria-pressed={done} className={done ? quietButton : primaryButton}>
          {done ? t("unmark") : t("mark")}
        </button>
      </div>
      <p className="text-sm text-muted" aria-live="polite">
        {state.error ? <span className="text-danger">{tErrors(state.error)}</span> : done ? t("doneNote") : null}
      </p>
    </form>
  );
}
