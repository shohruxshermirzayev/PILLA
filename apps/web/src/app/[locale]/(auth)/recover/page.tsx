import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { RecoverForm } from "@/components/auth/recover-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Auth.recover.metaTitle")} — ${t("Common.brand")}` };
}

/** Parolni tiklash: Admin bergan bir martalik kod bilan. Sahifa to'liq oldindan tayyorlanadi (D-55). */
export default async function RecoverPage() {
  const t = await getTranslations("Auth.recover");
  return (
    <AuthPage
      title={t("title")}
      intro={t("intro")}
      footer={
        <Link
          href="/login"
          className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4"
        >
          {t("backToLogin")}
        </Link>
      }
    >
      <RecoverForm />
    </AuthPage>
  );
}
