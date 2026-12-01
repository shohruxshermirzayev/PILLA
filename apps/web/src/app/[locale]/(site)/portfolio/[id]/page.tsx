import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageGallery } from "@/components/portfolio/page-gallery";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { publishedAchievements } from "@/lib/portfolio/public";
import { PLACEHOLDER_ID, isUuid, pageImageUrl } from "@/lib/portfolio/shared";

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
  const meta = [
    t(`fields.sections.${item.section}`),
    t(`fields.categories.${item.category}`),
    item.issuer,
    item.issuedOn && format.dateTime(new Date(`${item.issuedOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" }),
  ].filter(Boolean);

  return (
    <article className="mt-8">
      <header className="max-w-3xl">
        <h1 className="font-serif text-[clamp(1.75rem,4vw,2.5rem)] leading-tight font-medium">{item.title}</h1>
        <p className="mt-2 text-muted">{meta.join(" · ")}</p>
        {item.description && <p className="mt-4 leading-relaxed whitespace-pre-line">{item.description}</p>}
      </header>
      <div className="mt-10">
        <PageGallery pages={pages} title={item.title} optimize />
      </div>
    </article>
  );
}
