import { getFormatter, getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/projects/forms";
import { Panel, Paragraphs } from "@/components/projects/ui";
import type { HistoryEntry, ProjectFile, ProjectVersion } from "@/lib/projects/server";
import { formatBytes, HISTORY_EVENTS } from "@/lib/projects/shared";
import { removeFileAction } from "@/app/[locale]/(app)/projects/actions";

/** Ish maydoni va moderatsiya sahifasida umumiy bo'limlar (server komponentlari). */

const linkClass = "inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline";

export async function FileList({ files, locale, removable }: { files: ProjectFile[]; locale: string; removable: boolean }) {
  const t = await getTranslations("Projects.files");
  if (files.length === 0) return <p className="text-muted">{t("empty")}</p>;
  return (
    <ul className="grid gap-2">
      {files.map((file) => (
        <li key={file.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-line px-4 py-2">
          <div className="min-w-0">
            <p className="font-medium break-all">{file.name}</p>
            <p className="text-sm text-muted">{formatBytes(file.size, locale)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {/* Oddiy havola: fayl server orqali (huquq bazada tekshiriladi) yuklab olinadi. */}
            <a href={`/api/projects/files/${file.id}`} aria-label={t("downloadLabel", { name: file.name })} className={linkClass} download>
              {t("download")}
            </a>
            {removable && (
              <ActionForm
                action={removeFileAction}
                hidden={{ fileId: file.id }}
                label={t("remove")}
                ariaLabel={t("removeLabel", { name: file.name })}
                confirm={t("removeConfirm")}
                tone="danger"
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export async function VersionList({ versions, locale }: { versions: ProjectVersion[]; locale: string }) {
  const t = await getTranslations("Projects");
  const format = await getFormatter();
  return (
    <Panel id="pj-versions" title={t("versions.title")}>
      {versions.length === 0 ? (
        <p className="text-muted">{t("versions.empty")}</p>
      ) : (
        <ol className="grid gap-4">
          {versions.map((version) => (
            <li key={version.id} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">{t("versions.version", { number: version.versionNo })}</h3>
                <span className="text-sm">{t(`decisions.${version.decision}`)}</span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {t("versions.submittedAt", { date: format.dateTime(new Date(version.submittedAt), { dateStyle: "medium", timeStyle: "short" }) })}
                {version.decidedAt && ` · ${t("versions.decidedAt", { date: format.dateTime(new Date(version.decidedAt), { dateStyle: "medium", timeStyle: "short" }) })}`}
              </p>
              {version.decisionNote && (
                <div className="mt-3 rounded-lg border-l-4 border-[var(--warning)] bg-surface-2 px-4 py-3">
                  <p className="text-sm font-medium">{t("versions.adminNote")}</p>
                  <Paragraphs text={version.decisionNote} className="mt-1" />
                </div>
              )}
              {version.changeNote && (
                <div className="mt-3">
                  <p className="text-sm font-medium">{t("versions.changeNote")}</p>
                  <Paragraphs text={version.changeNote} className="mt-1 text-muted" />
                </div>
              )}
              {version.files.length > 0 && (
                <details className="mt-3">
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">
                    {t("versions.files")} ({version.files.length})
                  </summary>
                  <FileList files={version.files} locale={locale} removable={false} />
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export async function HistoryList({ history }: { history: HistoryEntry[] }) {
  const t = await getTranslations("Projects.history");
  const format = await getFormatter();
  const known = new Set<string>(HISTORY_EVENTS);
  return (
    <Panel id="pj-history" title={t("title")}>
      {history.length === 0 ? (
        <p className="text-muted">{t("empty")}</p>
      ) : (
        <ol className="grid gap-2">
          {history.map((entry) => {
            const actor = entry.actorKind === "author" ? entry.actorName : entry.actorKind === "staff" ? (entry.actorName ?? t("staff")) : t("system");
            const fileName = typeof entry.details.name === "string" ? entry.details.name : null;
            return (
              <li key={entry.id} className="grid gap-0.5 border-b border-line pb-2 last:border-b-0 sm:grid-cols-[11rem_1fr] sm:gap-4">
                <time dateTime={entry.createdAt} className="text-sm text-muted">
                  {format.dateTime(new Date(entry.createdAt), { dateStyle: "medium", timeStyle: "short" })}
                </time>
                <p className="break-words">
                  {t(`events.${known.has(entry.event) ? (entry.event as (typeof HISTORY_EVENTS)[number]) : "other"}`)}
                  {fileName && <span className="text-muted"> — {fileName}</span>}
                  {actor && <span className="text-muted"> · {actor}</span>}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
