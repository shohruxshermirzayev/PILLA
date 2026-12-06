import { getFormatter, getTranslations } from "next-intl/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLectureOptions, loadRevisionHistory, loadSectionCatalog, type RevisionKind } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";
import { isUuid } from "@/lib/linguistics/shared";
import { RestoreRevisionButton } from "./revision-restore";

/** Har tur uchun ko'rsatiladigan maydonlar (tartib bilan) va ularning yorlig'i (`Linguistics.*` kaliti). */
const FIELDS: Record<RevisionKind, [string, string][]> = {
  lecture: [
    ["title", "form.title"],
    ["objective", "form.objective"],
    ["body", "form.body"],
    ["section", "form.section"],
    ["position", "form.position"],
    ["code", "history.fields.code"],
    ["source_type", "form.sourceType"],
    ["source_ref", "form.sourceRef"],
  ],
  exercise: [
    ["prompt", "form.prompt"],
    ["kind", "form.kind"],
    ["options", "form.options"],
    ["answer", "history.fields.answer"],
    ["explanation", "form.explanation"],
    ["difficulty", "form.difficulty"],
    ["audience", "form.audience"],
    ["lecture_id", "form.lecture"],
    ["section", "form.section"],
    ["code", "history.fields.code"],
    ["source_type", "form.sourceType"],
    ["source_ref", "form.sourceRef"],
  ],
  essay_task: [
    ["title", "form.title"],
    ["prompt", "essays.form.prompt"],
    ["criteria", "essays.form.criteria"],
    ["min_words", "essays.form.minWords"],
    ["max_words", "essays.form.maxWords"],
    ["lecture_id", "form.lecture"],
    ["section", "form.section"],
  ],
  test: [
    ["title", "testForm.title"],
    ["description", "testForm.description"],
    ["purpose", "testForm.purpose"],
    ["time_limit_minutes", "testForm.timeLimit"],
    ["items", "testForm.items"],
    ["section", "testForm.scope"],
    ["lecture_id", "form.lecture"],
    ["code", "history.fields.code"],
  ],
};

/** Kod saqlanadigan maydonlar: qiymat shu `Linguistics.*` prefiksi ostidagi yorliq bilan ko'rsatiladi (xom kod emas). */
const CODED: Record<string, string> = {
  purpose: "tests.purposes",
  source_type: "exercise.sources",
  kind: "form.kinds",
  audience: "form.audiences",
  difficulty: "exercise.difficulty",
};

function display(value: unknown): { text: string; block: boolean } {
  if (value === null || value === undefined || value === "") return { text: "—", block: false };
  // Variantlar (oddiy matnlar ro'yxati) — raqamlangan qatorlar; murakkab tuzilma JSON ko'rinishida qoladi.
  if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string")) {
    return { text: value.map((item, index) => `${index + 1}. ${item}`).join("\n"), block: true };
  }
  if (typeof value === "string") return { text: value, block: value.includes("\n") || value.length > 80 };
  if (typeof value === "number" || typeof value === "boolean") return { text: String(value), block: false };
  return { text: JSON.stringify(value, null, 2), block: true };
}

/**
 * Tahrirlar tarixi (supabase/migrations/20261208130000_linguistic_revisions.sql): qoralama tahrirlanganda almashtirilgan
 * versiyaning to'liq mazmuni, kim yozgan va almashtirgan, o'sha versiyani ekspert ko'rganmi. Har versiyada keyingisida
 * o'zgargan maydonlar belgilanadi. Qoralamada muharrir istalgan versiyani tiklaydi (`lg_restore_revision`, tasdiq bilan;
 * joriy versiya tarixga tushadi). Testda savollar ro'yxati — mashq matnlari bilan, tartib raqami bilan.
 */
export async function RevisionHistory({
  session,
  locale,
  kind,
  id,
  restoreFrom,
}: {
  session: SupabaseClient;
  locale: string;
  kind: RevisionKind;
  id: string;
  /** Joriy reviziya — kontent qoralama bo'lsa (tiklash mumkin); aks holda `null`. */
  restoreFrom: number | null;
}) {
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const [loaded, catalog] = await Promise.all([loadRevisionHistory(session, kind, id), loadSectionCatalog(session, locale)]);
  const sections = catalog.ok ? catalog.value : [];
  const when = (value: string) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
  const label = (key: string) => t(key as Parameters<typeof t>[0]);
  // Mavzu (lecture_id) — identifikator o'rniga nomi; ro'yxat faqat tarixda mavzu maydoni bo'lsa yuklanadi.
  const needsLectures = loaded.ok && loaded.value.some((entry) => typeof entry.content.lecture_id === "string");
  const lectures = needsLectures ? await loadLectureOptions(session) : null;
  const lectureTitles = new Map(lectures?.ok ? lectures.value.map((lecture) => [lecture.id, lecture.title]) : []);
  // Test savollari (mashq id'lari) — mashq matni bilan; o'qib bo'lmasa — id o'zi.
  const itemIds = loaded.ok ? [...new Set(loaded.value.flatMap((entry) => (Array.isArray(entry.content.items) ? entry.content.items.filter(isUuid) : [])))] : [];
  const prompts = itemIds.length > 0 ? await session.from("lg_exercises").select("id, prompt").in("id", itemIds) : null;
  const promptOf = new Map(((prompts?.data ?? []) as { id: string; prompt: string }[]).map((row) => [String(row.id), String(row.prompt ?? "")]));
  const show = (key: string, value: unknown) => {
    if (key === "lecture_id" && typeof value === "string") return { text: lectureTitles.get(value) ?? t("history.unknown"), block: false };
    if (key === "section" && typeof value === "string") return { text: sectionTitle(sections, value), block: false };
    if (key === "items" && Array.isArray(value)) {
      if (value.length === 0) return { text: "—", block: false };
      return { text: value.map((item, index) => `${index + 1}. ${promptOf.get(String(item)) ?? String(item)}`).join("\n"), block: true };
    }
    const prefix = CODED[key];
    if (prefix && (typeof value === "string" || typeof value === "number")) {
      const code = `${prefix}.${value}`;
      if (t.has(code as Parameters<typeof t>[0])) return { text: label(code), block: false };
    }
    return display(value);
  };
  const headingId = `lg-history-${id}`;

  return (
    <section aria-labelledby={headingId} className="rounded-xl border border-line bg-surface px-4 py-4">
      <h2 id={headingId} className="font-medium">
        {t("history.title")}
      </h2>
      <p className="mt-1 text-sm text-muted">{t("history.intro")}</p>
      {!loaded.ok ? (
        <p role="alert" className="mt-3 text-[0.95rem] text-danger">
          {t("history.unavailable")}
        </p>
      ) : loaded.value.length === 0 ? (
        <p className="mt-3 text-[0.95rem]">{t("history.empty")}</p>
      ) : (
        <ol className="mt-3 grid gap-2">
          {loaded.value.map((entry) => {
            const changed = new Set(entry.changed);
            const changedLabels = FIELDS[kind].filter(([key]) => changed.has(key)).map(([, key]) => label(key));
            return (
              <li key={entry.revision}>
                <details className="rounded-lg border border-line px-3 py-2" data-testid="revision">
                  <summary className="cursor-pointer py-1 text-[0.95rem]">
                    <span className="font-medium">{t("history.version", { revision: entry.revision })}</span>{" "}
                    <span className="text-muted">{t("history.editedBy", { name: entry.editedBy ?? t("history.unknown"), date: when(entry.editedAt) })}</span>
                  </summary>
                  <div className="mt-2 grid gap-1 text-sm text-muted">
                    <p>
                      {entry.expertReviewedAt
                        ? t("history.expertReviewed", { name: entry.expertName ?? t("history.unknown"), date: when(entry.expertReviewedAt) })
                        : t("history.expertNot")}
                    </p>
                    <p>{t("history.replacedBy", { name: entry.replacedBy ?? t("history.unknown"), date: when(entry.replacedAt) })}</p>
                    {changedLabels.length > 0 && <p>{t("history.changed", { fields: changedLabels.join(", ") })}</p>}
                  </div>
                  {restoreFrom !== null && (
                    <div className="mt-3">
                      <RestoreRevisionButton locale={locale} kind={kind} id={id} revision={entry.revision} current={restoreFrom} />
                    </div>
                  )}
                  <dl className="mt-3 grid gap-3">
                    {FIELDS[kind].map(([key, labelKey]) => {
                      const value = show(key, entry.content[key]);
                      return (
                        <div key={key} className={changed.has(key) ? "border-l-2 border-firuza pl-3" : "pl-3.5"}>
                          <dt className="text-sm font-medium">
                            {label(labelKey)}
                            {changed.has(key) && <span className="ml-2 text-xs font-normal text-muted">({t("history.changedMark")})</span>}
                          </dt>
                          <dd className={`mt-0.5 min-w-0 break-words text-[0.95rem] ${value.block ? "whitespace-pre-wrap" : ""}`}>{value.text}</dd>
                        </div>
                      );
                    })}
                  </dl>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
