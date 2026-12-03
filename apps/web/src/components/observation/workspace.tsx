"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { savePositionAction, submitObservationAction } from "@/app/[locale]/(app)/observation/actions";
import { Link, useRouter } from "@/i18n/navigation";
import type { Note, ObservationStatus } from "@/lib/observation/server";
import {
  type Answers,
  canonicalJson,
  type MapStructure,
  pickText,
  sanitizeAnswers,
  type SaveRequest,
  type SaveResult,
  type SectionAnswer,
  sectionGaps,
  UNACKNOWLEDGED_MAX,
} from "@/lib/observation/shared";
import { MapForm } from "./map-form";
import { type ComposerControl, NotesPanel } from "./notes-panel";
import { primaryButton, quietButton } from "./ui";
import { type PlayerHandle, VideoPlayer } from "./video-player";

/**
 * Kuzatuv ish joyi: video, vaqt belgili qaydlar va diagnostik xarita bir sahifada. Javoblar o'zgarganidan 1,5 soniya
 * keyin avtomatik saqlanadi (va sahifadan chiqishda); videodagi joy pauzada va ijro davomida eslab qolinadi.
 * Topshirishdan oldin to'liqlik shu yerda va bazada tekshiriladi.
 *
 * Ma'lumot yo'qolmasligi:
 * - har saqlash javoblar versiyasi (`revision`) bilan: boshqa oyna yoki qurilmada yangiroq javob saqlangan bo'lsa,
 *   bu oyna uni ustidan yozmaydi (`stale`) va avtosaqlash to'xtaydi;
 * - saqlanmagan javoblar shu brauzer oynasida (sessionStorage) zaxira qilinadi va sahifa qayta ochilganda tiklanadi
 *   (faqat versiya mos kelsa); muvaffaqiyatli saqlangach o'chiriladi. sessionStorage brauzer yopilganda o'chadi: umumiy
 *   kompyuterda (o'quv xonasi) keyingi foydalanuvchiga matn qolmaydi;
 * - saqlashlar qat'iy navbat bilan (bir vaqtda bitta, har biri o'z vaqtidagi versiya bilan): bir oynada soxta ziddiyat
 *   bo'lmaydi; sahifadan chiqishdagi saqlash ham shu navbat orqali;
 * - tarmoq xatosi saqlash holatini qotirib qo'ymaydi: «Qayta urinish» ishlaydi.
 */

// `error.signedOut` — seans tugagan: javoblar brauzer zaxirasida qoladi, qayta kirgach shu oynada tiklanadi.
type SaveState = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: Date } | { kind: "error"; signedOut?: boolean } | { kind: "stale" };

const backupKey = (observationId: string) => `po.answers.${observationId}`;
/**
 * Brauzer zaxirasi: saqlanmagan javoblar (`answers`) yoki faqat belgi «bazada shu versiya saqlangan» (`saved`, matnsiz).
 * Belgi poyga uchun: sahifa yangilanganda yangi sahifa server tomonida oldingi sahifaning saqlashi bazaga yozilishidan
 * OLDIN chizilishi mumkin (eski versiya bilan) — keyin har saqlash soxta «stale» oladi. Yangi sahifa o'zidan yangiroq
 * belgini ko'rsa, bazadagi holatni olish uchun bir marta qayta yuklanadi (2026-12-03 brauzer testida takrorlangan).
 */
type Backup = { revision: number; answers: Answers; pending?: Answers[]; saved?: false } | { revision: number; saved: true };

function readBackup(observationId: string): Backup | null {
  try {
    const raw = window.sessionStorage.getItem(backupKey(observationId));
    if (!raw) return null;
    const value = JSON.parse(raw) as { revision?: unknown; answers?: Answers; pending?: unknown; saved?: unknown };
    if (typeof value.revision !== "number") return null;
    if (value.saved === true) return { revision: value.revision, saved: true };
    if (!value.answers || typeof value.answers !== "object") return null;
    const pending = Array.isArray(value.pending) ? (value.pending.filter((item) => item && typeof item === "object").slice(-UNACKNOWLEDGED_MAX) as Answers[]) : [];
    return { revision: value.revision, answers: value.answers, pending };
  } catch {
    return null;
  }
}
function writeBackup(observationId: string, backup: Backup | null): void {
  try {
    if (backup) window.sessionStorage.setItem(backupKey(observationId), JSON.stringify(backup));
    else window.sessionStorage.removeItem(backupKey(observationId));
  } catch {
    // Xotira yopiq yoki to'la — zaxirasiz ishlaydi.
  }
}

/** Brauzer `keepalive` so'rovlari tanasi jami ~64 KiB bilan cheklangan: kattaroq javob oddiy so'rov bilan ketadi. */
const KEEPALIVE_MAX_BYTES = 60_000;

/**
 * Javoblarni saqlash — doimiy manzilga (server amaliga emas: u joriy sahifa manziliga yuboriladi va sahifadan chiqish
 * paytida bajarilmay qolardi). `leaving` — sahifadan chiqish yoki oyna yashirilishi: `keepalive` bilan so'rov sahifa
 * almashgandan yoki yopilgandan keyin ham yetib boradi. Javob kelmasa yoki tushunarsiz bo'lsa — xato tashlanadi
 * (saqlash bazaga yetgan bo'lishi mumkin: chaqiruvchi buni hisobga oladi).
 */
async function postAnswers(observationId: string, request: SaveRequest, leaving: boolean): Promise<SaveResult> {
  const body = JSON.stringify(request);
  const response = await fetch(`/api/observation/answers/${observationId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    cache: "no-store",
    credentials: "same-origin",
    keepalive: leaving && new Blob([body]).size <= KEEPALIVE_MAX_BYTES,
  });
  const result = (await response.json().catch(() => null)) as SaveResult | null;
  if (!result || typeof result.ok !== "boolean") throw new Error(`save: ${response.status}`);
  return result;
}

export function Workspace({
  observationId,
  status,
  lessonTitle,
  videoSrc,
  posterSrc,
  initialPosition,
  map,
  initialAnswers,
  initialRevision,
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
  initialRevision: number;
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
  const [restored, setRestored] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const answersRef = useRef(answers);
  const revision = useRef(initialRevision);
  const saving = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stale = useRef(false);
  // Oxirgi muvaffaqiyatli saqlangan javoblar (o'zgarish bo'lmasa so'rov yuborilmaydi).
  const lastSaved = useRef<Answers>(initialAnswers);
  const restoreChecked = useRef(false);
  // Yuborilgan, lekin natijasi noma'lum javoblar (so'rov yo'lda, tarmoq uzilgan yoki sahifa yopilgan): bazada aynan
  // shular turgan bo'lsa — bu shu oynaning o'z yozuvi, ziddiyat emas (server va zaxiradan tiklash shunga tayanadi).
  const pending = useRef<Answers[]>([]);
  const noteDraft = useRef(false);
  const lastSavedAnnouncement = useRef(0);
  const submitButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);

  const gaps = useMemo(() => sectionGaps(map, answers, notes.map((note) => ({ section_code: note.sectionCode }))), [map, answers, notes]);
  const complete = map.sections.length - gaps.length;
  const sectionOptions = useMemo(() => map.sections.map((section) => ({ code: section.code, title: pickText(section.title, locale) })), [map, locale]);
  const titleOf = (code: string) => sectionOptions.find((item) => item.code === code)?.title ?? code;

  const flush = useCallback((leaving = false): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (stale.current) return Promise.resolve(false);
    // Har bir saqlash oldingisi tugagach boshlanadi va javoblar hamda versiyani O'SHA PAYTDA oladi: ikki saqlash bir
    // versiya bilan ketmaydi (aks holda ikkinchisi o'z oynasida soxta «stale» olardi).
    const run = async (): Promise<boolean> => {
      if (stale.current) return false;
      const snapshot = answersRef.current;
      if (snapshot === lastSaved.current) return true;
      setSave({ kind: "saving" });
      // So'rov yo'lda: natijasi noma'lum. Sahifa shu paytda yopilsa ham zaxirada qoladi (keyingi ochilishda solishtiriladi).
      const previousPending = pending.current;
      pending.current = [...previousPending, snapshot].slice(-UNACKNOWLEDGED_MAX);
      writeBackup(observationId, { revision: revision.current, answers: answersRef.current, pending: pending.current });
      let result: SaveResult;
      let unknown = false;
      try {
        result = await postAnswers(
          observationId,
          { answers: snapshot, at: player.current?.time() ?? null, revision: revision.current, unacknowledged: previousPending },
          leaving,
        );
      } catch {
        // Tarmoq uzildi yoki server javob bermadi: saqlash bazaga yetgan bo'lishi ham mumkin (`pending` qoladi).
        unknown = true;
        result = { ok: false, error: "failed" };
      }
      // Server aniq rad etdi: bu so'rov yozilmagan; oldingi noma'lum yozuv (bo'lsa) hamon noma'lum.
      if (!result.ok && !unknown) pending.current = previousPending;
      if (!result.ok) {
        if (result.error === "stale") {
          stale.current = true;
          setSave({ kind: "stale" });
          setAnnouncement(t("staleTitle"));
        } else if (result.error === "rateLimited") {
          setSave({ kind: "error" });
          setAnnouncement(te("rateLimited"));
        } else if (result.error === "signedOut") {
          setSave({ kind: "error", signedOut: true });
          setAnnouncement(t("signedOutTitle"));
        } else {
          setSave({ kind: "error" });
          setAnnouncement(t("saveError"));
        }
        return false;
      }
      revision.current = result.revision;
      lastSaved.current = snapshot;
      pending.current = [];
      if (answersRef.current === snapshot) {
        setDirty(false);
        // Matn o'chiriladi, faqat «saqlangan versiya» belgisi qoladi (yangi sahifa bilan poyga — Backup ga qarang).
        writeBackup(observationId, { revision: result.revision, saved: true });
      } else {
        writeBackup(observationId, { revision: result.revision, answers: answersRef.current });
      }
      const at = new Date(result.savedAt);
      setSave({ kind: "saved", at });
      // Ekran o'quvchisi uchun «saqlandi» daqiqasiga ko'pi bilan bir marta (har pauzada emas).
      if (Date.now() - lastSavedAnnouncement.current > 60_000) {
        lastSavedAnnouncement.current = Date.now();
        setAnnouncement(t("savedAt", { time: at }));
      }
      return true;
    };
    const next = (saving.current ?? Promise.resolve(true)).catch(() => false).then(run);
    saving.current = next;
    void next.finally(() => {
      if (saving.current === next) saving.current = null;
    });
    return next;
  }, [observationId, t, te]);
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Oldingi ochilishda saqlanmay qolgan javoblar (shu brauzerda) — versiya mos kelsa tiklanadi va saqlanadi.
  useEffect(() => {
    // Faqat bir marta: Next yashirilgan sahifani qayta ko'rsatganda (Activity, «Orqaga») effektlar qayta ishlaydi.
    if (!editable || restoreChecked.current) return;
    // Brauzer xotirasi faqat brauzerda: tiklash sahifa chizilgandan keyin (keyingi siklda) bajariladi.
    const restore = setTimeout(() => {
      restoreChecked.current = true;
      const backup = readBackup(observationId);
      if (!backup) return;
      if (backup.saved) {
        writeBackup(observationId, null);
        // Bu sahifa oldingi saqlash bazaga yozilishidan oldin chizilgan: bazadagi holatni olish uchun bir marta qayta
        // yuklanadi (belgi o'chirilgan — takrorlanmaydi; saqlanmagan o'zgarish yo'q, sahifa hozirgina ochildi).
        if (backup.revision > revision.current) window.location.reload();
        return;
      }
      // Zaxira qaysi versiya ustida yozilgan: shu sahifa ko'rgan versiya, yoki bazadagi yangiroq versiya aynan shu oynaning
      // natijasi noma'lum yozuvi (`pending`) bo'lsa — u ham (masalan, seans tugab qayta kirilganda). Boshqa oyna yoki
      // qurilma yozgan bo'lsa — tiklanmaydi (yangiroq javoblar ustidan yozilmaydi).
      const same = (left: Answers, right: Answers) => canonicalJson(sanitizeAnswers(map, left)) === canonicalJson(sanitizeAnswers(map, right));
      const rendered = answersRef.current;
      const onTop = backup.revision === revision.current || (backup.revision < revision.current && (backup.pending ?? []).some((candidate) => same(candidate, rendered)));
      if (!onTop || same(backup.answers, rendered)) {
        writeBackup(observationId, null);
        return;
      }
      // Versiya teng bo'lsa, oldingi oynaning noma'lum yozuvi hali bazaga yetmagan bo'lishi mumkin: server solishtiradi.
      pending.current = backup.revision === revision.current ? (backup.pending ?? []) : [];
      answersRef.current = backup.answers;
      setAnswers(backup.answers);
      setDirty(true);
      setRestored(true);
      timer.current = setTimeout(() => void flush(), 500);
    }, 0);
    return () => clearTimeout(restore);
    // Faqat birinchi ochilishda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSectionChange = (code: string, answer: SectionAnswer) => {
    if (!editable) return;
    setAnswers((previous) => {
      const next = { ...previous, [code]: answer };
      answersRef.current = next;
      if (!stale.current) writeBackup(observationId, { revision: revision.current, answers: next, pending: pending.current });
      return next;
    });
    setDirty(true);
    if (stale.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 1500);
  };

  // Saqlanmagan o'zgarish bilan sahifadan chiqishda ogohlantirish; yashirilganda (boshqa ilovaga o'tish) saqlash.
  useEffect(() => {
    if (!editable) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (dirty || saving.current || noteDraft.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const hidden = () => {
      if (document.visibilityState !== "hidden") return;
      if (dirty) void flush(true);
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
      // Saqlash navbati orqali: versiya va zaxira to'g'ri yangilanadi (sahifa yashirilib, keyin qayta ko'rsatilishi mumkin).
      if (dirtyRef.current && !stale.current) void flushRef.current(true);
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

  // Tasdiqlash bosqichi ochilsa fokus «Ha» tugmasiga; yopilsa — topshirish tugmasiga (fokus yo'qolmasin).
  const confirmStep = useRef(false);
  useEffect(() => {
    if (confirming) confirmButton.current?.focus();
    else if (confirmStep.current) submitButton.current?.focus();
    confirmStep.current = confirming;
  }, [confirming]);

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await flush().catch(() => false);
      if (!saved) {
        setConfirming(false);
        setSubmitError({ message: stale.current ? t("staleTitle") : te("saveFailed"), missing: [] });
        return;
      }
      let result: Awaited<ReturnType<typeof submitObservationAction>>;
      try {
        result = await submitObservationAction(observationId);
      } catch {
        result = { ok: false, error: "failed" };
      }
      setConfirming(false);
      if (!result.ok) {
        setSubmitError({ message: result.missing?.length ? t("missingTitle") : te(result.error), missing: result.missing ?? [] });
        return;
      }
      writeBackup(observationId, null);
      router.push(`/observation/results/${observationId}?submitted=1`);
    } finally {
      setSubmitting(false);
    }
  };

  const markers = useMemo(() => notes.map((note) => ({ id: note.id, at: note.atSeconds, label: note.body.slice(0, 80) })), [notes]);

  return (
    // scroll-mt: Tab bilan o'tilganda fokuslangan element sayt sarlavhasi va saqlash paneli ostida qolmasin (WCAG 2.4.11).
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:items-start [&_:is(a,button,input,select,summary,textarea)]:scroll-mt-36">
      <div className="grid gap-4 lg:sticky lg:top-20">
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
          onDraftChange={(value) => {
            noteDraft.current = value;
          }}
          onReturnToSection={(code) => openSection(code)}
        />
      </div>

      <div className="grid gap-4">
        <div className="sticky top-16 z-20 -mx-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="text-[0.95rem] font-medium">{t("progress", { done: complete, total: map.sections.length })}</p>
              <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div className="h-full rounded-full bg-thread transition-[width] duration-300" style={{ width: `${(complete / Math.max(1, map.sections.length)) * 100}%` }} />
              </div>
            </div>
            {editable && (
              <div className="flex items-center gap-2 text-sm text-muted">
                <p className={save.kind === "error" || save.kind === "stale" ? "text-danger" : undefined}>
                  {save.kind === "stale"
                    ? t("staleShort")
                    : save.kind === "saving" || notesBusy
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
                {/* Faqat muhim o'zgarishlar e'lon qilinadi: xato, ziddiyat va daqiqasiga bir marta «saqlandi». */}
                <p className="sr-only" role="status" aria-live="polite">
                  {announcement}
                </p>
              </div>
            )}
          </div>
        </div>

        {save.kind === "stale" && (
          <div role="alert" className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3 text-[0.95rem]">
            <p className="font-medium text-danger">{t("staleTitle")}</p>
            <p className="mt-1 leading-relaxed">{t("staleBody")}</p>
            <button type="button" className={`mt-3 ${quietButton}`} onClick={() => window.location.reload()}>
              {t("reload")}
            </button>
          </div>
        )}
        {save.kind === "error" && save.signedOut && (
          <div role="alert" className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3 text-[0.95rem]">
            <p className="font-medium text-danger">{t("signedOutTitle")}</p>
            <p className="mt-1 leading-relaxed">{t("signedOutBody")}</p>
            <Link href="/login" className={`mt-3 inline-flex ${quietButton}`}>
              {t("signIn")}
            </Link>
          </div>
        )}
        {restored && save.kind !== "stale" && (
          <p role="status" className="rounded-xl border border-line bg-surface px-4 py-3 text-[0.95rem]">
            {t("restored")}
          </p>
        )}

        <h2 className="sr-only">{tm("title")}</h2>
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
                <button ref={submitButton} type="button" className={primaryButton} disabled={gaps.length > 0 || submitting || save.kind === "stale"} onClick={() => setConfirming(true)}>
                  {status === "returned" ? t("resubmit") : t("submit")}
                </button>
              ) : (
                <>
                  <p className="w-full text-[0.95rem]">{t("confirm")}</p>
                  <button ref={confirmButton} type="button" className={primaryButton} disabled={submitting} onClick={() => void submit()}>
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
