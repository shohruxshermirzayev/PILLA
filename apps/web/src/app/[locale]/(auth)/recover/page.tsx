import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthPage } from "@/components/auth/auth-page";
import { EmailRecoveryRequestForm } from "@/components/auth/email-recovery-forms";
import { RecoverForm } from "@/components/auth/recover-form";
import { Link } from "@/i18n/navigation";
import { mailConfigured } from "@/lib/email/mailer";
import { EnvironmentError, serverEnv } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Auth.recover.metaTitle")} — ${t("Common.brand")}`, robots: { index: false } };
}

/**
 * Parolni tiklash: (1) tasdiqlangan emailga bir martalik havola — pochta va `SITE_URL` sozlangan serverda;
 * (2) Admin bergan bir martalik kod (D-55). Sahifa oldindan tayyorlanadi; email bo'limi so'rov vaqtida (muhitga bog'liq).
 */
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
      <section aria-labelledby="recover-email-title" className="grid gap-4">
        <h2 id="recover-email-title" className="font-serif text-xl font-medium">
          {t("email.title")}
        </h2>
        <Suspense fallback={<p className="text-muted">{t("email.checking")}</p>}>
          <EmailRecoverySection />
        </Suspense>
      </section>
      <hr className="my-8 border-line" />
      <section aria-labelledby="recover-code-title" className="grid gap-4">
        <h2 id="recover-code-title" className="font-serif text-xl font-medium">
          {t("code.title")}
        </h2>
        <p className="text-muted">{t("code.intro")}</p>
        <RecoverForm />
      </section>
    </AuthPage>
  );
}

/** Pochta sozlanmagan serverda forma ko'rsatilmaydi va bu ochiq aytiladi («xat yuborildi» degan yolg'on javob yo'q). */
async function EmailRecoverySection() {
  await connection();
  const t = await getTranslations("Auth.recover.email");
  let ready = false;
  try {
    ready = mailConfigured() && Boolean(serverEnv().SITE_URL);
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
  }
  if (!ready) return <p className="text-muted">{t("disabled")}</p>;
  return (
    <>
      <p className="text-muted">{t("intro")}</p>
      <EmailRecoveryRequestForm />
    </>
  );
}
