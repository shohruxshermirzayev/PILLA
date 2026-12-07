import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { RegisterForm } from "@/components/auth/register-form";
import { Link } from "@/i18n/navigation";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/register">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations();
  return { title: `${t("Auth.register.metaTitle")} — ${t("Common.brand")}`, alternates: pageAlternates(locale, "/register") };
}

/** Sahifa to'liq oldindan tayyorlanadi: forma JavaScript'siz ham ishlaydi (D-55). */
export default async function RegisterPage() {
  const t = await getTranslations();
  return (
    <AuthPage
      title={t("Auth.register.title")}
      intro={t("Auth.register.intro")}
      width="wide"
      footer={
        <>
          {t("Auth.register.haveAccount")}{" "}
          <Link
            href="/login"
            className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4"
          >
            {t("Auth.register.signInLink")}
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthPage>
  );
}
