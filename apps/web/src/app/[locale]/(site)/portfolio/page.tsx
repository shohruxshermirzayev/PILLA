import type { Metadata } from "next";
import Image from "next/image";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { ownerPhoto, publishedAchievements } from "@/lib/portfolio/public";
import type { PublicAchievement } from "@/lib/portfolio/server";
import { groupBySection, pageImageUrl, type PortfolioSection } from "@/lib/portfolio/shared";

/** Har bir til uchun shu sahifaning manzili (qidiruv tizimlari tilni to'g'ri tanlashi uchun). */
function languageAlternates(path: string) {
  return {
    ...Object.fromEntries(routing.locales.map((locale) => [locale, `/${locale}${path}`])),
    "x-default": `/${routing.defaultLocale}${path}`,
  };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/portfolio">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations();
  const title = `${t("Portfolio.owner.name")} — ${t("Portfolio.public.title")}`;
  const description = `${t("Portfolio.owner.role")}. ${t("Portfolio.owner.position")}`;
  return {
    title: `${title} — ${t("Common.brand")}`,
    description,
    alternates: { canonical: `/${locale}/portfolio`, languages: languageAlternates("/portfolio") },
    openGraph: { type: "profile", title, description, locale, siteName: t("Common.brand") },
  };
}

/** Ochiq sahifa: loyiha boshqaruvchisining yutuqlari, guruhlab. Tahrirlash — faqat Admin bo'limida. */
export default async function PortfolioPage() {
  const t = await getTranslations("Portfolio");
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-8 sm:py-20">
      <header className="grid items-center gap-8 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-12">
        <Suspense fallback={<div className="aspect-[4/5] w-full max-w-44 animate-pulse md:max-w-60 rounded-3xl bg-surface-2 motion-reduce:animate-none" aria-hidden="true" />}>
          <OwnerPhoto alt={t("owner.photoAlt")} />
        </Suspense>
        <div className="max-w-3xl">
          <p className="text-sm font-medium text-primary">{t("public.eyebrow")}</p>
          <h1 className="mt-3 font-serif text-[clamp(2rem,5vw,3rem)] leading-tight font-medium tracking-[-0.01em] text-balance">{t("owner.name")}</h1>
          <p className="mt-2 text-lg font-medium">{t("owner.role")}</p>
          <p className="mt-3 leading-relaxed text-muted">{t("owner.position")}</p>
        </div>
      </header>

      <section aria-labelledby="achievements-title" className="mt-14 border-t border-line pt-10">
        <h2 id="achievements-title" className="font-serif text-2xl font-medium">
          {t("public.title")}
        </h2>
        <Suspense fallback={<AchievementsSkeleton label={t("public.loading")} />}>
          <Achievements />
        </Suspense>
      </section>
    </div>
  );
}

/** Surat Admin yuklagan bo'lsa ko'rsatiladi; yo'q bo'lsa — ism bosh harflari bilan neytral belgi. */
async function OwnerPhoto({ alt }: { alt: string }) {
  const photo = await ownerPhoto();
  const frame = "aspect-[4/5] w-full max-w-44 overflow-hidden md:max-w-60 rounded-3xl border border-line bg-surface-2 shadow-[0_18px_40px_-24px_rgb(42_27_46/0.55)]";
  if (!photo) {
    return (
      <div className={`${frame} flex items-center justify-center font-serif text-5xl text-muted`} aria-hidden="true">
        DM
      </div>
    );
  }
  return (
    <div className={frame}>
      {/* eslint-disable-next-line @next/next/no-img-element -- surat o'z server manzilimizdan; o'lcham ramka bilan belgilangan (siljish yo'q) */}
      <img
        src={`/api/portfolio/photo?v=${photo.version}`}
        alt={alt}
        width={480}
        height={600}
        fetchPriority="high"
        className="h-full w-full object-cover object-top"
      />
    </div>
  );
}

/** Yuklanish holati: mundarija va kartochkalar shakli (joy oldindan band — sahifa siljimaydi). */
function AchievementsSkeleton({ label }: { label: string }) {
  return (
    <div className="mt-8 lg:grid lg:grid-cols-[14rem_1fr] lg:gap-12" aria-busy="true">
      <p className="sr-only" role="status">
        {label}
      </p>
      <div className="hidden lg:block" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="mb-3 h-5 w-36 animate-pulse rounded bg-surface-2 motion-reduce:animate-none" />
        ))}
      </div>
      <ul className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="aspect-[4/3] animate-pulse bg-surface-2 motion-reduce:animate-none" />
            <div className="grid gap-2 px-5 py-4">
              <div className="h-4 w-24 rounded bg-surface-2" />
              <div className="h-5 w-full rounded bg-surface-2" />
              <div className="h-4 w-2/3 rounded bg-surface-2" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const sectionId = (section: PortfolioSection) => `section-${section.replaceAll("_", "-")}`;

async function Achievements() {
  const t = await getTranslations("Portfolio");
  const result = await publishedAchievements();
  if (!result.ok) {
    return (
      <div className="mt-6 rounded-2xl border border-line bg-surface px-6 py-8" role="alert">
        <p>{t("public.unavailable")}</p>
        <Link href="/portfolio" className="mt-4 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
          {t("public.retry")}
        </Link>
      </div>
    );
  }
  if (result.items.length === 0) {
    return <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("public.empty")}</p>;
  }

  const groups = groupBySection(result.items);
  return (
    <div className="mt-8 lg:grid lg:grid-cols-[14rem_1fr] lg:gap-12">
      <nav aria-label={t("public.contents")} className="mb-10 lg:mb-0">
        <ul className="flex flex-wrap gap-2 lg:sticky lg:top-8 lg:flex-col lg:gap-1">
          {groups.map((group) => (
            <li key={group.section}>
              <a
                href={`#${sectionId(group.section)}`}
                className="flex min-h-11 items-center justify-between gap-3 rounded-full border border-line px-4 text-[0.95rem] transition-colors duration-150 hover:border-primary hover:text-primary lg:rounded-lg lg:border-transparent lg:px-3"
              >
                <span>{t(`fields.sections.${group.section}`)}</span>
                <span className="text-sm text-muted tabular-nums">{group.items.length}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-14">
        {groups.map((group) => (
          <section key={group.section} id={sectionId(group.section)} aria-labelledby={`${sectionId(group.section)}-title`} className="scroll-mt-8">
            <h3 id={`${sectionId(group.section)}-title`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-serif text-xl font-medium">
              {t(`fields.sections.${group.section}`)}
              <span className="font-sans text-sm font-normal text-muted">{t("public.count", { count: group.items.length })}</span>
            </h3>
            <ul className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => (
                <li key={item.id}>
                  <AchievementCard item={item} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

async function AchievementCard({ item }: { item: PublicAchievement }) {
  const t = await getTranslations("Portfolio");
  const format = await getFormatter();
  const date = item.issuedOn && format.dateTime(new Date(`${item.issuedOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" });
  return (
    <Link
      href={`/portfolio/${item.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-[box-shadow,translate] duration-200 hover:shadow-[0_14px_36px_-18px_rgb(42_27_46/0.5)] motion-safe:hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className="relative aspect-[4/3] bg-surface-2">
        <Image
          src={pageImageUrl(item.id, item.revision, 1)}
          alt={t("gallery.pageAlt", { title: item.title, page: 1 })}
          fill
          sizes="(min-width: 1280px) 22rem, (min-width: 640px) 45vw, 92vw"
          className="object-contain p-4 drop-shadow-[0_6px_12px_rgb(42_27_46/0.25)]"
        />
      </div>
      <div className="grid flex-1 content-start gap-1.5 px-5 py-4">
        <p className="text-sm text-primary">{t(`fields.categories.${item.category}`)}</p>
        <h4 className="leading-snug font-semibold group-hover:underline group-hover:underline-offset-4">{item.title}</h4>
        {item.issuer && <p className="text-sm text-muted">{item.issuer}</p>}
        {date && (
          <p className="text-sm text-muted">
            <time dateTime={item.issuedOn ?? undefined}>{date}</time>
          </p>
        )}
        {item.pageCount > 1 && <p className="text-sm text-muted">{t("admin.pages", { count: item.pageCount })}</p>}
      </div>
    </Link>
  );
}
