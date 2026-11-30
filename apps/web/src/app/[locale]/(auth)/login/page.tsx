import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { LoginForm } from "@/components/auth/login-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Auth.login.metaTitle")} — ${t("Common.brand")}` };
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const t = await getTranslations("Auth.login");
  return (
    <AuthPage
      title={t("title")}
      intro={t("intro")}
      footer={
        <>
          {t("noAccount")}{" "}
          <Link href="/register" className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4">
            {t("registerLink")}
          </Link>
        </>
      }
    >
      {/* Ro'yxatdan o'tgach yo'naltirilgan bo'lsa — xabar bilan. Manzil so'rovi so'rov vaqtida o'qiladi. */}
      <Suspense fallback={<LoginForm />}>
        <LoginFormWithNotice searchParams={searchParams} />
      </Suspense>
    </AuthPage>
  );
}

async function LoginFormWithNotice({ searchParams }: { searchParams: PageProps<"/[locale]/login">["searchParams"] }) {
  const t = await getTranslations("Auth.login");
  const { registered } = await searchParams;
  return <LoginForm notice={registered === "1" ? t("registered") : undefined} />;
}
