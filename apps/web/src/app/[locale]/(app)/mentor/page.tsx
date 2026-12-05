import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StatusPanel } from "@/components/account/account-sections";
import { FormSkeleton } from "@/components/auth/auth-page";
import { pageClass, titleClass } from "@/components/integration/ui";
import { MentorForm } from "@/components/mentor/mentor-form";
import { mentorConfigured } from "@/lib/ai/mentor";
import { requireChatUser } from "@/lib/chat/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Mentor.title")} — ${t("Common.brand")}` };
}

/**
 * AI mentor: savol → orkestrator mutaxassis agent(lar)ni tanlaydi → auditor tekshiradi (≤2 tuzatish). Javob har doim
 * «rasmiy baho emas» deb, ko'rsatmalar ekspert tasdiqlamagan bo'lsa «sinov rejimi» deb belgilanadi. AI xizmati
 * ulanmagan bo'lsa sahifa buni ochiq aytadi (forma ko'rsatilmaydi).
 */
export default async function MentorPage({ params }: PageProps<"/[locale]/mentor">) {
  const t = await getTranslations("Mentor");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={3} label={t("loading")} />}>
        <Mentor params={params} />
      </Suspense>
    </div>
  );
}

async function Mentor({ params }: { params: PageProps<"/[locale]/mentor">["params"] }) {
  const { locale: requested } = await params;
  const access = await requireChatUser(requested);
  const t = await getTranslations("Mentor");
  if ("unavailable" in access) return <StatusPanel tone="stopped" title={t("title")} body={t("errors.unavailable")} />;
  const configured = mentorConfigured();
  return (
    <>
      <h1 className={titleClass}>{t("title")}</h1>
      <p className="mt-3 max-w-2xl text-muted">{t("intro")}</p>
      <p className="mt-4 max-w-2xl rounded-xl border border-line bg-surface px-4 py-3 text-[0.95rem]">{t("disclaimer")}</p>
      {configured ? (
        <MentorForm locale={access.locale} />
      ) : (
        <section aria-labelledby="mentor-off" className="relative mt-8 overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-thread" />
          <h2 id="mentor-off" className="font-serif text-xl font-medium sm:text-2xl">
            {t("notConfigured.title")}
          </h2>
          <p className="mt-3 max-w-[62ch] leading-relaxed text-muted">{t("notConfigured.body")}</p>
        </section>
      )}
    </>
  );
}
