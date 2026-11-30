import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPage, FormSkeleton } from "@/components/auth/auth-page";
import { RegisterForm } from "@/components/auth/register-form";
import { Link } from "@/i18n/navigation";
import { todayInTashkent } from "@/lib/auth/registration-schema";
import { loadInstitutions } from "@/lib/institutions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Auth.register.metaTitle")} — ${t("Common.brand")}` };
}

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
          <Link href="/login" className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4">
            {t("Auth.register.signInLink")}
          </Link>
        </>
      }
    >
      <Suspense fallback={<FormSkeleton rows={8} label={t("Account.loading")} />}>
        <RegisterFormWithInstitutions />
      </Suspense>
    </AuthPage>
  );
}

/** Muassasalar ro'yxati har so'rovda bazadan o'qiladi (Admin yangilashi mumkin). */
async function RegisterFormWithInstitutions() {
  await connection();
  const locale = await getLocale();
  const institutions = await loadInstitutions(locale);
  return <RegisterForm institutions={institutions.items} institutionsUnavailable={!institutions.ok} today={todayInTashkent()} />;
}
