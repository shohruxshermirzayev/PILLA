import { useFormatter, useTranslations } from "next-intl";
import type { IntegrationLesson } from "@/lib/integration/server";
import { totalMinutes } from "@/lib/integration/shared";
import { sectionTitleClass, SubjectChips } from "./ui";

/** Rejaning to'liq ko'rinishi (faqat o'qish): muallif — topshirilgan/tasdiqlangan holatda, ko'rib chiquvchi — har doim. */
export function LessonView({ lesson }: { lesson: IntegrationLesson }) {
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

      <section aria-labelledby="il-objective">
        <h2 id="il-objective" className={sectionTitleClass}>
          {tv("objective")}
        </h2>
        <div className="mt-3 max-w-[70ch] leading-relaxed whitespace-pre-line">{lesson.objective || none}</div>
      </section>

      <section aria-labelledby="il-competencies">
        <h2 id="il-competencies" className={sectionTitleClass}>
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

      <section aria-labelledby="il-stages">
        <h2 id="il-stages" className={sectionTitleClass}>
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

      <section aria-labelledby="il-materials">
        <h2 id="il-materials" className={sectionTitleClass}>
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
      {lesson.reviewComment && <blockquote className="mt-2 leading-relaxed whitespace-pre-line">{lesson.reviewComment}</blockquote>}
    </figure>
  );
}
