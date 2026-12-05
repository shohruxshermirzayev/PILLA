"use client";

import { useTranslations } from "next-intl";
import { resilient } from "./resilient";
import { useActionState } from "react";
import { type SimpleState, startObservationAction } from "@/app/[locale]/(app)/observation/actions";
import { FormMessage } from "@/components/forms/fields";
import { primaryButton } from "./ui";

/** Kuzatuvni boshlash tugmasi (topshiriq bilan tanishgandan keyin). */
export function StartForm({ lessonId }: { lessonId: string }) {
  const t = useTranslations("Observation.lesson");
  const te = useTranslations("Observation.errors");
  const [state, action, pending] = useActionState<SimpleState, FormData>(resilient(startObservationAction), { attempt: 0 });
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="lessonId" value={lessonId} />
      {state.error && <FormMessage tone="error">{te(state.error)}</FormMessage>}
      <div>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? t("starting") : t("start")}
        </button>
      </div>
    </form>
  );
}
