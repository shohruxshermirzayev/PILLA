import { useTranslations } from "next-intl";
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
          <p>{t("Footer.status")}</p>
          <p className="mt-1">{t("Footer.rights")}</p>
        </div>
      </div>
    </footer>
  );
}
