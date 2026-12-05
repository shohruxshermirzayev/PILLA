"use client";

import { useTranslations } from "next-intl";
import { type RefObject, useEffect, useId, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { addNoteAction, deleteNoteAction, type NoteInput, updateNoteAction } from "@/app/[locale]/(app)/observation/actions";
import type { Note } from "@/lib/observation/server";
import { formatTimestamp, NOTE_MAX, parseTimestamp } from "@/lib/observation/shared";
import { quietButton, primaryButton, selectClass, textareaClass } from "./ui";
import type { PlayerHandle } from "./video-player";
import { Textarea } from "@/components/forms/textarea";

/**
 * Vaqt belgili qaydlar: yozish boshlanganda videoning joriy vaqti olinadi (o'zgartirish mumkin), qayd xarita
 * bo'limiga dalil sifatida bog'lanadi. Ctrl/Cmd+Enter — saqlash. Har bir o'zgarish darhol serverga yoziladi.
 */

/** "Yozayotganda videoni to'xtatish" sozlamasi — shu brauzerda eslab qolinadi (xotira yopiq bo'lsa ham ishlaydi). */
const PAUSE_KEY = "po.pauseWhileWriting";
const pauseListeners = new Set<() => void>();
let pauseMemory: boolean | null = null;
const pausePreference = {
  subscribe(listener: () => void) {
    pauseListeners.add(listener);
    return () => pauseListeners.delete(listener);
  },
  get(): boolean {
    if (pauseMemory !== null) return pauseMemory;
    try {
      return window.localStorage.getItem(PAUSE_KEY) !== "0";
    } catch {
      return true;
    }
  },
  set(value: boolean) {
    pauseMemory = value;
    try {
      window.localStorage.setItem(PAUSE_KEY, value ? "1" : "0");
    } catch {
      // saqlanmasa ham joriy sahifada ishlaydi
    }
    for (const listener of pauseListeners) listener();
  },
};

export interface SectionOption {
  code: string;
  title: string;
}

export interface ComposerControl {
  /** Bo'limga qayd yozishni boshlash (xarita bo'limidagi tugma). */
  startFor: (section: string | null) => void;
}

export function NotesPanel({
  observationId,
  notes,
  setNotes,
  sections,
  player,
  editable,
  composer,
  onBusyChange,
  onDraftChange,
  onReturnToSection,
}: {
  observationId: string;
  notes: Note[];
  setNotes: (update: (previous: Note[]) => Note[]) => void;
  sections: SectionOption[];
  player: RefObject<PlayerHandle | null>;
  editable: boolean;
  composer?: RefObject<ComposerControl | null>;
  onBusyChange?: (busy: boolean) => void;
  /** Saqlanmagan qayd matni bormi (sahifadan chiqishda ogohlantirish uchun). */
  onDraftChange?: (hasDraft: boolean) => void;
  /** Qayd xarita bo'limidan boshlangan bo'lsa, saqlangach shu bo'limga qaytish (telefonda joy yo'qolmasin). */
  onReturnToSection?: (code: string) => void;
}) {
  const t = useTranslations("Observation.notes");
  const te = useTranslations("Observation.errors");
  const id = useId();
  const body = useRef<HTMLTextAreaElement>(null);
  // Dastur fokus berganda (tahrirlash, bo'limga qayd) vaqt allaqachon qo'yilgan: fokus uni joriy vaqt bilan almashtirmasin.
  const keepTime = useRef(false);
  // Bir vaqtda bitta saqlash (Ctrl/Cmd+Enter takrorlanishi ikki marta qayd yaratmasin).
  const inFlight = useRef(false);
  // Qayd qaysi bo'limdan boshlangani va yozish paytida video to'xtatilganmi.
  const origin = useRef<string | null>(null);
  const resume = useRef(false);
  const pauseWhileWriting = useSyncExternalStore(pausePreference.subscribe, pausePreference.get, () => true);
  const [announcement, setAnnouncement] = useState("");
  const [errorField, setErrorField] = useState<"time" | "body">("body");
  const [draft, setDraft] = useState("");
  const [time, setTime] = useState("");
  const [section, setSection] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  // Qayd matni bor-yo'qligi yuqoriga xabar qilinadi: sahifadan chiqishda saqlanmagan qayd ham ogohlantiradi.
  const hasDraft = draft.trim() !== "" && (editing === null || notes.find((note) => note.id === editing)?.body !== draft);
  useEffect(() => {
    onDraftChange?.(hasDraft);
  }, [hasDraft, onDraftChange]);

  const titleOf = (code: string | null) => sections.find((item) => item.code === code)?.title ?? null;
  const capture = () => setTime(formatTimestamp(player.current?.time() ?? 0));

  const togglePause = (value: boolean) => pausePreference.set(value);

  useImperativeHandle(composer, () => ({
    startFor: (code) => {
      setEditing(null);
      setSection(code ?? "");
      setTime(formatTimestamp(player.current?.time() ?? 0));
      origin.current = code;
      keepTime.current = true;
      body.current?.focus();
      body.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    },
  }), [player]);

  const reset = () => {
    setDraft("");
    setTime("");
    setEditing(null);
    setError(null);
    origin.current = null;
  };

  const save = async () => {
    if (inFlight.current) return;
    const at = parseTimestamp(time || formatTimestamp(player.current?.time() ?? 0));
    if (at === null) {
      setErrorField("time");
      setError(te("noteTime"));
      return;
    }
    const input: NoteInput = { at, body: draft, section: section || null };
    if (!draft.trim()) {
      setErrorField("body");
      setError(te("noteEmpty"));
      return;
    }
    inFlight.current = true;
    setPending(true);
    onBusyChange?.(true);
    setError(null);
    let result: Awaited<ReturnType<typeof addNoteAction>>;
    try {
      result = editing ? await updateNoteAction(editing, input) : await addNoteAction(observationId, input);
    } catch {
      // Tarmoq uzildi yoki server javob bermadi: matn maydonda qoladi, qayta urinish mumkin.
      result = { ok: false, error: "failed" };
    } finally {
      inFlight.current = false;
      setPending(false);
      onBusyChange?.(false);
    }
    if (!result.ok) {
      setErrorField(result.error === "noteTime" ? "time" : "body");
      setError(te(result.error));
      return;
    }
    const saved: Note = { id: result.id, atSeconds: at, body: draft.normalize("NFC").trim(), sectionCode: section || null };
    setNotes((previous) => [...previous.filter((note) => note.id !== saved.id), saved].sort((a, b) => a.atSeconds - b.atSeconds));
    setAnnouncement(t("saved", { time: formatTimestamp(at) }));
    const back = origin.current;
    reset();
    if (resume.current) {
      resume.current = false;
      player.current?.play();
    }
    if (back) onReturnToSection?.(back);
  };

  const remove = async (note: Note) => {
    if (!window.confirm(t("confirmDelete"))) return;
    onBusyChange?.(true);
    let result: Awaited<ReturnType<typeof deleteNoteAction>>;
    try {
      result = await deleteNoteAction(note.id);
    } catch {
      result = { ok: false, error: "failed" };
    } finally {
      onBusyChange?.(false);
    }
    if (!result.ok) {
      setError(te(result.error));
      return;
    }
    setNotes((previous) => previous.filter((item) => item.id !== note.id));
    if (editing === note.id) reset();
  };

  const visible = filter ? notes.filter((note) => (filter === "none" ? note.sectionCode === null : note.sectionCode === filter)) : notes;

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-title`} className="font-serif text-xl font-medium">
          {t("title")}
        </h2>
        <span className="text-sm text-muted">{t("count", { count: notes.length })}</span>
      </div>

      {editable && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label htmlFor={`${id}-body`} className="text-[0.95rem] font-medium">
            {editing ? t("editLabel") : t("newLabel")}
          </label>
          <Textarea
            id={`${id}-body`}
            ref={body}
            rows={3}
            maxLength={NOTE_MAX}
            value={draft}
            placeholder={t("placeholder")}
            onFocus={() => {
              if (!keepTime.current && !time && !editing) capture();
              keepTime.current = false;
              if (pauseWhileWriting && player.current?.playing()) {
                player.current.pause();
                resume.current = true;
              }
            }}
            readOnly={pending}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.repeat) {
                event.preventDefault();
                void save();
              }
            }}
            aria-describedby={`${id}-hint${error && errorField === "body" ? ` ${id}-error` : ""}`}
            aria-invalid={error && errorField === "body" ? true : undefined}
            className={textareaClass}
          />
          <p id={`${id}-hint`} className="-mt-1 text-sm text-muted">
            {t("hint")} <span className="tabular-nums">{draft.length}/{NOTE_MAX}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
            <div>
              <label htmlFor={`${id}-time`} className="text-sm text-muted">
                {t("time")}
              </label>
              <div className="mt-1 flex gap-1">
                <input
                  id={`${id}-time`}
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                  inputMode="text"
                  autoComplete="off"
                  placeholder="0:00"
                  aria-invalid={error && errorField === "time" ? true : undefined}
                  aria-describedby={error && errorField === "time" ? `${id}-error` : undefined}
                  className="h-11 w-full aria-[invalid=true]:border-danger min-w-0 rounded-[10px] border border-line bg-surface px-3 text-[0.95rem] tabular-nums"
                />
                <button type="button" onClick={capture} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line hover:border-muted/60" aria-label={t("captureTime")} title={t("captureTime")}>
                  <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
                    <circle cx="10" cy="10" r="7" />
                    <path d="M10 6v4l2.5 2" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
            <div>
              <label htmlFor={`${id}-section`} className="text-sm text-muted">
                {t("section")}
              </label>
              <select id={`${id}-section`} value={section} onChange={(event) => setSection(event.target.value)} className={`mt-1 ${selectClass}`}>
                <option value="">{t("noSection")}</option>
                {sections.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && (
            <p id={`${id}-error`} role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={pending}>
              {pending ? t("saving") : editing ? t("update") : t("add")}
            </button>
            {(editing || draft) && (
              <button type="button" className={quietButton} onClick={reset} disabled={pending}>
                {t("cancel")}
              </button>
            )}
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={pauseWhileWriting} onChange={(event) => togglePause(event.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
            {t("pauseWhileWriting")}
          </label>
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
        </form>
      )}

      {notes.length > 0 && (
        <div className="mt-5">
          <label htmlFor={`${id}-filter`} className="sr-only">
            {t("filter")}
          </label>
          <select id={`${id}-filter`} value={filter} onChange={(event) => setFilter(event.target.value)} className={selectClass}>
            <option value="">{t("filterAll")}</option>
            <option value="none">{t("noSection")}</option>
            {sections.map((item) => (
              <option key={item.code} value={item.code}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {notes.length === 0 ? (
        <p className="mt-4 text-[0.95rem] text-muted">{editable ? t("emptyEditable") : t("empty")}</p>
      ) : (
        <ol className="mt-3 grid max-h-[28rem] gap-2 overflow-y-auto overscroll-contain pr-1">
          {visible.map((note) => (
            <li key={note.id} className={`rounded-xl border px-3 py-2.5 ${editing === note.id ? "border-primary" : "border-line"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => player.current?.seek(note.atSeconds)}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-sm font-medium tabular-nums hover:bg-[color-mix(in_srgb,var(--accent)_20%,transparent)]"
                  aria-label={t("jump", { time: formatTimestamp(note.atSeconds) })}
                >
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-thread" />
                  {formatTimestamp(note.atSeconds)}
                </button>
                {note.sectionCode && <span className="text-sm text-muted">{titleOf(note.sectionCode) ?? note.sectionCode}</span>}
              </div>
              <p className="mt-1.5 text-[0.95rem] leading-relaxed break-words whitespace-pre-wrap">{note.body}</p>
              {editable && (
                <div className="mt-1 flex gap-1">
                  <button
                    type="button"
                    className="min-h-11 rounded-full px-3 text-sm text-primary hover:underline disabled:opacity-50"
                    disabled={pending}
                    onClick={() => {
                      // Yozilayotgan boshqa qayd ogohlantirishsiz almashtirilmaydi.
                      if (hasDraft && editing !== note.id && !window.confirm(t("discardDraft"))) return;
                      setEditing(note.id);
                      setDraft(note.body);
                      setTime(formatTimestamp(note.atSeconds));
                      setSection(note.sectionCode ?? "");
                      keepTime.current = true;
                      body.current?.focus();
                    }}
                    aria-label={t("editAt", { time: formatTimestamp(note.atSeconds) })}
                  >
                    {t("edit")}
                  </button>
                  <button type="button" className="min-h-11 rounded-full px-3 text-sm text-danger hover:underline disabled:opacity-50" disabled={pending} onClick={() => void remove(note)} aria-label={t("deleteAt", { time: formatTimestamp(note.atSeconds) })}>
                    {t("delete")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
