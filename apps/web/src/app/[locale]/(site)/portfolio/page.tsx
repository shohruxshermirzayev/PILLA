import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { ownerPhoto, publishedAchievements } from "@/lib/portfolio/public";
import { pageImageUrl } from "@/lib/portfolio/shared";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Portfolio.public.title")} — ${t("Common.brand")}`, description: t("Portfolio.public.intro") };
}

/** Ochiq sahifa: loyiha boshqaruvchisining yutuqlari (sertifikat, diplom, mukofot). Tahrirlash — faqat Admin bo'limida. */
export default async function PortfolioPage() {
  const t = await getTranslations("Portfolio");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
      <header className="grid items-center gap-8 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-12">
        <Suspense fallback={<div className="aspect-[4/5] w-full max-w-60 rounded-3xl bg-surface-2" aria-hidden="true" />}>
          <OwnerPhoto alt={t("owner.photoAlt")} />
        </Suspense>
        <div className="max-w-3xl">
          <p className="text-sm font-medium tracking-[0.08em] text-primary uppercase">{t("public.eyebrow")}</p>
          <h1 className="mt-3 font-serif text-[clamp(2rem,5vw,3rem)] leading-tight font-medium tracking-[-0.01em]">{t("owner.name")}</h1>
          <p className="mt-2 text-lg font-medium">{t("owner.role")}</p>
          <p className="mt-3 leading-relaxed text-muted">{t("owner.position")}</p>
        </div>
      </header>

      <section aria-labelledby="achievements-title" className="mt-14 border-t border-line pt-10">
        <h2 id="achievements-title" className="font-serif text-2xl font-medium">
          {t("public.title")}
        </h2>
        <Suspense fallback={<p className="mt-6 text-muted">{t("public.loading")}</p>}>
          <Achievements />
        </Suspense>
      </section>
    </div>
  );
}

/** Surat Admin yuklagan bo'lsa ko'rsatiladi; yo'q bo'lsa — ism bosh harflari bilan neytral belgi. */
async function OwnerPhoto({ alt }: { alt: string }) {
  const photo = await ownerPhoto();
  const frame = "aspect-[4/5] w-full max-w-60 overflow-hidden rounded-3xl border border-line bg-surface-2 shadow-[0_18px_40px_-24px_rgb(42_27_46/0.55)]";
  if (!photo) {
    return (
      <div className={`${frame} flex items-center justify-center font-serif text-5xl text-muted`} aria-hidden="true">
        DM
      </div>
    );
  }
  return (
    <div className={frame}>
      {/* eslint-disable-next-line @next/next/no-img-element -- surat o'z server manzilimizdan */}
      <img src={`/api/portfolio/photo?v=${photo.version}`} alt={alt} className="h-full w-full object-cover object-top" />
    </div>
  );
}

async function Achievements() {
  const t = await getTranslations("Portfolio");
  const format = await getFormatter();
  const result = await publishedAchievements();
  if (!result.ok) return <p className="mt-6 text-muted">{t("public.unavailable")}</p>;
  if (result.items.length === 0) {
    return <p className="mt-6 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("public.empty")}</p>;
  }
  return (
    <ul className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
      {result.items.map((item) => (
        <li key={item.id}>
          <Link href={`/portfolio/${item.id}`} className="group block h-full overflow-hidden rounded-2xl border border-line bg-surface transition-shadow duration-150 hover:shadow-[0_14px_36px_-18px_rgb(42_27_46/0.5)]">
            <div className="bg-surface-2 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- hujjat rasmi o'z server manzilimizdan */}
              <img
                src={pageImageUrl(item.id, item.revision, 1)}
                alt={t("gallery.pageAlt", { title: item.title, page: 1 })}
                loading="lazy"
                decoding="async"
                className="aspect-[4/3] w-full rounded-md bg-white object-contain shadow-[0_6px_18px_-10px_rgb(42_27_46/0.5)]"
              />
            </div>
            <div className="grid gap-1.5 px-5 py-4">
              <p className="text-sm text-primary">{t(`fields.categories.${item.category}`)}</p>
              <h3 className="font-semibold leading-snug group-hover:underline group-hover:underline-offset-4">{item.title}</h3>
              <p className="text-sm text-muted">
                {[item.issuer, item.issuedOn && format.dateTime(new Date(`${item.issuedOn}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" })]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {item.pageCount > 1 && <p className="text-sm text-muted">{t("admin.pages", { count: item.pageCount })}</p>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
