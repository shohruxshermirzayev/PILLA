import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthPage } from "@/components/auth/auth-page";
import { EmailRecoveryCompleteForm } from "@/components/auth/email-recovery-forms";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: `${t("Auth.recover.link.metaTitle")} — ${t("Common.brand")}`,
    robots: { index: false, follow: false },
    // Havola tokeni `#` qismida va sahifada tashqi resurs yo'q; baribir Referer umuman yuborilmaydi.
    referrer: "no-referrer",
  };
}

/** Emaildagi havola: yangi parol o'rnatish (token URL'ning `#token=` qismida — `lib/auth/email-recovery.ts`). */
export default async function EmailRecoveryPage() {
  const t = await getTranslations("Auth.recover");
  return (
    <AuthPage
      title={t("link.title")}
      intro={t("link.intro")}
      footer={
        <Link
          href="/recover"
          className="inline-flex min-h-11 min-w-11 items-center justify-center font-medium text-ink underline decoration-thread decoration-2 underline-offset-4"
        >
          {t("link.requestNew")}
        </Link>
      }
    >
      <EmailRecoveryCompleteForm />
    </AuthPage>
  );
}
