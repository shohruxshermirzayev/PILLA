import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageGallery } from "@/components/portfolio/page-gallery";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { publishedAchievements } from "@/lib/portfolio/public";
import { groupBySection, PLACEHOLDER_ID, isUuid, pageImageUrl } from "@/lib/portfolio/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata({ params }: PageProps<"/[locale]/portfolio/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations();
  const path = `/portfolio/${id}`;
  return {
    title: `${t("Portfolio.public.title")} — ${t("Portfolio.owner.name")} — ${t("Common.brand")}`,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: {
        ...Object.fromEntries(routing.locales.map((code) => [code, `/${code}${path}`])),
        "x-default": `/${routing.defaultLocale}${path}`,
      },
    },
  };
}

/** Ochiq sahifa: bitta yutuq hujjatining barcha sahifalari, kattalashtirib ko'rish bilan. */
export default async function AchievementPage({ params }: PageProps<"/[locale]/portfolio/[id]">) {
  const t = await getTranslations("Portfolio");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <Link href="/portfolio" className="inline-flex min-h-11 items-center text-[0.95rem] text-primary underline-offset-4 hover:underline">
        ← {t("public.back")}
      </Link>
      <Suspense
        fallback={
          <div className="mt-8" aria-busy="true">
            <p className="sr-only" role="status">
              {t("public.loading")}
            </p>
            <div className="h-10 w-2/3 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" aria-hidden="true" />
            <div className="mt-4 h-5 w-1/2 rounded bg-surface-2" aria-hidden="true" />
            <div className="mt-10 aspect-[4/3] w-full max-w-md animate-pulse rounded-xl bg-surface-2 motion-reduce:animate-none" aria-hidden="true" />
          </div>
        }
      >
        <Achievement params={params} />
      </Suspense>
    </div>
  );
}

async function Achievement({ params }: { params: PageProps<"/[locale]/portfolio/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const t = await getTranslations("Portfolio");
  const format = await getFormatter();
  const result = await publishedAchievements();
  if (!result.ok) {
    return (
      <div className="mt-8 rounded-2xl border border-line bg-surface px-6 py-8" role="alert">
        <p>{t("public.unavailable")}</p>
      </div>
    );
  }
  const item = result.items.find((candidate) => candidate.id === id);
  if (!item) notFound();

  const pages = Array.from({ length: item.pageCount }, (_, index) => ({
    src: pageImageUrl(item.id, item.revision, index + 1),
    alt: t("gallery.pageAlt", { title: item.title, page: index + 1 }),
  }));
  const details: [string, string][] = [
    [t("fields.section"), t(`fields.sections.${item.section}`)],
    [t("fields.category"), t(`fields.categories.${item.category}`)],
    ...(item.issuer ? ([[t("fields.issuer"), item.issuer]] as [string, string][]) : []),
    ...(item.issuedOn
      ? ([[t("fields.issuedOn"), format.dateTime(new Date(`${item.issuedOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })]] as [string, string][])
      : []),
    [t("admin.pagesTitle"), String(item.pageCount)],
  ];

  // Oldingi va keyingi hujjat — ochiq sahifadagi tartibda (guruhlar, guruh ichida yangisi birinchi).
  const ordered = groupBySection(result.items).flatMap((group) => group.items);
  const index = ordered.findIndex((candidate) => candidate.id === item.id);
  const previous = index > 0 ? ordered[index - 1] : undefined;
  const next = index >= 0 && index < ordered.length - 1 ? ordered[index + 1] : undefined;
  const neighbour =
    "group flex min-h-11 flex-col justify-center gap-0.5 rounded-xl border border-line px-4 py-3 transition-colors duration-150 hover:border-primary";

  return (
    <article className="mt-8">
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-primary">{t(`fields.sections.${item.section}`)}</p>
        <h1 className="mt-2 font-serif text-[clamp(1.75rem,4vw,2.5rem)] leading-tight font-medium text-balance">{item.title}</h1>
        {item.description && <p className="mt-4 leading-relaxed whitespace-pre-line">{item.description}</p>}
        <dl className="mt-6 grid gap-x-8 gap-y-3 border-y border-line py-5 text-[0.95rem] sm:grid-cols-[auto_1fr]">
          {details.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted">{term}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </header>
      <div className="mt-10">
        <PageGallery pages={pages} title={item.title} optimize />
      </div>
      {(previous || next) && (
        <nav aria-label={t("public.documentNav")} className="mt-14 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
          {previous ? (
            <Link href={`/portfolio/${previous.id}`} className={neighbour} rel="prev">
              <span className="text-sm text-muted">← {t("public.previousDocument")}</span>
              <span className="font-medium leading-snug group-hover:text-primary">{previous.title}</span>
            </Link>
          ) : (
            <span aria-hidden="true" />
          )}
          {next && (
            <Link href={`/portfolio/${next.id}`} className={`${neighbour} sm:text-right`} rel="next">
              <span className="text-sm text-muted">{t("public.nextDocument")} →</span>
              <span className="font-medium leading-snug group-hover:text-primary">{next.title}</span>
            </Link>
          )}
        </nav>
      )}
    </article>
  );
}
