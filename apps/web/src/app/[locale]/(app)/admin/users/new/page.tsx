import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CreateAccountForm } from "@/components/admin/create-account-form";
import { AdminNav } from "@/components/admin/admin-nav";
import { FormSkeleton } from "@/components/auth/auth-page";
import { Link } from "@/i18n/navigation";
import { AdminUnavailable, requireAdmin } from "../../guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Admin.users.create.title")} — ${t("Common.brand")}` };
}

/** Admin: emailsiz hisob ochish (supabase/migrations/20261208110000_admin_created_accounts.sql). */
export default async function NewAccountPage({ params }: PageProps<"/[locale]/admin/users/new">) {
  const t = await getTranslations("Admin");
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
      <AdminNav current="users" />
      <Suspense fallback={<div className="mt-8"><FormSkeleton rows={4} label={t("registrations.pending")} /></div>}>
        <NewAccount params={params} />
      </Suspense>
    </div>
  );
}

async function NewAccount({ params }: { params: PageProps<"/[locale]/admin/users/new">["params"] }) {
  const { locale } = await params;
  const guard = await requireAdmin(locale);
  if ("unavailable" in guard) return <AdminUnavailable />;
  const t = await getTranslations("Admin.users");
  return (
    <section aria-labelledby="new-account-title" className="mt-8">
      <Link href="/admin/users" className="inline-flex min-h-11 items-center text-[0.95rem] text-muted underline-offset-4 hover:text-ink hover:underline">
        {t("create.back")}
      </Link>
      <h1 id="new-account-title" className="mt-3 font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {t("create.title")}
      </h1>
      <p className="mt-3 max-w-prose text-muted">{t("create.intro")}</p>
      <CreateAccountForm />
    </section>
  );
}
