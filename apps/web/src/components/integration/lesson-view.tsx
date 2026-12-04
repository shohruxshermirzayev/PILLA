import { useFormatter, useTranslations } from "next-intl";
import type { IntegrationLesson, LessonVersion } from "@/lib/integration/server";
import { totalMinutes } from "@/lib/integration/shared";
import { sectionTitleClass, StatusBadge, SubjectChips } from "./ui";

/** Rejaning to'liq ko'rinishi (faqat o'qish): muallif — topshirilgan/tasdiqlangan holatda, ko'rib chiquvchi — har doim. */
export function LessonView({ lesson, idPrefix = "il" }: { lesson: IntegrationLesson; idPrefix?: string }) {
  const t = useTranslations("Integration");
  const tv = useTranslations("Integration.view");
  const format = useFormatter();
  const none = <p className="text-muted">{tv("none")}</p>;
  return (
    <div className="grid gap-8">
      <dl className="grid gap-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm font-medium text-muted">{tv("subjects")}</dt>
          <dd className="mt-2">
            <SubjectChips subjects={lesson.subjects} />
          </dd>
        </div>
        <div>
          <dt className="text-sm font-medium text-muted">{tv("topic")}</dt>
          <dd className="mt-2">{lesson.topic || none}</dd>
        </div>
      </dl>

      <section aria-labelledby={`${idPrefix}-objective`}>
        <h2 id={`${idPrefix}-objective`} className={sectionTitleClass}>
          {tv("objective")}
        </h2>
        <div className="mt-3 max-w-[70ch] leading-relaxed whitespace-pre-line">{lesson.objective || none}</div>
      </section>

      <section aria-labelledby={`${idPrefix}-competencies`}>
        <h2 id={`${idPrefix}-competencies`} className={sectionTitleClass}>
          {tv("competencies")}
        </h2>
        {lesson.competencies.length > 0 ? (
          <ul className="mt-3 grid list-disc gap-1 pl-6">
            {lesson.competencies.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        ) : (
          <div className="mt-3">{none}</div>
        )}
      </section>

      <section aria-labelledby={`${idPrefix}-stages`}>
        <h2 id={`${idPrefix}-stages`} className={sectionTitleClass}>
          {tv("stages")}{" "}
          <span className="font-sans text-base font-normal text-muted">({t("form.total", { minutes: totalMinutes(lesson.stages) })})</span>
        </h2>
        {lesson.stages.length > 0 ? (
          <ol className="mt-4 grid gap-4">
            {lesson.stages.map((stage, index) => (
              <li key={index} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold">
                    {index + 1}. {stage.title}
                  </h3>
                  <span className="text-sm text-muted">{tv("minutes", { minutes: stage.minutes })}</span>
                </div>
                {stage.activities && <p className="mt-2 leading-relaxed whitespace-pre-line">{stage.activities}</p>}
                {stage.methods.length > 0 && (
                  <p className="mt-3 text-sm">
                    <span className="font-medium">{tv("methods")}:</span> {stage.methods.map((method) => t(`methods.${method}`)).join(", ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-3">{none}</div>
        )}
      </section>

      <section aria-labelledby={`${idPrefix}-materials`}>
        <h2 id={`${idPrefix}-materials`} className={sectionTitleClass}>
          {tv("materials")}
        </h2>
        {lesson.materials.length > 0 ? (
          <ul className="mt-4 grid gap-3">
            {lesson.materials.map((material, index) => (
              <li key={index} className="rounded-xl border border-line px-4 py-3">
                <p className="font-medium">{material.title}</p>
                {material.url && (
                  <a href={material.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex min-h-11 items-center break-all text-primary underline underline-offset-4">
                    {material.url}
                    <span className="sr-only"> — {tv("openLink")}</span>
                  </a>
                )}
                {material.note && <p className="mt-1 text-muted">{material.note}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3">{none}</div>
        )}
      </section>

      {lesson.submittedAt && (
        <p className="text-sm text-muted">{tv("submittedAt", { date: format.dateTime(new Date(lesson.submittedAt), { dateStyle: "medium", timeStyle: "short" }) })}</p>
      )}
    </div>
  );
}

/** Mutaxassis izohi (qaytarilgan yoki tasdiqlangan reja). */
export function ReviewComment({ lesson }: { lesson: IntegrationLesson }) {
  const tv = useTranslations("Integration.view");
  const format = useFormatter();
  if (!lesson.reviewComment && !lesson.reviewedAt) return null;
  return (
    <figure className="rounded-2xl border border-line bg-surface-2 px-5 py-4">
      <figcaption className="text-sm font-medium text-muted">
        {tv("reviewComment")}
        {lesson.reviewedAt && <> · {tv("reviewedAt", { date: format.dateTime(new Date(lesson.reviewedAt), { dateStyle: "medium", timeStyle: "short" }) })}</>}
      </figcaption>
      {lesson.reviewComment ? (
        <blockquote className="mt-2 leading-relaxed whitespace-pre-line">{lesson.reviewComment}</blockquote>
      ) : (
        <p className="mt-2 text-muted">{tv("noComment")}</p>
      )}
    </figure>
  );
}

/**
 * Versiyalar tarixi: har bir topshirilgan versiya (o'zgarmas nusxa) va unga berilgan qaror, eng yangisi birinchi.
 * Mazmun yopiq bo'limda — ochilganda o'sha versiyaning to'liq ko'rinishi.
 */
export function VersionHistory({ lesson, versions }: { lesson: IntegrationLesson; versions: LessonVersion[] }) {
  const tv = useTranslations("Integration.view");
  const format = useFormatter();
  if (versions.length === 0) return null;
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  return (
    <section aria-labelledby="il-versions">
      <h2 id="il-versions" className={sectionTitleClass}>
        {tv("versionsTitle")}
      </h2>
      <p className="mt-1 text-sm text-muted">{tv("versionsHint")}</p>
      <ol className="mt-4 grid gap-3">
        {versions.map((item) => (
          <li key={item.version} className="rounded-2xl border border-line bg-surface">
            <details>
              <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
                <span className="font-medium">{tv("version", { version: item.version })}</span>
                <span className="text-sm text-muted">{tv("submittedAt", { date: date(item.submittedAt) })}</span>
                <StatusBadge status={item.decision ?? "submitted"} />
              </summary>
              <div className="grid gap-6 border-t border-line px-5 py-4">
                {item.decision && (
                  <figure className="rounded-xl border border-line bg-surface-2 px-4 py-3">
                    <figcaption className="text-sm font-medium text-muted">
                      {tv("reviewComment")}
                      {item.reviewedAt && <> · {tv("reviewedAt", { date: date(item.reviewedAt) })}</>}
                    </figcaption>
                    {item.reviewComment ? <blockquote className="mt-2 leading-relaxed whitespace-pre-line">{item.reviewComment}</blockquote> : <p className="mt-2 text-muted">{tv("noComment")}</p>}
                  </figure>
                )}
                <LessonView
                  idPrefix={`il-v${item.version}`}
                  lesson={{ ...lesson, ...item.content, status: item.decision ?? "submitted", submittedAt: null, reviewedAt: item.reviewedAt, reviewComment: item.reviewComment }}
                />
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
