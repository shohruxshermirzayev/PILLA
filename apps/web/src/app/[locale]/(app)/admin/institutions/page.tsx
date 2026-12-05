import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { ArchiveInstitutionForm, InstitutionForm } from "@/components/admin/institution-forms";
import { FormSkeleton } from "@/components/auth/auth-page";
import { loadInstitutionsAdmin } from "@/lib/admin-console";
import { AdminUnavailable, requireAdmin } from "../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.institutions.title")} — ${t("Common.brand")}` };
}

/**
 * Muassasalar (OTM) ma'lumotnomasi: qo'shish, 4 tilda nom, arxivlash. Fakultet, yo'nalish, kurs va guruh
 * ro'yxatdan o'tishda yoziladi va «Foydalanuvchilar»da ko'rinadi (alohida ma'lumotnoma emas).
 */
export default async function InstitutionsPage({ params }: PageProps<"/[locale]/admin/institutions">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="institutions" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("institutions.title")} /></div>}>
        <Institutions params={params} />
      </Suspense>
    </div>
  );
}

async function Institutions({ params }: { params: PageProps<"/[locale]/admin/institutions">["params"] }) {
  const { locale: requested } = await params;
  const guard = await requireAdmin(requested);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const result = await loadInstitutionsAdmin(guard.access.session, guard.locale);
  if (!result.ok) return <AdminUnavailable />;
  const t = await getTranslations("Admin.institutions");
  const rows = result.value;

  return (
    <section aria-labelledby="institutions-title" className="mt-8">
      <h1 id="institutions-title" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("title")}
      </h1>
      <p className="mt-2 max-w-2xl text-muted">{t("intro")}</p>

      <section aria-labelledby="institution-new" className="mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 id="institution-new" className="font-serif text-xl font-medium">
          {t("new")}
        </h2>
        <div className="mt-4">
          <InstitutionForm label={t("new")} />
        </div>
      </section>

      <h2 className="mt-10 font-serif text-xl font-medium sm:text-2xl">{t("list", { count: rows.length })}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-start sm:px-6">
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-2">
                  <span className="font-semibold break-words">{row.label}</span>
                  {row.archived && <span className="rounded-full border border-line px-2.5 py-0.5 text-sm">{t("archived")}</span>}
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-[0.95rem] text-muted">{t("edit")}</summary>
                  <div className="mt-3">
                    <InstitutionForm id={row.id} names={row.name} label={`${t("edit")}: ${row.label}`} />
                  </div>
                </details>
              </div>
              <ArchiveInstitutionForm id={row.id} archived={row.archived} label={row.label} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
