import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { LoginForm } from "@/components/auth/login-form";
import { RegisteredNotice } from "@/components/auth/registered-notice";
import { Link } from "@/i18n/navigation";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations();
  return { title: `${t("Auth.login.metaTitle")} — ${t("Common.brand")}`, alternates: pageAlternates(locale, "/login") };
}

/**
 * Sahifa to'liq oldindan tayyorlanadi (so'rov vaqtida o'qiladigan qism yo'q): forma JavaScript'siz ham va skript
 * yuklanmasdan bosilganda ham server javobida xatoni ko'rsatadi (D-55).
 */
export default async function LoginPage() {
  const t = await getTranslations("Auth.login");
  return (
    <AuthPage
      title={t("title")}
      intro={t("intro")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link
            href="/register"
            className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4"
          >
            {t("registerLink")}
          </Link>
        </>
      }
    >
      <RegisteredNotice />
      <LoginForm />
      <p className="mt-6 text-center text-[0.95rem]">
        <Link
          href="/recover"
          className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4"
        >
          {t("forgotLink")}
        </Link>
      </p>
    </AuthPage>
  );
}
