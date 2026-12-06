"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { askMentorAction, type MentorState } from "@/app/[locale]/(app)/mentor/actions";
import { describedBy, FieldFrame, FormMessage, inputClass, SelectField, SubmitButton } from "@/components/forms/fields";
import { Textarea, useHydrated } from "@/components/forms/textarea";
import { MENTOR_LEVELS, MENTOR_QUESTION_MAX } from "@/lib/ai/mentor-shared";

const initial: MentorState = { status: "idle", question: "", level: "intermediate" };

/** Savol formasi va natija. Javob oddiy matn sifatida (HTML emas) ko'rsatiladi. */
export function MentorForm({ locale }: { locale: string }) {
  const t = useTranslations("Mentor");
  const hydrated = useHydrated();
  const [state, action, pending] = useActionState(askMentorAction, initial);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status !== "idle") resultRef.current?.focus();
  }, [state]);

  const questionError = state.status === "error" && state.reason === "question" ? t("errors.question", { max: MENTOR_QUESTION_MAX }) : undefined;

  return (
    <>
      <form action={action} className="mt-8 grid max-w-3xl gap-5" aria-busy={pending}>
        <input type="hidden" name="locale" value={locale} />
        <FieldFrame id="mentor-question" label={t("fields.question")} hint={t("fields.questionHint")} error={questionError}>
          <Textarea
            id="mentor-question"
            name="question"
            rows={5}
            required
            minLength={3}
            maxLength={MENTOR_QUESTION_MAX}
            defaultValue={state.question}
            key={state.status === "done" ? "done" : "edit"}
            className={`${inputClass} h-auto min-h-36 py-3 leading-relaxed`}
            aria-invalid={questionError ? true : undefined}
            aria-describedby={describedBy("mentor-question", { hint: t("fields.questionHint"), error: questionError })}
          />
        </FieldFrame>
        {/* React forma amalidan keyin select'ni dastlabki qiymatiga qaytaradi: tanlangan daraja saqlansin. */}
        <SelectField key={state.level} id="mentor-level" name="level" label={t("fields.level")} defaultValue={state.level} className="sm:max-w-xs">
          {MENTOR_LEVELS.map((level) => (
            <option key={level} value={level}>
              {t(`levels.${level}`)}
            </option>
          ))}
        </SelectField>
        <div>
          <SubmitButton pending={pending} label={t("submit")} pendingLabel={t("pending")} disabled={!hydrated} />
          {pending && (
            <p role="status" className="mt-3 text-[0.95rem] text-muted">
              {t("pendingHint")}
            </p>
          )}
        </div>
      </form>

      <div ref={resultRef} tabIndex={-1} className="mt-10 max-w-3xl outline-none">
        {state.status === "error" && state.reason !== "question" && <FormMessage tone="error">{t(`errors.${state.reason}`)}</FormMessage>}
        {state.status === "done" && <MentorResult value={state.value} />}
      </div>
    </>
  );
}

function MentorResult({ value }: { value: Extract<MentorState, { status: "done" }>["value"] }) {
  const t = useTranslations("Mentor");
  return (
    <section aria-labelledby="mentor-answer" className="card p-6 sm:p-8">
      <h2 id="mentor-answer" className="font-serif text-xl font-medium sm:text-2xl">
        {t("result.title")}
      </h2>
      <ul className="mt-4 grid gap-2 text-[0.95rem]">
        {value.simulated && (
          <li className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_60%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3">
            <strong className="font-semibold">{t("result.simulated")}</strong> {t("result.simulatedBody")}
          </li>
        )}
        {!value.approved && (
          <li className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_60%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-4 py-3">
            <strong className="font-semibold">{t("result.testMode")}</strong> {t("result.testModeBody")}
          </li>
        )}
        {value.needsHumanReview && (
          <li className="rounded-xl border border-[color-mix(in_srgb,var(--warning)_60%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-4 py-3">
            {t("result.needsReview")}
          </li>
        )}
        {value.gradeRequest && <li className="rounded-xl border border-line px-4 py-3">{t("result.noGrades")}</li>}
        {!value.grounded && <li className="rounded-xl border border-line px-4 py-3">{t("result.unsourced")}</li>}
        {value.script && <li className="rounded-xl border border-line px-4 py-3">{t(value.script === "cyrl" ? "result.scriptCyrl" : "result.scriptLatn2027")}</li>}
      </ul>
      <div className="mt-6 text-[1.05rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{value.answer}</div>
      {value.unsourcedClaims.length > 0 && (
        <details className="mt-6 rounded-xl bg-surface-2 px-4 py-3">
          <summary className="min-h-11 cursor-pointer py-2.5 font-medium">{t("result.claims", { count: value.unsourcedClaims.length })}</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.95rem]">
            {value.unsourcedClaims.map((claim) => (
              <li key={claim}>{claim}</li>
            ))}
          </ul>
        </details>
      )}
      {value.openQuestions.length > 0 && (
        <div className="mt-6">
          <h3 className="font-semibold">{t("result.openQuestions")}</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.95rem]">
            {value.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-6 text-sm text-muted">
        {t("result.agents", { agents: value.agents.map((agent) => t(`agents.${agent}`)).join(", ") })}
        {" · "}
        {t("result.cycles", { count: value.cycles })}
      </p>
      <p className="mt-2 text-sm text-muted">{t("disclaimer")}</p>
    </section>
  );
}
