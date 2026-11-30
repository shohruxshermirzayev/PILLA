import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations();

  return (
    <main id="main" className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-10 sm:px-8">
      <Link href="/" className="inline-flex h-11 items-center self-start rounded-md">
        <Logo name={t("Common.brand")} />
        <span className="sr-only">{t("Common.home")}</span>
      </Link>
      <div className="my-auto py-20">
        <h1 className="font-serif text-4xl leading-tight font-medium">{t("NotFound.title")}</h1>
        <p className="mt-4 max-w-[48ch] text-lg text-muted">{t("NotFound.description")}</p>
        <Link
          href="/"
          className="mt-8 inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover"
        >
          {t("NotFound.back")}
        </Link>
      </div>
    </main>
  );
}
