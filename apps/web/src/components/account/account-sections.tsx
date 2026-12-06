import { MODULES } from "@pilla/shared";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { formatUzPhone } from "@pilla/shared";
import { Link } from "@/i18n/navigation";
import type { AccountProfile } from "@/lib/account";
import type { RecentActivity } from "@/lib/progress";
import { growthOf, type MyProgress, type NextStep } from "@/lib/progress-shared";
import { DashboardToday } from "./dashboard-today";
import { GrowthPath } from "./growth-path";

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
    <section aria-labelledby="account-status" className="relative overflow-hidden card p-6 sm:p-8">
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

/**
 * Ariza (shaxsiy) ma'lumotlari — faqat o'qish uchun. Ariza kutilayotganda «Ariza ma'lumotlari», tasdiqlangan hisobda
 * «Shaxsiy ma'lumotlar» (`#personal`, sarlavhadagi profil menyusidan).
 */
export function ApplicationSummary({
  profile,
  institutionLabel,
  title,
  headingId = "application-summary",
  sectionId,
}: {
  profile: AccountProfile;
  institutionLabel: string | null;
  title?: string;
  headingId?: string;
  sectionId?: string;
}) {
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
    <section id={sectionId} aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="font-serif text-xl font-medium">
        {title ?? t("title")}
      </h2>
      <dl className="mt-4 divide-y divide-line card">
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
  steps = null,
  activity = null,
}: {
  firstName: string;
  roles: string[];
  staff?: boolean;
  /** Talaba uchun modullar bo'yicha progress (`my_progress`); null — ko'rsatilmaydi. */
  progress?: MyProgress | null;
  /** Talaba uchun keyingi qadamlar (`my_progress` sonlaridan); null — bo'lim ko'rsatilmaydi. */
  steps?: NextStep[] | null;
  /** So'nggi bildirishnomalar va o'qilmaganlar; null — bo'lim ko'rsatilmaydi. */
  activity?: RecentActivity | null;
}) {
  const t = useTranslations("Account.home");
  const tm = useTranslations("Home.modules");
  const tmentor = useTranslations("Mentor.dashboard");
  const knownRoles = roles.filter((role): role is "student" | "expert" | "tech_admin" | "admin" =>
    ["student", "expert", "tech_admin", "admin"].includes(role),
  );
  const growth = progress ? growthOf(progress) : null;
  const student = knownRoles.includes("student");
  // Bildirishnomalar va xabarlar — «So'nggi faollik» bo'limida; bu yerda faqat talabaning tez-tez ochadigan ishlari.
  const quick: { href: string; label: string }[] = [
    ...(student
      ? [
          { href: "/linguistics/essays", label: t("quick.essays") },
          { href: "/practice", label: t("quick.portfolio") },
        ]
      : []),
    ...(activity ? [] : [{ href: "/notifications", label: t("quick.notifications") }, { href: "/messages", label: t("quick.messages") }]),
  ];
  return (
    <>
      {/* Lojuvard girih yuzasi: salomlashuv va (talaba uchun) rivojlanish yo'li — sahifaning yagona urg'usi. */}
      <section aria-labelledby="account-greeting" className="girih-surface overflow-hidden rounded-[var(--radius-panel)] px-6 py-8 sm:px-10 sm:py-10">
        <div className={`grid gap-10 ${growth ? "lg:grid-cols-[1.1fr_1fr] lg:items-center" : ""}`}>
          <div className="min-w-0">
            <h1 id="account-greeting" className="font-serif text-[clamp(2rem,5vw,2.75rem)] leading-[1.1] font-medium break-words text-hero-ink">
              {t("greeting", { name: firstName })}
            </h1>
            {knownRoles.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {knownRoles.map((role) => (
                  <li key={role} className="rounded-full border border-white/25 px-3 py-0.5 text-sm text-hero-ink">
                    {t(`roles.${role}`)}
                  </li>
                ))}
              </ul>
            )}
            <p className="on-girih-muted mt-4 max-w-[58ch] text-[1.05rem] leading-relaxed">{staff ? t("staffIntro") : t("intro")}</p>
            {knownRoles.includes("admin") && (
              <Link href="/admin" className="btn btn-lg mt-6 bg-hero-gold text-hero-on-gold hover:bg-hero-gold-hover">
                {t("adminLink")}
              </Link>
            )}
            {knownRoles.includes("expert") && <p className="on-girih-muted mt-4">{t("expertPending")}</p>}
          </div>
          {growth && <GrowthPath stage={growth.stage} active={growth.active} />}
        </div>
      </section>

      {activity && <DashboardToday steps={student ? steps : null} activity={activity} />}

      <section aria-labelledby="account-modules" className="mt-12">
        <h2 id="account-modules" className="font-serif text-2xl font-medium">
          {t("modulesTitle")}
        </h2>
        {/*
          Butun kartochka — bitta havola (ichida boshqa bosiladigan element yo'q): harf, nom yoki bo'sh joy — qayerini bosish
          farqsiz. Nomi — modul nomi (aria-labelledby), holat qatori — tavsif (aria-describedby). Hover: biroz ko'tariladi,
          chegara va fon oltin tomon yorishadi; bosilganda yumshoq «botadi»; harakatni kamaytirish sozlamasida faqat rang.
        */}
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {MODULES.map((module) => {
            const href = module.code in MODULE_ROUTES ? MODULE_ROUTES[module.code as keyof typeof MODULE_ROUTES] : null;
            const item = progress && module.code in progress ? progress[module.code as keyof MyProgress] : null;
            const nameId = `module-${module.code}-name`;
            const detailId = `module-${module.code}-detail`;
            const body = (
              <>
                <span
                  aria-hidden="true"
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface-2 font-serif text-[2rem] leading-none font-semibold text-gold-ink transition-colors duration-200 group-hover:bg-[color-mix(in_srgb,var(--accent)_16%,var(--surface-2))] lg:h-16 lg:w-16 lg:text-[2.5rem]"
                >
                  {module.letter}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 id={nameId} className="leading-snug font-semibold">
                    {tm(`${module.code}.name`)}
                  </h3>
                  <div id={detailId}>
                    {item && <ProgressLine item={item} />}
                    {!href && <p className="badge mt-1.5 text-muted">{t("soon")}</p>}
                  </div>
                </div>
              </>
            );
            return (
              <li key={module.code} className="flex">
                {href ? (
                  <Link
                    href={href}
                    aria-labelledby={nameId}
                    aria-describedby={item ? detailId : undefined}
                    className="group card flex w-full cursor-pointer gap-4 p-5 transition-[transform,border-color,background-color,box-shadow] duration-200 ease-(--ease-silk) hover:-translate-y-1 hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--border))] hover:bg-[color-mix(in_srgb,var(--accent)_5%,var(--surface))] hover:shadow-[0_18px_40px_-28px_rgb(var(--shadow)/0.55)] focus-visible:-translate-y-1 focus-visible:outline-offset-4 active:translate-y-0 active:scale-[0.985] active:shadow-none active:duration-100 motion-reduce:transform-none motion-reduce:transition-colors lg:flex-col"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="card flex w-full gap-4 p-5 lg:flex-col">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {quick.length > 0 && (
        <section aria-labelledby="account-quick" className="mt-10">
          <h2 id="account-quick" className="font-serif text-xl font-medium">
            {t("quick.title")}
          </h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {quick.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="btn btn-secondary">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="account-mentor" className="card relative mt-8 flex flex-col gap-4 overflow-hidden p-5 sm:flex-row sm:items-center sm:justify-between">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-[linear-gradient(180deg,var(--firuza),var(--accent))]" />
        <div>
          <h2 id="account-mentor" className="font-semibold">
            {tmentor("title")}
          </h2>
          <p className="mt-1 max-w-[62ch] text-[0.95rem] text-muted">{tmentor("body")}</p>
        </div>
        <Link href="/mentor" className="btn btn-secondary shrink-0">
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
        <div aria-hidden="true" className="silk-track mt-2">
          <div className="silk-fill" style={{ width: `${Math.round((item.bar.done / item.bar.total) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}
