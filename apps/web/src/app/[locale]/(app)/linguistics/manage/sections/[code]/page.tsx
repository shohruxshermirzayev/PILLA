import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/auth-page";
import { SectionForm, SectionStatusBadge } from "@/components/linguistics/sections-admin";
import { LinguisticsNav, pageClass, titleClass } from "@/components/linguistics/ui";
import { LinguisticsUnavailable } from "@/components/linguistics/unavailable";
import { Link } from "@/i18n/navigation";
import { loadSectionsManage, requireLinguisticsUser } from "@/lib/linguistics/server";
import { i18nFields } from "@/lib/linguistics/sections";
import { isSection } from "@/lib/linguistics/shared";

export function generateStaticParams() {
  return [{ code: "new" }];
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Linguistics.sectionsAdmin.title")} — ${t("Common.brand")}` };
}

/** Bo'lim formasi (faqat Admin): `new` — yangi bo'lim, aks holda mavjud bo'limni tahrirlash (kod o'zgarmaydi). */
export default async function LinguisticsSectionEditorPage({ params }: PageProps<"/[locale]/linguistics/manage/sections/[code]">) {
  const t = await getTranslations("Linguistics");
  return (
    <div className={pageClass}>
      <Suspense fallback={<FormSkeleton rows={6} label={t("sectionsAdmin.title")} />}>
        <Editor params={params} />
      </Suspense>
    </div>
  );
}

async function Editor({ params }: { params: PageProps<"/[locale]/linguistics/manage/sections/[code]">["params"] }) {
  const { locale: requested, code } = await params;
  const access = await requireLinguisticsUser(requested, "editor");
  if ("unavailable" in access) return <LinguisticsUnavailable />;
  if (!access.canManage) notFound();
  const isNew = code === "new";
  if (!isNew && !isSection(code)) notFound();
  const loaded = await loadSectionsManage(access.session);
  if (!loaded.ok) return <LinguisticsUnavailable />;
  const section = isNew ? null : (loaded.value.find((item) => item.code === code) ?? null);
  if (!isNew && !section) notFound();
  const t = await getTranslations("Linguistics");
  // Yangi bo'lim — ro'yxat oxiriga.
  const nextPosition = Math.min(999, Math.max(0, ...loaded.value.map((item) => item.position)) + 1);

  return (
    <>
      <LinguisticsNav current="manage" canEdit />
      <Link href="/linguistics/manage/sections" className="text-sm text-muted underline-offset-4 hover:underline">
        ← {t("sectionsAdmin.back")}
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <h1 className={titleClass}>{isNew ? t("sectionsAdmin.new") : t("sectionsAdmin.editTitle")}</h1>
        {section && <SectionStatusBadge status={section.status} />}
      </div>
      <div className="mt-8">
        <SectionForm
          locale={access.locale}
          create={isNew}
          values={
            section
              ? { code: section.code, position: section.position, title: i18nFields(section.title), description: i18nFields(section.description) }
              : { code: "", position: nextPosition, title: i18nFields({}), description: i18nFields({}) }
          }
        />
      </div>
    </>
  );
}
