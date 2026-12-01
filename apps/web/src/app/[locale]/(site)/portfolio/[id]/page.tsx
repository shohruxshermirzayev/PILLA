import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageGallery } from "@/components/portfolio/page-gallery";
import { Link } from "@/i18n/navigation";
import { publishedAchievements } from "@/lib/portfolio/public";
import { PLACEHOLDER_ID, isUuid, pageImageUrl } from "@/lib/portfolio/shared";

export function generateStaticParams() {
  return [{ id: PLACEHOLDER_ID }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Portfolio.public.title")} — ${t("Common.brand")}` };
}

/** Ochiq sahifa: bitta yutuq hujjatining barcha sahifalari, kattalashtirib ko'rish bilan. */
export default async function AchievementPage({ params }: PageProps<"/[locale]/portfolio/[id]">) {
  const t = await getTranslations("Portfolio");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <Link href="/portfolio" className="text-[0.95rem] text-primary underline-offset-4 hover:underline">
        ← {t("public.back")}
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted">{t("public.loading")}</p>}>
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
  if (!result.ok) return <p className="mt-8 text-muted">{t("public.unavailable")}</p>;
  const item = result.items.find((candidate) => candidate.id === id);
  if (!item) notFound();

  const pages = Array.from({ length: item.pageCount }, (_, index) => ({
    src: pageImageUrl(item.id, item.revision, index + 1),
    alt: t("gallery.pageAlt", { title: item.title, page: index + 1 }),
  }));
  const meta = [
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
        <PageGallery pages={pages} title={item.title} />
      </div>
    </article>
  );
}
