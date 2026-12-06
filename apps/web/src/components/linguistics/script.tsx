import { getLocale, getTranslations } from "next-intl/server";
import { setScriptAction } from "@/app/[locale]/(app)/linguistics/actions";
import { markVariantReviewedAction } from "@/app/[locale]/(app)/linguistics/manage/scripts/actions";
import { Link } from "@/i18n/navigation";
import type { ContentOrigin } from "@/lib/linguistics/server";
import { LATN2027, SCRIPTS, type Script } from "@/lib/linguistics/scripts";

/**
 * L moduli: o'quv yozuvi tanlovi va maqomi. Tanlov kontentni almashtiradi (har bir yozuv — alohida o'quv
 * materiallari), interfeys tilini emas.
 */
export async function ScriptSwitcher({ current }: { current: Script }) {
  const t = await getTranslations("Linguistics.script");
  const locale = await getLocale();
  return (
    <section aria-labelledby="lg-script" className="mb-8 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <form action={setScriptAction} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input type="hidden" name="locale" value={locale} />
        <h2 id="lg-script" className="text-sm font-medium text-muted">
          {t("label")}
        </h2>
        <div role="group" aria-labelledby="lg-script" className="flex flex-wrap gap-2">
          {SCRIPTS.map((script) => (
            <button
              key={script}
              type="submit"
              name="script"
              value={script}
              aria-pressed={script === current}
              className={`btn btn-quiet cursor-pointer ${script === current ? "border-primary bg-surface-2 font-semibold text-ink" : "bg-surface"}`}
            >
              {t(`name.${script}`)}
            </button>
          ))}
        </div>
      </form>
      <ScriptStatus script={current} />
    </section>
  );
}

/** Tanlangan yozuv maqomi: yangi lotin alifbosi — qonun sanalari va rasmiy imlo qoidalari hali e'lon qilinmagani. */
export async function ScriptStatus({ script }: { script: Script }) {
  if (script === "latn") return null;
  const t = await getTranslations("Linguistics.script");
  if (script === "cyrl") return <p className="mt-3 text-sm leading-relaxed text-muted">{t("status.cyrl")}</p>;
  return (
    <p className="mt-3 text-sm leading-relaxed text-muted" data-testid="latn2027-status">
      {t("status.latn2027", { signed: LATN2027.signed, inForce: LATN2027.inForce })}
    </p>
  );
}

/** Kichik belgi: kontent qaysi yozuvda (boshqaruv ro'yxatlari va muharrir). */
export async function ScriptBadge({ script }: { script: Script }) {
  const t = await getTranslations("Linguistics.script");
  return <span className="inline-flex items-center rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-muted">{t(`name.${script}`)}</span>;
}

/** Avtomatik o'girilgan kontent — talaba va muharrirga ochiq aytiladi. */
export async function OriginNote({ origin }: { origin: ContentOrigin }) {
  if (origin !== "auto") return null;
  const t = await getTranslations("Linguistics.script");
  return <p className="mt-3 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm leading-relaxed text-muted">{t("autoNote")}</p>;
}

/** Boshqaruv: yozuv bo'yicha ro'yxat (havola — `?script=`). */
export async function ManageScriptTabs({ current, href }: { current: Script; href: "/linguistics/manage" | "/linguistics/manage/scripts" }) {
  const t = await getTranslations("Linguistics.script");
  return (
    <nav aria-label={t("manageTabs")} className="mt-6 flex flex-wrap gap-2">
      {SCRIPTS.map((script) => (
        <Link
          key={script}
          href={{ pathname: href, query: { script } }}
          aria-current={script === current ? "page" : undefined}
          className={`btn btn-quiet ${script === current ? "border-primary bg-surface-2 font-semibold text-ink" : "bg-surface"}`}
        >
          {t(`name.${script}`)}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Muharrir: kontent yozuvi, avtomatik qoralama ogohlantirishi va «mutaxassis moslashtirdi» belgisi, lotin asl nusxa
 * havolasi. Yangi qatorda faqat yozuv ko'rsatiladi (forma `?script=` bilan ochiladi).
 */
export async function EditorScriptInfo({
  script,
  origin,
  variantOf,
  kind,
  id,
}: {
  script: Script;
  origin: ContentOrigin;
  variantOf: string | null;
  kind: "lecture" | "exercise" | "test" | "essay_task";
  id: string | null;
}) {
  const t = await getTranslations("Linguistics.script");
  const locale = await getLocale();
  const path = { lecture: "lectures", exercise: "exercises", test: "tests", essay_task: "essays" }[kind];
  return (
    <div className="grid gap-3" data-testid="editor-script">
      <p className="flex flex-wrap items-center gap-3 text-sm text-muted">
        {t("editorScript", { script: t(`name.${script}`) })}
        {variantOf && (
          <Link href={`/linguistics/manage/${path}/${variantOf}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {t("variantOf")}
          </Link>
        )}
      </p>
      <ScriptStatus script={script} />
      {origin === "auto" && id && (
        <div className="rounded-xl border border-line bg-surface-2 px-4 py-3">
          <p className="text-sm leading-relaxed text-muted">{t("autoNote")}</p>
          <form action={markVariantReviewedAction} className="mt-3 flex flex-col items-start gap-2">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="back" value={`/linguistics/manage/${path}/${id}`} />
            <button type="submit" className="btn btn-quiet cursor-pointer bg-surface">
              {t("markReviewed")}
            </button>
            <span className="text-xs text-muted">{t("markReviewedHint")}</span>
          </form>
        </div>
      )}
    </div>
  );
}
