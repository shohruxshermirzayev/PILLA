"use client";

import { useLocale, useTranslations } from "next-intl";
import { resilient } from "./resilient";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  cleanOrphanMediaAction,
  cloneVersionAction,
  createVersionAction,
  type ManageState,
  saveLessonAction,
  setLessonConsentAction,
  setLessonMinorsAction,
  setLessonStatusAction,
  setVersionStatusAction,
  updateDraftVersionAction,
} from "@/app/[locale]/(app)/observation/actions";
import { FormMessage, SelectField, TextField } from "@/components/forms/fields";
import { useRouter } from "@/i18n/navigation";
import {
  formatTimestamp,
  LESSON_TYPES,
  localizedTextSchema,
  mapStructureSchema,
  MAX_POSTER_BYTES,
  MAX_VIDEO_BYTES,
  rubricStructureSchema,
  UPLOAD_SERVER_LIMIT_MS,
  uploadForecast,
} from "@/lib/observation/shared";
import { dangerButton, primaryButton, quietButton, SuccessNotice, textareaClass } from "./ui";
import { Textarea } from "@/components/forms/textarea";

/** Kontent boshqaruvi formalari (Admin; qoralamani modul Experti ham tayyorlaydi). Ruxsat va holat qoidalari bazada. */

export interface LessonFormValues {
  id?: string;
  title: string;
  subject: string;
  grade: number;
  topic: string;
  lessonType: string;
  objective: string;
  description: string;
  instructions: string;
  mapId: string;
  rubricId: string;
  /** Kutilgan dars davomiyligi, daqiqa (bo'sh — kiritilmagan). */
  expectedMinutes: string;
}

export interface VersionOption {
  id: string;
  label: string;
}

function useErrorText() {
  const te = useTranslations("Observation.errors");
  return (error: ManageState["error"]) => (error ? te(error) : undefined);
}

export function LessonForm({ values, maps, rubrics, locked }: { values: LessonFormValues; maps: VersionOption[]; rubrics: VersionOption[]; locked: boolean }) {
  const t = useTranslations("Observation.manage.form");
  const tt = useTranslations("Observation.lessonTypes");
  const errorText = useErrorText();
  const locale = useLocale();
  const [state, action, pending] = useActionState<ManageState, FormData>(resilient(saveLessonAction), { attempt: 0 });
  const fieldError = (name: string) => (state.error === name ? errorText(state.error) : undefined);
  // Xato bo'lsa forma kiritilgan qiymatlar bilan qayta chiziladi (React forma amalidan keyin maydonlarni tiklaydi).
  const v = { ...values, ...(state.values ?? {}) } as Record<keyof LessonFormValues, string | number | undefined>;
  const generalError =
    state.error && !["title", "subject", "grade", "topic", "lessonType", "objective", "description", "instructions", "mapId", "rubricId", "expectedMinutes"].includes(state.error)
      ? errorText(state.error)
      : undefined;
  // Xato bo'lsa fokus xatoli maydonga (yoki umumiy xabarga) o'tadi: forma qayta chizilganda fokus yo'qolmasin.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.error) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus();
  }, [state.attempt, state.error]);

  return (
    <form key={state.attempt} ref={formRef} action={action} className="grid gap-5" noValidate>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <input type="hidden" name="locale" value={locale} />
      {generalError && <FormMessage tone="error">{generalError}</FormMessage>}
      {state.saved && <SuccessNotice>{t("saved")}</SuccessNotice>}
      <TextField id="lesson-title" name="title" label={t("title")} defaultValue={String(v.title ?? "")} error={fieldError("title")} maxLength={200} />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField id="lesson-subject" name="subject" label={t("subject")} defaultValue={String(v.subject ?? "")} error={fieldError("subject")} maxLength={80} />
        <SelectField id="lesson-grade" name="grade" label={t("grade")} defaultValue={String(v.grade ?? 1)} error={fieldError("grade")}>
          {[1, 2, 3, 4].map((grade) => (
            <option key={grade} value={grade}>
              {t("gradeValue", { grade })}
            </option>
          ))}
        </SelectField>
        <SelectField id="lesson-type" name="lessonType" label={t("lessonType")} defaultValue={String(v.lessonType ?? "")} error={fieldError("lessonType")}>
          {LESSON_TYPES.map((type) => (
            <option key={type} value={type}>
              {tt(type)}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <TextField id="lesson-topic" name="topic" label={t("topic")} defaultValue={String(v.topic ?? "")} error={fieldError("topic")} maxLength={200} />
        <TextField
          id="lesson-expected-minutes"
          name="expectedMinutes"
          label={t("expectedMinutes")}
          hint={t("expectedMinutesHint")}
          optionalLabel={t("optional")}
          defaultValue={String(v.expectedMinutes ?? "")}
          error={fieldError("expectedMinutes")}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={3}
        />
      </div>
      {(["objective", "description", "instructions"] as const).map((name) => (
        <div key={name}>
          <label htmlFor={`lesson-${name}`} className="flex items-baseline justify-between gap-3 text-[0.95rem] font-medium">
            <span>{t(name)}</span>
            {name !== "objective" && <span className="text-sm font-normal text-muted">{t("optional")}</span>}
          </label>
          <p id={`lesson-${name}-hint`} className="mt-0.5 text-sm text-muted">
            {t(`${name}Hint`)}
          </p>
          <Textarea
            id={`lesson-${name}`}
            name={name}
            rows={name === "objective" ? 3 : 5}
            maxLength={name === "objective" ? 1000 : 3000}
            defaultValue={String(v[name] ?? "")}
            aria-invalid={fieldError(name) ? true : undefined}
            aria-describedby={`lesson-${name}-hint${fieldError(name) ? ` lesson-${name}-error` : ""}`}
            className={`mt-2 ${textareaClass}`}
          />
          {fieldError(name) && (
            <p id={`lesson-${name}-error`} className="mt-1.5 text-sm text-danger">
              {fieldError(name)}
            </p>
          )}
        </div>
      ))}
      <div className="grid gap-5 sm:grid-cols-2">
        {locked && (
          <>
            <input type="hidden" name="mapId" value={values.mapId} />
            <input type="hidden" name="rubricId" value={values.rubricId} />
          </>
        )}
        <SelectField id="lesson-map" name={locked ? "mapIdView" : "mapId"} label={t("map")} defaultValue={String(v.mapId ?? "")} error={fieldError("mapId")} disabled={locked}>
          <option value="">{t("choose")}</option>
          {maps.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <SelectField id="lesson-rubric" name={locked ? "rubricIdView" : "rubricId"} label={t("rubric")} defaultValue={String(v.rubricId ?? "")} error={fieldError("rubricId")} disabled={locked}>
          <option value="">{t("choose")}</option>
          {rubrics.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </SelectField>
      </div>
      {locked && <p className="-mt-2 text-sm text-muted">{t("lockedHint")}</p>}
      <div>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? t("saving") : values.id ? t("save") : t("create")}
        </button>
      </div>
    </form>
  );
}

/** Video davomiyligini o'qish uchun eng ko'p kutish (metadata kelmasa — «o'qib bo'lmadi»). */
const DURATION_PROBE_MS = 20_000;

/** Video yoki muqova yuklash: XHR (jarayon foizi), video davomiyligi brauzerda o'qiladi. */
export function MediaUpload({ lessonId, kind, hasFile }: { lessonId: string; kind: "video" | "poster"; hasFile: boolean }) {
  const t = useTranslations("Observation.manage.media");
  const te = useTranslations("Observation.errors");
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<XMLHttpRequest | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  // Fayl tekshirilmoqda (davomiylik o'qilmoqda) — tugma shu paytdan bloklanadi (ikki marta bosish ikki yuklash bermasin).
  const [preparing, setPreparing] = useState(false);
  const [forecast, setForecast] = useState<{ remainingMs: number; totalMs: number; exceedsLimit: boolean } | null>(null);
  const startedAt = useRef(0);
  // Yuklash boshlangan (fayl tekshirilmoqda yoki yuborilmoqda): bir tsiklda ikki bosish ham ikkinchi yuklashni boshlamaydi
  // (holat — keyingi chizilishda, ref — darhol).
  const busy = useRef(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const readDuration = (file: File) =>
    new Promise<number | null>((resolve) => {
      const url = URL.createObjectURL(file);
      const probe = document.createElement("video");
      probe.preload = "metadata";
      let settled = false;
      // Ba'zi fayllarda brauzer metadata hodisasini umuman bermaydi: yuklash cheksiz kutib qolmasin.
      const timeout = setTimeout(() => done(null), DURATION_PROBE_MS);
      function done(value: number | null) {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        URL.revokeObjectURL(url);
        probe.removeAttribute("src");
        resolve(value);
      }
      probe.onloadedmetadata = () => done(Number.isFinite(probe.duration) ? Math.round(probe.duration) : null);
      probe.onerror = () => done(null);
      probe.src = url;
    });

  const upload = async () => {
    if (busy.current) return;
    busy.current = true;
    const file = input.current?.files?.[0];
    setMessage(null);
    setForecast(null);
    const stop = (text: string) => {
      busy.current = false;
      setMessage({ tone: "error", text });
    };
    if (!file) return stop(te("fileMissing"));
    const allowed = kind === "video" ? ["video/mp4"] : ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) return stop(te(kind === "video" ? "videoType" : "posterType"));
    if (file.size > (kind === "video" ? MAX_VIDEO_BYTES : MAX_POSTER_BYTES)) return stop(te(kind === "video" ? "videoTooLarge" : "posterTooLarge"));
    setPreparing(true);
    const duration = kind === "video" ? await readDuration(file) : null;
    setPreparing(false);
    if (kind === "video" && duration === null) return stop(te("videoUnreadable"));
    const xhr = new XMLHttpRequest();
    request.current = xhr;
    xhr.open("POST", `/api/observation/manage/lessons/${lessonId}/media?kind=${kind}`);
    xhr.setRequestHeader("Content-Type", file.type);
    if (duration !== null) xhr.setRequestHeader("x-duration-seconds", String(duration));
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      setProgress(Math.round((event.loaded / event.total) * 100));
      setForecast(uploadForecast(event.loaded, event.total, Date.now() - startedAt.current));
    };
    // Server so'rovni 300 s dan keyin uzadi (TD-1): shu vaqtga yaqin uzilish — vaqt chegarasi, oddiy tarmoq xatosi emas.
    const timedOut = () => Date.now() - startedAt.current >= UPLOAD_SERVER_LIMIT_MS * 0.95;
    xhr.onload = () => {
      busy.current = false;
      setProgress(null);
      setForecast(null);
      request.current = null;
      if (xhr.status >= 200 && xhr.status < 300) {
        setMessage({ tone: "success", text: t("uploaded") });
        if (input.current) input.current.value = "";
        router.refresh();
        return;
      }
      if (xhr.status === 408 || (xhr.status >= 500 && timedOut())) {
        setMessage({ tone: "error", text: te("upload.timeout") });
        return;
      }
      let code = "failed";
      try {
        code = (JSON.parse(xhr.responseText) as { error?: string }).error ?? "failed";
      } catch {
        // javob JSON emas
      }
      const known = ["tooLarge", "type", "invalid", "invalidState", "notFound", "uploadFailed", "lengthRequired"] as const;
      const match = known.find((item) => item === code);
      setMessage({ tone: "error", text: match ? te(`upload.${match}`) : code === "signedOut" || code === "rateLimited" ? te(code) : te("failed") });
    };
    xhr.onerror = () => {
      busy.current = false;
      setProgress(null);
      setForecast(null);
      request.current = null;
      setMessage({ tone: "error", text: te(timedOut() ? "upload.timeout" : "upload.network") });
    };
    setProgress(0);
    startedAt.current = Date.now();
    xhr.send(file);
  };

  // Yuklash davomida sahifadan chiqilsa brauzer ogohlantiradi (katta video jimgina bekor bo'lmasin).
  const uploading = progress !== null;
  useEffect(() => {
    if (!uploading) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  return (
    <div className="grid gap-3">
      <label htmlFor={id} className="text-[0.95rem] font-medium">
        {t(kind === "video" ? (hasFile ? "replaceVideo" : "chooseVideo") : hasFile ? "replacePoster" : "choosePoster")}
      </label>
      <p id={`${id}-hint`} className="-mt-2 text-sm text-muted">
        {t(kind === "video" ? "videoHint" : "posterHint")}
      </p>
      <input
        id={id}
        ref={input}
        type="file"
        accept={kind === "video" ? "video/mp4" : "image/jpeg,image/png,image/webp"}
        aria-describedby={`${id}-hint`}
        disabled={progress !== null}
        className="block w-full text-[0.95rem] file:mr-3 file:min-h-11 file:rounded-full file:border file:border-line file:bg-surface file:px-4 file:text-[0.95rem] file:text-ink hover:file:border-muted/60"
      />
      {progress !== null && (
        <div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={t("progress")}>
            <div className="h-full bg-primary transition-[width] duration-200" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-sm text-muted tabular-nums">
            {t("progressValue", { value: progress })}
            {forecast && ` · ${t("remaining", { time: formatTimestamp(Math.ceil(forecast.remainingMs / 1000)) })}`}
          </p>
          {forecast?.exceedsLimit && (
            <p role="status" className="mt-2 rounded-xl border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3 py-2 text-sm">
              {t("slowWarning", { minutes: Math.ceil(forecast.totalMs / 60_000) })}
            </p>
          )}
        </div>
      )}
      {message && <FormMessage tone={message.tone}>{message.text}</FormMessage>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={quietButton} onClick={() => void upload()} disabled={progress !== null || preparing}>
          {progress !== null || preparing ? t("uploading") : t("upload")}
        </button>
        {progress !== null && (
          <button
            type="button"
            className={quietButton}
            onClick={() => {
              request.current?.abort();
              request.current = null;
              busy.current = false;
              setProgress(null);
              setForecast(null);
              setMessage({ tone: "error", text: t("cancelled") });
            }}
          >
            {t("cancel")}
          </button>
        )}
      </div>
    </div>
  );
}

/** Kichik amal formasi (bitta tugma, ixtiyoriy tasdiqlash). */
export function ActionButton({
  action,
  fields,
  label,
  pendingLabel,
  tone = "quiet",
  confirmText,
  disabled = false,
}: {
  action: (previous: ManageState, formData: FormData) => Promise<ManageState>;
  fields: Record<string, string>;
  label: string;
  pendingLabel: string;
  tone?: "primary" | "quiet" | "danger";
  confirmText?: string;
  /** Amal hozir mumkin emas (masalan, e'lon ro'yxati to'liq emas): sababi tugma yonida yoziladi. */
  disabled?: boolean;
}) {
  const errorText = useErrorText();
  const locale = useLocale();
  const [state, formAction, pending] = useActionState<ManageState, FormData>(resilient(action), { attempt: 0 });
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirmText && !window.confirm(confirmText)) event.preventDefault();
      }}
      className="grid gap-2"
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="locale" value={locale} />
      <div>
        <button type="submit" className={tone === "primary" ? primaryButton : tone === "danger" ? dangerButton : quietButton} disabled={pending || disabled}>
          {pending ? pendingLabel : label}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {errorText(state.error)}
        </p>
      )}
    </form>
  );
}

export function LessonStatusButton(props: { id: string; status: "draft" | "published" | "archived"; label: string; pendingLabel: string; tone?: "primary" | "quiet" | "danger"; confirmText?: string; disabled?: boolean }) {
  return <ActionButton action={setLessonStatusAction} fields={{ id: props.id, status: props.status }} label={props.label} pendingLabel={props.pendingLabel} tone={props.tone} confirmText={props.confirmText} disabled={props.disabled} />;
}

export function ConsentButton(props: { id: string; confirmed: boolean; label: string; pendingLabel: string; confirmText?: string }) {
  return (
    <ActionButton action={setLessonConsentAction} fields={{ id: props.id, confirmed: props.confirmed ? "yes" : "no" }} label={props.label} pendingLabel={props.pendingLabel} tone={props.confirmed ? "primary" : "danger"} confirmText={props.confirmText} />
  );
}

export function VersionStatusButton(props: { kind: "map" | "rubric"; id: string; status: "approved" | "retired"; label: string; pendingLabel: string; confirmText: string }) {
  return (
    <ActionButton
      action={setVersionStatusAction}
      fields={{ kind: props.kind, id: props.id, status: props.status }}
      label={props.label}
      pendingLabel={props.pendingLabel}
      tone={props.status === "approved" ? "primary" : "danger"}
      confirmText={props.confirmText}
    />
  );
}

export function CloneVersionButton(props: { kind: "map" | "rubric"; sourceId: string; label: string; pendingLabel: string }) {
  return <ActionButton action={cloneVersionAction} fields={{ kind: props.kind, sourceId: props.sourceId }} label={props.label} pendingLabel={props.pendingLabel} />;
}

/**
 * Versiya tuzilishini JSON sifatida tahrirlash (qoralama) yoki yangi kod bilan yaratish. Brauzerda Zod sxemasi
 * bilan oldindan tekshiriladi (xato yo'li ko'rsatiladi); server va baza yana tekshiradi.
 */
export function VersionJsonForm({ kind, id, title, structure, mode }: { kind: "map" | "rubric"; id?: string; title: string; structure: string; mode: "edit" | "create" }) {
  const t = useTranslations("Observation.manage.versions");
  const errorText = useErrorText();
  const locale = useLocale();
  const [state, action, pending] = useActionState<ManageState, FormData>(resilient(mode === "edit" ? updateDraftVersionAction : createVersionAction), { attempt: 0 });
  const [titleText, setTitleText] = useState(title);
  const [structureText, setStructureText] = useState(structure);
  const [issues, setIssues] = useState<string[]>([]);
  const [validated, setValidated] = useState(false);

  const check = () => {
    const found: string[] = [];
    try {
      const parsed = localizedTextSchema.safeParse(JSON.parse(titleText));
      if (!parsed.success) found.push(...parsed.error.issues.map((issue) => `title.${issue.path.join(".")}: ${issue.message}`));
    } catch {
      found.push(t("titleJson"));
    }
    try {
      const schema = kind === "map" ? mapStructureSchema : rubricStructureSchema;
      const parsed = schema.safeParse(JSON.parse(structureText));
      if (!parsed.success) found.push(...parsed.error.issues.slice(0, 12).map((issue) => `${issue.path.join(".") || "—"}: ${issue.message}`));
    } catch {
      found.push(t("structureJson"));
    }
    setIssues(found);
    setValidated(false);
    return found.length === 0;
  };

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!check()) event.preventDefault();
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="locale" value={locale} />
      {id && <input type="hidden" name="id" value={id} />}
      {state.error && <FormMessage tone="error">{errorText(state.error)}</FormMessage>}
      {state.saved && <SuccessNotice>{t("saved")}</SuccessNotice>}
      {mode === "create" && <TextField id="version-code" name="code" label={t("code")} hint={t("codeHint")} pattern="[a-z][a-z0-9_]{2,40}" maxLength={41} />}
      <div>
        <label htmlFor="version-title" className="text-[0.95rem] font-medium">
          {t("titleLabel")}
        </label>
        <Textarea id="version-title" name="title" rows={3} value={titleText} onChange={(event) => {
            setTitleText(event.target.value);
            setValidated(false);
          }} spellCheck={false} className={`mt-2 font-mono text-sm ${textareaClass}`} />
      </div>
      <div>
        <label htmlFor="version-structure" className="text-[0.95rem] font-medium">
          {t("structureLabel")}
        </label>
        <Textarea
          id="version-structure"
          name="structure"
          rows={24}
          value={structureText}
          onChange={(event) => {
            setStructureText(event.target.value);
            setValidated(false);
          }}
          spellCheck={false}
          className={`mt-2 font-mono text-sm ${textareaClass}`}
        />
      </div>
      <p role="status" className="text-sm text-success">
        {validated && issues.length === 0 ? t("valid") : ""}
      </p>
      {issues.length > 0 && (
        <div role="alert" className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-3 text-sm text-danger">
          <p className="font-medium">{t("issues")}</p>
          <ul className="mt-1 list-disc pl-5 font-mono">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={quietButton} onClick={() => setValidated(check())}>
          {t("validate")}
        </button>
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? t("saving") : mode === "edit" ? t("saveDraft") : t("create")}
        </button>
      </div>
    </form>
  );
}

export function MinorsButton(props: { id: string; visible: boolean; label: string; pendingLabel: string; confirmText: string }) {
  return (
    <ActionButton
      action={setLessonMinorsAction}
      fields={{ id: props.id, visible: props.visible ? "yes" : "no" }}
      label={props.label}
      pendingLabel={props.pendingLabel}
      tone={props.visible ? "danger" : "quiet"}
      confirmText={props.confirmText}
    />
  );
}

/** Versiyani tasdiqlash: ekspert ko'rigi yozuvi majburiy (kim, qachon, xulosa). */
export function VersionApproveForm({ kind, id }: { kind: "map" | "rubric"; id: string }) {
  const t = useTranslations("Observation.manage.versions");
  const errorText = useErrorText();
  const locale = useLocale();
  const [state, action, pending] = useActionState<ManageState, FormData>(resilient(setVersionStatusAction), { attempt: 0 });
  const [review, setReview] = useState("");
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(t("approveConfirm"))) event.preventDefault();
      }}
      className="grid w-full max-w-2xl gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value="approved" />
      <input type="hidden" name="locale" value={locale} />
      <label htmlFor="expert-review" className="text-[0.95rem] font-medium">
        {t("expertReview")}
      </label>
      <p id="expert-review-hint" className="-mt-2 text-sm text-muted">
        {t("expertReviewHint")}
      </p>
      <Textarea
        id="expert-review"
        name="expertReview"
        rows={4}
        minLength={10}
        maxLength={2000}
        required
        value={review}
        onChange={(event) => setReview(event.target.value)}
        aria-describedby="expert-review-hint"
        aria-invalid={state.error === "expertReview" ? true : undefined}
        className={textareaClass}
      />
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {errorText(state.error)}
        </p>
      )}
      <div>
        <button type="submit" className={primaryButton} disabled={pending || review.trim().length < 10}>
          {pending ? t("saving") : t("approve")}
        </button>
      </div>
    </form>
  );
}

/**
 * Yetim fayllar bloki (TD-7, faqat Admin): soni va hajmi, tozalash tugmasi (tasdiqlash bilan) va natija. Natija xabari
 * sahifa yangilanib son 0 ga tushganda ham qoladi (komponent o'z joyida turadi).
 */
export function OrphanCleanupPanel({ count, sizeMb }: { count: number; sizeMb: string }) {
  const t = useTranslations("Observation.manage.orphans");
  const errorText = useErrorText();
  const [state, formAction, pending] = useActionState<ManageState, FormData>(
    resilient((previous: ManageState) => cleanOrphanMediaAction(previous)),
    { attempt: 0 },
  );
  return (
    <div className="mt-3 grid gap-3">
      <p className="text-[0.95rem]">{count === 0 ? t("none") : t("found", { count, size: sizeMb })}</p>
      {count > 0 && (
        <form
          action={formAction}
          onSubmit={(event) => {
            if (!window.confirm(t("confirm", { count }))) event.preventDefault();
          }}
        >
          <button type="submit" className={dangerButton} disabled={pending}>
            {pending ? t("cleaning") : t("clean")}
          </button>
        </form>
      )}
      {state.saved && <SuccessNotice>{state.count ? t("removed", { count: state.count }) : t("removedNone")}</SuccessNotice>}
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {errorText(state.error)}
        </p>
      )}
    </div>
  );
}
