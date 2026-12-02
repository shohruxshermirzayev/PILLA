"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { saveAnswersAction, savePositionAction, submitObservationAction } from "@/app/[locale]/(app)/observation/actions";
import { useRouter } from "@/i18n/navigation";
import type { Note, ObservationStatus } from "@/lib/observation/server";
import { type Answers, type MapStructure, pickText, type SectionAnswer, sectionGaps } from "@/lib/observation/shared";
import { MapForm } from "./map-form";
import { type ComposerControl, NotesPanel } from "./notes-panel";
import { primaryButton, quietButton } from "./ui";
import { type PlayerHandle, VideoPlayer } from "./video-player";

/**
 * Kuzatuv ish joyi: video, vaqt belgili qaydlar va diagnostik xarita bir sahifada. Javoblar o'zgarganidan 1,5 soniya
 * keyin avtomatik saqlanadi (va sahifadan chiqishda); videodagi joy pauzada va ijro davomida eslab qolinadi.
 * Topshirishdan oldin to'liqlik shu yerda va bazada tekshiriladi.
 */

type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "error" };

export function Workspace({
  observationId,
  status,
  lessonTitle,
  videoSrc,
  posterSrc,
  initialPosition,
  map,
  initialAnswers,
  initialNotes,
}: {
  observationId: string;
  status: ObservationStatus;
  lessonTitle: string;
  videoSrc: string | null;
  posterSrc?: string;
  initialPosition: number;
  map: MapStructure;
  initialAnswers: Answers;
  initialNotes: Note[];
}) {
  const t = useTranslations("Observation.workspace");
  const te = useTranslations("Observation.errors");
  const tm = useTranslations("Observation.map");
  const tp = useTranslations("Observation.player");
  const locale = useLocale();
  const router = useRouter();
  const editable = status === "in_progress" || status === "returned";
  const player = useRef<PlayerHandle | null>(null);
  const composer = useRef<ComposerControl | null>(null);
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [notes, setNotesState] = useState<Note[]>(initialNotes);
  const [dirty, setDirty] = useState(false);
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [notesBusy, setNotesBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitError, setSubmitError] = useState<{ message: string; missing: string[] } | null>(null);
  const answersRef = useRef(answers);
  const saving = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const gaps = useMemo(() => sectionGaps(map, answers, notes.map((note) => ({ section_code: note.sectionCode }))), [map, answers, notes]);
  const complete = map.sections.length - gaps.length;
  const sectionOptions = useMemo(() => map.sections.map((section) => ({ code: section.code, title: pickText(section.title, locale) })), [map, locale]);
  const titleOf = (code: string) => sectionOptions.find((item) => item.code === code)?.title ?? code;

  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (saving.current) await saving.current;
    const snapshot = answersRef.current;
    setSave({ kind: "saving" });
    const run = (async () => {
      const result = await saveAnswersAction(observationId, snapshot, player.current?.time() ?? null);
      if (!result.ok) {
        setSave({ kind: "error" });
        return false;
      }
      if (answersRef.current === snapshot) setDirty(false);
      setSave({ kind: "saved", at: new Date(result.savedAt) });
      return true;
    })();
    saving.current = run;
    const ok = await run;
    saving.current = null;
    return ok;
  }, [observationId]);

  const onSectionChange = (code: string, answer: SectionAnswer) => {
    if (!editable) return;
    setAnswers((previous) => {
      const next = { ...previous, [code]: answer };
      answersRef.current = next;
      return next;
    });
    setDirty(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 1500);
  };

  // Saqlanmagan o'zgarish bilan sahifadan chiqishda ogohlantirish; yashirilganda (boshqa ilovaga o'tish) saqlash.
  useEffect(() => {
    if (!editable) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty || saving.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const hidden = () => {
      if (document.visibilityState !== "hidden") return;
      if (dirty) void flush();
      else void savePositionAction(observationId, player.current?.time() ?? 0);
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [dirty, editable, flush, observationId]);

  // Sahifadan ilova ichida chiqilganda (Link) beforeunload ishlamaydi: saqlanmagan javoblar shu yerda yuboriladi.
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (dirtyRef.current) void saveAnswersAction(observationId, answersRef.current, player.current?.time() ?? null);
    },
    [observationId],
  );

  const rememberPosition = useCallback(
    (seconds: number) => {
      if (editable) void savePositionAction(observationId, seconds);
    },
    [editable, observationId],
  );

  const openSection = (code: string) => {
    const element = document.getElementById(`section-${code}`) as HTMLDetailsElement | null;
    if (!element) return;
    element.open = true;
    element.scrollIntoView({ block: "start", behavior: "smooth" });
    element.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    const saved = await flush();
    if (!saved) {
      setSubmitting(false);
      setSubmitError({ message: te("saveFailed"), missing: [] });
      return;
    }
    const result = await submitObservationAction(observationId);
    setSubmitting(false);
    setConfirming(false);
    if (!result.ok) {
      setSubmitError({ message: result.missing?.length ? t("missingTitle") : te(result.error), missing: result.missing ?? [] });
      return;
    }
    router.push(`/observation/results/${observationId}?submitted=1`);
  };

  const markers = useMemo(() => notes.map((note) => ({ id: note.id, at: note.atSeconds, label: note.body.slice(0, 80) })), [notes]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:items-start">
      <div className="grid gap-4 lg:sticky lg:top-4">
        {videoSrc ? (
          <div className="grid gap-1.5">
            <VideoPlayer src={videoSrc} poster={posterSrc} title={lessonTitle} initialTime={initialPosition} markers={markers} handle={player} onPause={rememberPosition} onProgress={rememberPosition} />
            <p className="text-sm text-muted">{tp("shortcuts")}</p>
          </div>
        ) : (
          <div role="status" className="flex aspect-video items-center justify-center rounded-2xl bg-surface-2 p-6 text-center text-muted">
            {t("noVideo")}
          </div>
        )}
        <NotesPanel
          observationId={observationId}
          notes={notes}
          setNotes={(update) => setNotesState(update)}
          sections={sectionOptions}
          player={player}
          editable={editable && !submitting}
          composer={composer}
          onBusyChange={setNotesBusy}
          onReturnToSection={(code) => openSection(code)}
        />
      </div>

      <div className="grid gap-4">
        <div className="sticky top-0 z-20 -mx-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="text-[0.95rem] font-medium">{t("progress", { done: complete, total: map.sections.length })}</p>
              <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div className="h-full rounded-full bg-thread transition-[width] duration-300" style={{ width: `${(complete / Math.max(1, map.sections.length)) * 100}%` }} />
              </div>
            </div>
            {editable && (
              <div className="flex items-center gap-2 text-sm text-muted">
                <p role="status" aria-live="polite" className={save.kind === "error" ? "text-danger" : undefined}>
                  {save.kind === "saving" || notesBusy
                    ? t("saving")
                    : save.kind === "error"
                      ? t("saveError")
                      : dirty
                        ? t("unsaved")
                        : save.kind === "saved"
                          ? t("savedAt", { time: save.at })
                          : t("autosave")}
                </p>
                {save.kind === "error" && !notesBusy && (
                  <button type="button" className="min-h-11 font-medium text-danger underline" onClick={() => void flush()}>
                    {t("retry")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {map.intro && <p className="text-[0.95rem] leading-relaxed text-muted">{pickText(map.intro, locale)}</p>}

        <MapForm
          map={map}
          answers={answers}
          onChange={onSectionChange}
          notes={notes}
          gaps={gaps}
          editable={editable && !submitting}
          onAddEvidence={(code) => composer.current?.startFor(code)}
          onJump={(seconds) => player.current?.seek(seconds)}
        />

        {editable && (
          <section aria-labelledby="po-submit-title" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 id="po-submit-title" className="font-serif text-xl font-medium">
              {t("submitTitle")}
            </h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">{gaps.length === 0 ? t("submitReady") : t("submitNotReady", { count: gaps.length })}</p>
            {gaps.length > 0 && (
              <ul className="mt-3 grid gap-1.5">
                {gaps.map((gap) => (
                  <li key={gap.code}>
                    <button type="button" onClick={() => openSection(gap.code)} className="min-h-11 text-left text-[0.95rem] text-primary underline-offset-4 hover:underline">
                      {titleOf(gap.code)}
                    </button>
                    <span className="block text-sm text-muted">
                      {[
                        gap.unratedIndicators > 0 && tm("gapIndicators", { count: gap.unratedIndicators }),
                        gap.analysisShortBy > 0 && tm("gapAnalysis", { count: gap.analysisShortBy }),
                        gap.evidenceMissing > 0 && tm("gapEvidence", { count: gap.evidenceMissing }),
                      ]
                        .filter(Boolean)
                        .join("; ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {submitError && (
              <div role="alert" className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3 text-[0.95rem] text-danger">
                <p>{submitError.message}</p>
                {submitError.missing.length > 0 && (
                  <ul className="mt-2 list-disc pl-5">
                    {submitError.missing.map((code) => (
                      <li key={code}>
                        <button type="button" className="underline" onClick={() => openSection(code)}>
                          {titleOf(code)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {!confirming ? (
                <button type="button" className={primaryButton} disabled={gaps.length > 0 || submitting} onClick={() => setConfirming(true)}>
                  {status === "returned" ? t("resubmit") : t("submit")}
                </button>
              ) : (
                <>
                  <p className="w-full text-[0.95rem]">{t("confirm")}</p>
                  <button type="button" className={primaryButton} disabled={submitting} onClick={() => void submit()}>
                    {submitting ? t("submitting") : t("confirmYes")}
                  </button>
                  <button type="button" className={quietButton} disabled={submitting} onClick={() => setConfirming(false)}>
                    {t("confirmNo")}
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
