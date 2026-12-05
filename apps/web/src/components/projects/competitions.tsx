import { useFormatter, useTranslations } from "next-intl";
import { ChoiceGroup, TextArea, TextInput } from "@/components/projects/forms";
import type { Competition, Evaluation, ProjectVersion } from "@/lib/projects/server";
import { KINDS, LIMITS } from "@/lib/projects/shared";
import { Paragraphs } from "./ui";

/** Tanlov va baholash bo'limlarining umumiy qismlari (server komponentlari; hook — next-intl'ning server varianti). */

/** Sana (YYYY-MM-DD) — kalendar kuni sifatida (vaqt mintaqasi siljitmaydi). */
function useDay() {
  const format = useFormatter();
  return (value: string) => format.dateTime(new Date(`${value}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
}

/** Qabul muddati va ruxsat etilgan yo'nalishlar. */
export function CompetitionMeta({ competition }: { competition: Competition }) {
  const t = useTranslations("Projects");
  const day = useDay();
  const { startsOn, endsOn } = competition;
  const period =
    startsOn && endsOn
      ? t("competitions.period", { start: day(startsOn), end: day(endsOn) })
      : startsOn
        ? t("competitions.from", { date: day(startsOn) })
        : endsOn
          ? t("competitions.until", { date: day(endsOn) })
          : t("competitions.noPeriod");
  const kinds = competition.kinds.length > 0 ? competition.kinds.map((kind) => t(`kinds.${kind}`)).join(", ") : t("competitions.allKinds");
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted">{t("competitions.periodLabel")}</dt>
      <dd className="break-words">{period}</dd>
      <dt className="text-muted">{t("competitions.kindsLabel")}</dt>
      <dd className="break-words">{kinds}</dd>
    </dl>
  );
}

/** Tanlov formasi maydonlari (yaratish va tahrirlash; `ActionForm` ichida). */
export function CompetitionFields({ values }: { values?: Competition }) {
  const t = useTranslations("Projects");
  return (
    <>
      <TextInput name="title" label={t("competitions.form.title")} hint={t("competitions.form.titleHint")} maxLength={LIMITS.competitionTitle.max} defaultValue={values?.title} required />
      <TextArea name="description" label={t("competitions.form.description")} hint={t("competitions.form.descriptionHint")} maxLength={LIMITS.competitionDescription} rows={5} defaultValue={values?.description} />
      <ChoiceGroup
        name="kinds"
        multiple
        legend={t("competitions.form.kinds")}
        hint={t("competitions.form.kindsHint")}
        options={KINDS.map((kind) => ({ value: kind, label: t(`kinds.${kind}`) }))}
        defaultValues={values?.kinds ?? []}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput type="date" name="startsOn" label={t("competitions.form.startsOn")} defaultValue={values?.startsOn ?? undefined} />
        <TextInput type="date" name="endsOn" label={t("competitions.form.endsOn")} defaultValue={values?.endsOn ?? undefined} />
      </div>
    </>
  );
}

/**
 * Baholash va himoya xulosalari tarixi. Baholovchi ismi ko'rsatilmaydi (profil boshqalarga yopiq): «Ekspert yoki Admin»,
 * o'zi yozgan bo'lsa — «Siz».
 */
export function EvaluationList({ evaluations, versions, userId }: { evaluations: Evaluation[]; versions: ProjectVersion[]; userId: string }) {
  const t = useTranslations("Projects.evaluation");
  const format = useFormatter();
  const day = useDay();
  const numbers = new Map(versions.map((version) => [version.id, version.versionNo]));
  if (evaluations.length === 0) return <p className="text-muted">{t("empty")}</p>;
  return (
    <ol className="grid gap-3">
      {evaluations.map((evaluation) => (
        <li key={evaluation.id} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">{t(`outcomes.${evaluation.outcome}`)}</p>
            <span className="text-sm text-muted">{t("versionLabel", { number: numbers.get(evaluation.versionId) ?? "?" })}</span>
          </div>
          <p className="mt-1 text-sm text-muted">
            {evaluation.reviewerId === userId ? t("byYou") : t("byStaff")} · {format.dateTime(new Date(evaluation.createdAt), { dateStyle: "medium", timeStyle: "short" })}
            {evaluation.defendedOn && ` · ${t("defendedOnValue", { date: day(evaluation.defendedOn) })}`}
          </p>
          <Paragraphs text={evaluation.comment} className="mt-2" />
        </li>
      ))}
    </ol>
  );
}
