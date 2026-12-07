import type { Metadata } from "next";
import { formatUzPhone } from "@pilla/shared";
import { hasLocale, type Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ApplicationSummary, StatusPanel, StudentHome } from "@/components/account/account-sections";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { ResubmitForm } from "@/components/account/resubmit-form";
import { TotpEnabled, TotpRequired, TotpSetup, TotpVerify } from "@/components/account/totp";
import { FormSkeleton } from "@/components/auth/auth-page";
import { redirect } from "next/navigation";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { type AccountProfile, loadAccount } from "@/lib/account";
import { mfaSatisfied } from "@/lib/auth/mfa";
import { todayInTashkent } from "@/lib/auth/registration-schema";
import { loadInstitutions } from "@/lib/institutions";
import { loadMyProgress, loadRecentActivity } from "@/lib/progress";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: `${t("Account.metaTitle")} — ${t("Common.brand")}` };
}

/**
 * Hisob sahifasi: ariza holati yoki (tasdiqlangan hisob uchun) talaba bosh sahifasi.
 * Seans so'rov vaqtida o'qiladi, shuning uchun mazmun alohida, oqim bilan yuklanadi.
 */
export default async function AccountPage({ params }: PageProps<"/[locale]/app">) {
  const t = await getTranslations("Account");
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
      <Suspense fallback={<FormSkeleton rows={4} label={t("loading")} />}>
        <Account params={params} />
      </Suspense>
    </div>
  );
}

async function Account({ params }: { params: PageProps<"/[locale]/app">["params"] }) {
  const { locale: requested } = await params;
  const locale: Locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const t = await getTranslations("Account");
  const tn = await getTranslations("Nav.profile");
  const view = await loadAccount(locale);

  if (view.kind === "signed_out") redirect(getPathname({ href: "/login", locale }));
  if (view.kind === "unavailable") return <StatusPanel tone="stopped" title={t("metaTitle")} body={t("unavailable")} />;
  if (view.kind === "missing_profile") {
    return (
      <StatusPanel tone="stopped" title={t("missingProfile.title")} body={t("missingProfile.body")}>
        <SignInAgain locale={locale} label={t("signInAgain")} />
      </StatusPanel>
    );
  }
  if (view.kind === "stale_session") {
    return (
      <StatusPanel tone="stopped" title={t("staleSession.title")} body={t("staleSession.body")}>
        <SignInAgain locale={locale} label={t("signInAgain")} />
      </StatusPanel>
    );
  }

  const { profile, review, roles, institutionLabel, mfa, recoveryCodesLeft } = view;
  switch (profile.status) {
    case "active":
      // TOTP ixtiyoriy (D-67). Yoqilgan bo'lsa — kod kiritilmaguncha hisob ochilmaydi (bazada ham rol huquqlari yo'q).
      if (mfa && !mfaSatisfied(mfa) && mfa.factorId) return <TotpVerify factorId={mfa.factorId} />;
      // Xodim uchun TOTP majburiy (staff_mfa_required) va hali yoqilmagan: avval sozlash, boshqa hech narsa.
      if (mfa?.required && !mfa.enrolled) return <TotpRequired />;
      // TOTP majburiy xodim: tiklash kodlari yaratilmaguncha — shu qadam (telefon yo'qolsa qulflanib qolmaslik uchun).
      if (mfa?.required && mfa.verified && recoveryCodesLeft === 0) return <TotpEnabled recoveryCodesLeft={0} />;
      const [mine, activity] = await Promise.all([roles.includes("student") ? loadMyProgress() : null, loadRecentActivity()]);
      return (
        <>
          <StudentHome
            firstName={profile.firstName}
            roles={roles}
            staff={Boolean(mfa?.staff)}
            progress={mine?.progress ?? null}
            steps={mine?.steps ?? null}
            activity={activity}
          />
          {/* Sarlavhadagi profil menyusi: «Shaxsiy ma'lumotlar» (#personal) va «Hisob sozlamalari» (#security). */}
          <ApplicationSummary
            profile={profile}
            institutionLabel={institutionLabel}
            title={tn("personal")}
            headingId="personal-title"
            sectionId="personal"
          />
          <div id="security" className="mt-12">
            <h2 id="security-title" className="font-serif text-xl font-medium">
              {tn("settings")}
            </h2>
            {/* Xavfsizlik: parol va ikki bosqichli kirish — keng ekranda yonma-yon. */}
            <div className="mt-4 grid gap-6 lg:grid-cols-2 lg:items-start [&>section]:mt-0">
              <ChangePasswordForm />
              {mfa?.enrolled ? <TotpEnabled recoveryCodesLeft={recoveryCodesLeft} /> : <TotpSetup />}
            </div>
          </div>
        </>
      );
    case "pending":
      return (
        <>
          <StatusPanel tone="waiting" title={t("status.pending.title")} body={t("status.pending.body")} />
          <ApplicationSummary profile={profile} institutionLabel={institutionLabel} />
        </>
      );
    case "info_requested": {
      const institutions = await loadInstitutions(locale);
      return (
        <>
          <StatusPanel
            tone="action"
            title={t("status.info_requested.title")}
            body={t("status.info_requested.body")}
            reasonLabel={t("status.info_requested.reason")}
            reason={review?.decision === "info_requested" ? review.reason : null}
          />
          <div className="mt-8 card p-5 sm:p-8">
            <ResubmitForm
              defaults={resubmissionDefaults(profile)}
              institutions={institutions.items}
              institutionsUnavailable={!institutions.ok}
              today={todayInTashkent()}
            />
          </div>
        </>
      );
    }
    case "rejected":
      return (
        <StatusPanel
          tone="stopped"
          title={t("status.rejected.title")}
          body={t("status.rejected.body")}
          reasonLabel={t("status.rejected.reason")}
          reason={review?.decision === "rejected" ? review.reason : null}
        />
      );
    default:
      // Bloklangan (yoki o'chirilgan) hisob: hech qanday ma'lumot ko'rsatilmaydi.
      return <StatusPanel tone="stopped" title={t("status.blocked.title")} body={t("status.blocked.body")} />;
  }
}

/** Saqlangan ariza qiymatlari — qayta yuborish formasining boshlang'ich qiymatlari. */
function resubmissionDefaults(profile: AccountProfile): Record<string, string> {
  return {
    phone: profile.phone ? formatUzPhone(profile.phone) : "",
    firstName: profile.firstName,
    lastName: profile.lastName,
    patronymic: profile.patronymic ?? "",
    institutionId: profile.institutionId ?? (profile.institutionOther ? "other" : ""),
    institutionOther: profile.institutionOther ?? "",
    facultyName: profile.facultyName ?? "",
    specializationName: profile.specializationName ?? "",
    courseYear: profile.courseYear ? String(profile.courseYear) : "",
    groupName: profile.groupName ?? "",
    studyForm: profile.studyForm ?? "",
    birthDate: profile.birthDate ?? "",
    birthPlace: profile.birthPlace ?? "",
  };
}

/**
 * Seansni yopib, qayta kirishga yo'naltiradi: oddiy forma (`POST /api/auth/logout`) — cookie'lar server javobida
 * o'chiriladi (Auth javob bermasa ham), sahifa to'liq qayta yuklanadi. Server komponenti cookie yoza olmaydi,
 * shuning uchun seans avtomatik emas, foydalanuvchi tugmasi bilan yopiladi.
 */
function SignInAgain({ locale, label }: { locale: Locale; label: string }) {
  return (
    <form action="/api/auth/logout" method="post">
      <input type="hidden" name="locale" value={locale} />
      <button
        type="submit"
        className="mt-6 inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover"
      >
        {label}
      </button>
    </form>
  );
}
