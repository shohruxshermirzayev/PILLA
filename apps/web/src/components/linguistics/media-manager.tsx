"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useRef, useState } from "react";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { cleanAlt, formatBytes, isImageMime, MEDIA_ACCEPT, MEDIA_LIMITS, type MediaItem, maxMediaBytes, mediaMimeForFileName, mediaUrl } from "@/lib/linguistics/media-shared";
import { mediaTypeLabel } from "./lecture-media";
import { primaryButton, smallButton } from "./ui";

type Problem = { tone: "error" | "success"; text: string } | null;
const KNOWN = ["notFound", "notDraft", "limit", "type", "size", "name", "alt", "rateLimited", "invalid", "failed", "signedOut", "cancelled"] as const;
type ErrorKey = (typeof KNOWN)[number];
const isErrorKey = (code: unknown): code is ErrorKey => typeof code === "string" && (KNOWN as readonly string[]).includes(code);

/**
 * Muharrir uchun mavzu materiallari: rasm yoki fayl yuklash (rasm tavsifi majburiy), tavsif va nomni tahrirlash, o'chirish.
 * Faqat qoralama mavzuda o'zgartiriladi (bazada ham tekshiriladi); chop etilgan yoki ko'rikdagi mavzuda ro'yxat faqat o'qiladi.
 */
export function MediaManager({ lectureId, items, editable, locale }: { lectureId: string; items: MediaItem[]; editable: boolean; locale: string }) {
  const t = useTranslations("Linguistics.media");
  const router = useRouter();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Problem>(null);
  const isImage = selected ? isImageMime(mediaMimeForFileName(selected.name) ?? selected.type) : false;

  const say = (next: Problem) => {
    setMessage(next);
    requestAnimationFrame(() => messageRef.current?.focus());
  };
  const errorText = (code: unknown) => t(`errors.${isErrorKey(code) ? code : "failed"}`);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const mime = mediaMimeForFileName(selected.name);
    if (!mime) return say({ tone: "error", text: t("errors.type") });
    if (selected.size > maxMediaBytes(mime)) return say({ tone: "error", text: t("errors.size") });
    const description = cleanAlt(alt);
    if (isImageMime(mime) && !description) return say({ tone: "error", text: t("errors.alt") });
    setBusy(true);
    try {
      const response = await fetch(`/api/linguistics/lectures/${lectureId}/media`, {
        method: "POST",
        headers: { "Content-Type": mime, "x-file-name": encodeURIComponent(selected.name), "x-alt": encodeURIComponent(description) },
        body: selected,
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) return say({ tone: "error", text: errorText(body.error) });
      setSelected(null);
      setAlt("");
      if (fileRef.current) fileRef.current.value = "";
      say({ tone: "success", text: t("uploaded") });
      router.refresh();
    } catch {
      say({ tone: "error", text: t("errors.failed") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-4">
      <div>
        <h2 id={`${id}-title`} className="font-serif text-xl font-medium">
          {t("manageTitle")}
        </h2>
        <p className="mt-1 text-[0.95rem] text-muted">{editable ? t("manageIntro") : t("readOnly")}</p>
      </div>
      {message && (
        <FormMessage tone={message.tone} focusRef={messageRef}>
          {message.text}
        </FormMessage>
      )}
      {items.length === 0 ? (
        <p className="text-[0.95rem] text-muted">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3" aria-label={t("listLabel")}>
          {items.map((item) => (
            <MediaRow key={`${item.id}:${item.fileName}:${item.alt}`} item={item} editable={editable} locale={locale} onMessage={say} errorText={errorText} />
          ))}
        </ul>
      )}
      {editable && items.length < MEDIA_LIMITS.perLecture && (
        <form onSubmit={upload} noValidate className="grid gap-4 rounded-2xl border border-dashed border-line p-4 sm:p-5">
          <div>
            <label htmlFor={`${id}-file`} className="text-[0.95rem] font-medium">
              {t("file")}
            </label>
            <p id={`${id}-file-hint`} className="mt-1 text-sm text-muted">
              {t("fileHint")}
            </p>
            {/* Brauzerning o'z tugmasi matni tarjima qilinmaydi — haqiqiy input ko'rinmas, lekin klaviatura bilan tanlanadi;
                ko'rinadigan tugma uning fokusini ko'rsatadi. */}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input
                ref={fileRef}
                id={`${id}-file`}
                type="file"
                accept={MEDIA_ACCEPT}
                aria-describedby={`${id}-file-hint ${id}-file-chosen`}
                onChange={(event) => setSelected(event.currentTarget.files?.[0] ?? null)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                onClick={() => fileRef.current?.click()}
                className="btn btn-secondary cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
              >
                {t("choose")}
              </span>
              <span id={`${id}-file-chosen`} className="min-w-0 text-[0.95rem] break-words text-muted">
                {selected ? selected.name : t("noFile")}
              </span>
            </div>
          </div>
          <div>
            <label htmlFor={`${id}-alt`} className="text-[0.95rem] font-medium">
              {t("alt")}
              {isImage && <span className="text-muted"> ({t("required")})</span>}
            </label>
            <p id={`${id}-alt-hint`} className="mt-1 text-sm text-muted">
              {t("altHint")}
            </p>
            <input
              id={`${id}-alt`}
              value={alt}
              onChange={(event) => setAlt(event.currentTarget.value)}
              maxLength={MEDIA_LIMITS.alt}
              aria-required={isImage}
              aria-describedby={`${id}-alt-hint`}
              className={`${inputClass} mt-2 h-12`}
            />
          </div>
          <div>
            <button type="submit" disabled={!selected || busy} aria-busy={busy} className={primaryButton}>
              {busy ? t("uploading") : t("upload")}
            </button>
          </div>
        </form>
      )}
      {editable && items.length >= MEDIA_LIMITS.perLecture && <p className="text-[0.95rem] text-muted">{t("errors.limit")}</p>}
    </section>
  );
}

function MediaRow({
  item,
  editable,
  locale,
  onMessage,
  errorText,
}: {
  item: MediaItem;
  editable: boolean;
  locale: string;
  onMessage: (message: Problem) => void;
  errorText: (code: unknown) => string;
}) {
  const t = useTranslations("Linguistics.media");
  const router = useRouter();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.fileName);
  const [alt, setAlt] = useState(item.alt);
  const [busy, setBusy] = useState(false);
  const image = isImageMime(item.mime);

  async function send(method: "PATCH" | "DELETE", body?: unknown): Promise<boolean> {
    setBusy(true);
    try {
      const response = await fetch(`/api/linguistics/media/${item.id}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        onMessage({ tone: "error", text: errorText(result.error) });
        return false;
      }
      return true;
    } catch {
      onMessage({ tone: "error", text: errorText("failed") });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return onMessage({ tone: "error", text: t("errors.name") });
    if (image && !cleanAlt(alt)) return onMessage({ tone: "error", text: t("errors.alt") });
    if (await send("PATCH", { name, alt })) {
      setEditing(false);
      onMessage({ tone: "success", text: t("saved") });
      router.refresh();
    }
  }

  async function remove() {
    if (!window.confirm(t("deleteConfirm", { name: item.fileName }))) return;
    if (await send("DELETE")) {
      onMessage({ tone: "success", text: t("deleted") });
      router.refresh();
    }
  }

  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 rounded-2xl border border-line p-3 sm:grid-cols-[6rem_minmax(0,1fr)] sm:p-4">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(item.id)} alt="" className="aspect-[4/3] w-full rounded-lg border border-line bg-surface object-cover" />
      ) : (
        <span aria-hidden="true" className="grid aspect-[4/3] w-full place-items-center rounded-lg border border-line bg-surface-2 text-sm font-semibold text-muted">
          {mediaTypeLabel(item.mime)}
        </span>
      )}
      <div className="min-w-0">
        {editing ? (
          <form onSubmit={save} noValidate className="grid gap-3">
            <div>
              <label htmlFor={`${id}-name`} className="text-sm font-medium">
                {t("name")}
              </label>
              <input id={`${id}-name`} value={name} onChange={(event) => setName(event.currentTarget.value)} maxLength={MEDIA_LIMITS.name} aria-required className={`${inputClass} mt-1 h-11`} />
            </div>
            <div>
              <label htmlFor={`${id}-alt`} className="text-sm font-medium">
                {t("alt")}
              </label>
              <input id={`${id}-alt`} value={alt} onChange={(event) => setAlt(event.currentTarget.value)} maxLength={MEDIA_LIMITS.alt} aria-required={image} className={`${inputClass} mt-1 h-11`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className={smallButton}>
                {t("save")}
              </button>
              <button
                type="button"
                className={smallButton}
                onClick={() => {
                  setName(item.fileName);
                  setAlt(item.alt);
                  setEditing(false);
                }}
              >
                {t("cancel")}
              </button>
            </div>
          </form>
        ) : (
          <>
            <a href={mediaUrl(item.id, !image && item.mime !== "application/pdf")} target="_blank" rel="noopener" className="font-medium break-words text-primary underline-offset-4 hover:underline">
              {item.fileName}
            </a>
            <p className="mt-0.5 text-sm text-muted">
              {mediaTypeLabel(item.mime)} · {formatBytes(item.size, locale)}
            </p>
            {item.alt ? <p className="mt-1 text-[0.95rem] break-words">{item.alt}</p> : image ? <p className="mt-1 text-[0.95rem] text-danger">{t("altMissing")}</p> : null}
            {editable && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={smallButton} onClick={() => setEditing(true)}>
                  {t("edit")}
                  <span className="sr-only">: {item.fileName}</span>
                </button>
                <button type="button" disabled={busy} className={smallButton} onClick={remove}>
                  {t("delete")}
                  <span className="sr-only">: {item.fileName}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}
