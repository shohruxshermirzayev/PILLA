import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { LinguisticsNav, openButtonClass, pageClass, titleClass } from "@/components/linguistics/ui";
import { ScriptSwitcher } from "@/components/linguistics/script";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadMistakes, loadSectionCatalog, requireLinguisticsUser } from "@/lib/linguistics/server";
import { sectionTitle } from "@/lib/linguistics/sections";
import { displayPrompt } from "@/lib/linguistics/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.mistakes.title")} — ${t("Common.brand")}` };
}

/** Shaxsiy xatolar daftari: oxirgi javobi noto'g'ri bo'lgan mashqlar; qayta ishlash — bo'limdagi mashqqa havola. */
export default async function LinguisticsMistakesPage({ params }: PageProps<"/[locale]/linguistics/mistakes">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={4} label={t("mistakes.title")} />}>
        <Mistakes params={params} />
      </Suspense>
    </div>
  );
}

async function Mistakes({ params }: { params: PageProps<"/[locale]/linguistics/mistakes">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireLinguisticsUser(requested);
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  const [loaded, catalog] = await Promise.all([loadMistakes(access.session, access.script), loadSectionCatalog(access.session, access.locale)]);
  if (!loaded.ok || !catalog.ok) return <LinguisticsUnavailable />;
  const sections = catalog.value;
  const t = await getTranslations("Linguistics");
  const format = await getFormatter();
  const items = loaded.value;

  return (
    <>
      <LinguisticsNav current="mistakes" canEdit={access.canEdit} />
      <ScriptSwitcher current={access.script} />
      <h1 className={titleClass}>{t("mistakes.title")}</h1>
      <p className="mt-3 max-w-[64ch] leading-relaxed text-muted">{t("mistakes.intro")}</p>
      {items.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line px-5 py-6 text-center text-muted">{t("mistakes.empty")}</p>
      ) : (
        <ul className="mt-8 grid gap-3">
          {items.map((item) => (
            <li key={item.exerciseId} className="card p-5">
              <p className="text-sm text-muted">
                {sectionTitle(sections, item.section)} · {t("mistakes.wrongCount", { count: item.wrongCount })} ·{" "}
                {format.dateTime(new Date(item.answeredAt), { dateStyle: "medium", timeStyle: "short" })}
              </p>
              <p className="mt-2 leading-relaxed whitespace-pre-line">{item.kind ? displayPrompt(item.kind, item.prompt) : item.prompt}</p>
              <Link href={`${item.lectureId ? `/linguistics/lectures/${item.lectureId}` : `/linguistics/${item.section}`}#exercise-${item.exerciseId}`} className={`mt-3 ${openButtonClass}`}>
                {t("mistakes.retry")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
