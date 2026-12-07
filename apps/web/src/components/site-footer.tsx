import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Logo } from "./logo";

export function SiteFooter() {
  const t = useTranslations();

  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-8">
        <div>
          <Logo name={t("Common.brand")} />
          <p className="mt-2 font-serif text-muted italic">{t("Common.tagline")}</p>
        </div>
        <div className="text-sm text-muted sm:text-right">
          <nav aria-label={t("Footer.legal")} className="mb-3 flex flex-wrap gap-x-5 gap-y-1 sm:justify-end">
            <Link href="/privacy" className="inline-flex min-h-11 items-center underline decoration-thread underline-offset-4 hover:text-ink">
              {t("Legal.footerPrivacy")}
            </Link>
            <Link href="/terms" className="inline-flex min-h-11 items-center underline decoration-thread underline-offset-4 hover:text-ink">
              {t("Legal.footerTerms")}
            </Link>
          </nav>
          <p>{t("Footer.status")}</p>
          <p className="mt-1">{t("Footer.rights")}</p>
        </div>
      </div>
    </footer>
  );
}
