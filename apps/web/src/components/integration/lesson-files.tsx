"use client";

import { useFormatter, useTranslations } from "next-intl";
import { type ChangeEvent, useId, useRef, useState } from "react";
import { FormMessage } from "@/components/forms/fields";
import { useRouter } from "@/i18n/navigation";
import { FILE_ACCEPT, FILE_LIMITS, fileUrl, INLINE_MIMES, type LessonFile, mimeForFileName } from "@/lib/integration/files";

const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
const link = "inline-flex min-h-11 items-center underline-offset-4 hover:underline";

type UploadError = "type" | "tooLarge" | "denied" | "duplicate" | "quota" | "fileName" | "failed";
const KNOWN: ReadonlySet<string> = new Set(["type", "tooLarge", "denied", "duplicate", "quota", "fileName"]);

/** Fayl turi: foydalanuvchiga tushunarli qisqa nom (PDF, Word, …). */
function kindOf(mime: string): "pdf" | "word" | "slides" | "sheet" | "image" | "video" | "other" {
  if (mime === "application/pdf") return "pdf";
  if (mime.endsWith("wordprocessingml.document")) return "word";
  if (mime.endsWith("presentationml.presentation")) return "slides";
  if (mime.endsWith("spreadsheetml.sheet")) return "sheet";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "other";
}

/** Brauzer `fetch` yuklash jarayonini bermaydi — foiz uchun XMLHttpRequest. */
function send(url: string, file: File, mime: string, onProgress: (percent: number) => void): Promise<{ status: number; error?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => {
      let error: string | undefined;
      try {
        error = (JSON.parse(xhr.responseText) as { error?: string }).error;
      } catch {
        error = undefined;
      }
      resolve({ status: xhr.status, error });
    };
    xhr.onerror = () => resolve({ status: 0 });
    xhr.onabort = () => resolve({ status: 0 });
    xhr.send(file);
  });
}

/**
 * Dars rejasining fayllari: ro'yxat (nom, tur, hajm), ochish, yuklab olish; muallif tahrirlay oladigan holatda —
 * kompyuter yoki telefondan (fayl, galereya) yuklash va olib tashlash. Havola orqali materiallar formada qoladi.
 */
export function LessonFiles({ lessonId, files, editable }: { lessonId: string; files: LessonFile[]; editable: boolean }) {
  const t = useTranslations("Integration.files");
  const format = useFormatter();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState<{ name: string; percent: number } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<UploadError | null>(null);
  const [notice, setNotice] = useState<"uploaded" | "removed" | null>(null);
  const full = files.length >= FILE_LIMITS.maxFiles;

  const size = (bytes: number) =>
    bytes >= 1024 * 1024 ? t("sizeMb", { size: format.number(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) }) : t("sizeKb", { size: format.number(Math.max(1, Math.round(bytes / 1024))) });

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (chosen.length === 0) return;
    setError(null);
    setNotice(null);
    let uploaded = 0;
    for (const file of chosen.slice(0, Math.max(0, FILE_LIMITS.maxFiles - files.length))) {
      const mime = mimeForFileName(file.name);
      if (!mime || file.size <= 0) {
        setError("type");
        continue;
      }
      if (file.size > FILE_LIMITS.maxBytes) {
        setError("tooLarge");
        continue;
      }
      setBusy({ name: file.name, percent: 0 });
      const result = await send(`/api/integration/${lessonId}/files`, file, mime, (percent) => setBusy({ name: file.name, percent }));
      if (result.status >= 200 && result.status < 300) uploaded += 1;
      else setError(result.error && KNOWN.has(result.error) ? (result.error as UploadError) : "failed");
    }
    if (chosen.length > FILE_LIMITS.maxFiles - files.length) setError("quota");
    setBusy(null);
    if (uploaded > 0) {
      setNotice("uploaded");
      router.refresh();
    }
  }

  async function remove(file: LessonFile) {
    if (!window.confirm(t("confirmRemove", { name: file.name }))) return;
    setError(null);
    setNotice(null);
    setRemoving(file.id);
    try {
      const response = await fetch(fileUrl(file.id), { method: "DELETE" });
      if (response.ok) {
        setNotice("removed");
        router.refresh();
      } else setError(response.status === 409 ? "denied" : "failed");
    } catch {
      setError("failed");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-4">
      <div>
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {editable ? t("hint", { count: FILE_LIMITS.maxFiles }) : t("readonlyHint")}
        </p>
      </div>

      {error && <FormMessage tone="error">{t(`errors.${error}`)}</FormMessage>}
      {notice && <FormMessage tone="success">{t(notice)}</FormMessage>}

      {files.length === 0 ? (
        <p className="text-muted">{t("empty")}</p>
      ) : (
        <ul className="grid gap-2">
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-line px-4 py-3">
              <div className="min-w-0">
                <p className="break-all font-medium">{file.name}</p>
                <p className="text-sm text-muted">
                  {t(`kinds.${kindOf(file.mime)}`)} · {size(file.size)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4">
                {INLINE_MIMES.has(file.mime) && (
                  <a href={fileUrl(file.id, "inline")} target="_blank" rel="noopener" className={link}>
                    {t("open")}
                  </a>
                )}
                <a href={fileUrl(file.id)} download className={link}>
                  {t("download")}
                </a>
                {editable && (
                  <button type="button" onClick={() => remove(file)} disabled={removing === file.id || Boolean(busy)} className={`${link} text-danger disabled:opacity-60`}>
                    {removing === file.id ? t("removing") : t("remove")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {busy && (
        <div role="status" className="grid gap-2">
          <p className="text-[0.95rem]">{t("uploading", { name: busy.name, percent: busy.percent })}</p>
          <progress max={100} value={busy.percent} className="h-2 w-full" aria-label={t("progress")} />
        </div>
      )}

      {editable && (
        <div>
          {/* `accept` — kompyuterda fayl oynasi, telefonda fayl yoki galereya (rasm, video). */}
          <input ref={input} id={id} type="file" multiple accept={FILE_ACCEPT} onChange={upload} tabIndex={-1} aria-hidden="true" className="hidden" />
          <button type="button" onClick={() => input.current?.click()} disabled={Boolean(busy) || full} aria-describedby={`${id}-hint`} className={quiet}>
            {full ? t("full") : t("choose")}
          </button>
          <p className="mt-2 text-sm text-muted">{t("formats")}</p>
        </div>
      )}
    </section>
  );
}
