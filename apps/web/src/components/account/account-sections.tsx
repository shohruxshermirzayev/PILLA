import { MODULES } from "@pilla/shared";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatUzPhone } from "@pilla/shared";
import { Link } from "@/i18n/navigation";
import type { AccountProfile } from "@/lib/account";
import type { MyProgress } from "@/lib/progress-shared";

/** Ishlaydigan modullarning bo'limi (qolganlari «tez orada»): P — Pedagogik kuzatuv, I — Fanlararo integratsiya, L — Lingvistika, L — Loyihalar. */
const MODULE_ROUTES = { pedagogy: "/observation", integration: "/integration", linguistics: "/linguistics", projects: "/projects", practice: "/practice" } as const;

/** Hisob sahifasining bo'limlari (server komponentlari). */

export function StatusPanel({
  tone,
  title,
  body,
  reasonLabel,
  reason,
  children,
}: {
  tone: "waiting" | "action" | "stopped";
  title: string;
  body: string;
  reasonLabel?: string;
  reason?: string | null;
  children?: ReactNode;
}) {
  const accent = tone === "waiting" ? "bg-thread" : tone === "action" ? "bg-warning" : "bg-danger";
  return (
    <section aria-labelledby="account-status" className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${accent}`} />
      <h1 id="account-status" className="font-serif text-[clamp(1.75rem,4vw,2.25rem)] leading-tight font-medium">
        {title}
      </h1>
      <p className="mt-3 max-w-[62ch] text-[1.05rem] leading-relaxed text-muted">{body}</p>
      {reason && reasonLabel && (
        <figure className="mt-6 rounded-xl bg-surface-2 px-5 py-4">
          <figcaption className="text-sm font-medium text-muted">{reasonLabel}</figcaption>
          <blockquote className="mt-1.5 text-[1.05rem] leading-relaxed whitespace-pre-line">{reason}</blockquote>
        </figure>
      )}
      {children}
    </section>
  );
}

export function ApplicationSummary({ profile, institutionLabel }: { profile: AccountProfile; institutionLabel: string | null }) {
  const t = useTranslations("Account.summary");
  const tc = useTranslations("Auth.fields.courseYear");
  const tf = useTranslations("Auth.fields.studyForm.options");
  const rows: [string, string | null][] = [
    [t("name"), [profile.lastName, profile.firstName, profile.patronymic].filter(Boolean).join(" ")],
    [t("username"), profile.username],
    [t("phone"), profile.phone ? formatUzPhone(profile.phone) : null],
    [t("institution"), institutionLabel],
    [t("faculty"), profile.facultyName],
    [t("specialization"), profile.specializationName],
    [t("studyForm"), profile.studyForm ? tf(profile.studyForm) : null],
    [t("course"), profile.courseYear ? tc("option", { year: profile.courseYear }) : null],
    [t("group"), profile.groupName],
  ];
  return (
    <section aria-labelledby="application-summary" className="mt-8">
      <h2 id="application-summary" className="font-serif text-xl font-medium">
        {t("title")}
      </h2>
      <dl className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows
          .filter((row): row is [string, string] => Boolean(row[1]))
          .map(([label, value]) => (
            <div key={label} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[14rem_1fr] sm:gap-6">
              <dt className="text-sm text-muted sm:text-[0.95rem]">{label}</dt>
              <dd className="break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

export function StudentHome({
  firstName,
  roles,
  staff = false,
  progress = null,
}: {
  firstName: string;
  roles: string[];
  staff?: boolean;
  /** Talaba uchun modullar bo'yicha progress (`my_progress`); null — ko'rsatilmaydi. */
  progress?: MyProgress | null;
}) {
  const t = useTranslations("Account.home");
  const tm = useTranslations("Home.modules");
  const tmentor = useTranslations("Mentor.dashboard");
  const knownRoles = roles.filter((role): role is "student" | "expert" | "tech_admin" | "admin" =>
    ["student", "expert", "tech_admin", "admin"].includes(role),
  );
  return (
    <>
      <section aria-labelledby="account-greeting">
        <h1 id="account-greeting" className="font-serif text-[clamp(2rem,5vw,2.75rem)] leading-[1.1] font-medium">
          {t("greeting", { name: firstName })}
        </h1>
        {knownRoles.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {knownRoles.map((role) => (
              <li key={role} className="rounded-full border border-line px-3 py-1 text-sm">
                {t(`roles.${role}`)}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 max-w-[62ch] text-[1.05rem] leading-relaxed text-muted">{staff ? t("staffIntro") : t("intro")}</p>
        {knownRoles.includes("admin") && (
          <Link
            href="/admin"
            className="mt-6 inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover"
          >
            {t("adminLink")}
          </Link>
        )}
        {knownRoles.includes("expert") && <p className="mt-4 text-muted">{t("expertPending")}</p>}
      </section>

      <section aria-labelledby="account-modules" className="mt-12">
        <h2 id="account-modules" className="font-serif text-2xl font-medium">
          {t("modulesTitle")}
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((module) => (
            <li key={module.code} className="flex gap-4 rounded-2xl border border-line bg-surface p-5">
              <span aria-hidden="true" className="font-serif text-[2.5rem] leading-none font-medium text-muted">
                {module.letter}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold">{tm(`${module.code}.name`)}</h3>
                {progress && module.code in progress && <ProgressLine item={progress[module.code as keyof MyProgress]} />}
                {module.code in MODULE_ROUTES ? (
                  // Bir nechta «Ochish» havolasi: ekran o'quvchisi uchun modul nomi ham (ko'rinadigan matn nom boshida — WCAG 2.5.3).
                  <Link
                    href={MODULE_ROUTES[module.code as keyof typeof MODULE_ROUTES]}
                    aria-label={`${t("openModule")}: ${tm(`${module.code}.name`)}`}
                    className="mt-1.5 inline-flex min-h-11 items-center text-[0.95rem] font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {t("openModule")}
                  </Link>
                ) : (
                  <p className="mt-1.5 inline-flex rounded-full bg-surface-2 px-2.5 py-0.5 text-sm text-muted">{t("soon")}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="account-mentor" className="mt-8 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="account-mentor" className="font-semibold">
            {tmentor("title")}
          </h2>
          <p className="mt-1 max-w-[62ch] text-[0.95rem] text-muted">{tmentor("body")}</p>
        </div>
        <Link
          href="/mentor"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60"
        >
          {tmentor("link")}
        </Link>
      </section>
    </>
  );
}

function ProgressLine({ item }: { item: MyProgress[keyof MyProgress] }) {
  const t = useTranslations("Account.home.progress");
  return (
    <div className="mt-1.5">
      <p className="text-sm text-muted">{t(item.key as "pedagogy", item.values as never)}</p>
      {item.bar && (
        // Matn sonlarni aytadi; chiziq faqat ko'rinish uchun.
        <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((item.bar.done / item.bar.total) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}
