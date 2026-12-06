import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";

/**
 * Kirish, ro'yxatdan o'tish va parolni tiklash sahifalarining qobig'i. Keng ekranda chapda lojuvard girih paneli
 * (brend hikoyasi: qurt → pilla → kapalak), o'ngda forma; telefonda faqat forma (diqqat bitta vazifada).
 * Formalar shishasimon emas — to'liq yuza (docs/UX_UI_DESIGN_SYSTEM.md §3).
 */
export function AuthPage({
  title,
  intro,
  width = "narrow",
  footer,
  children,
}: {
  title: string;
  intro?: string;
  width?: "narrow" | "wide";
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={`mx-auto grid w-full max-w-6xl gap-10 px-5 py-10 sm:px-8 sm:py-14 lg:items-start ${
        width === "wide" ? "lg:grid-cols-[20rem_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,32rem)] lg:gap-16"
      }`}
    >
      <AuthStory />
      <div className={`mx-auto w-full min-w-0 ${width === "wide" ? "max-w-3xl" : "max-w-lg"}`}>
        <h1 className="font-serif text-[clamp(2rem,5vw,2.75rem)] leading-[1.1] font-medium tracking-[-0.01em] text-balance">{title}</h1>
        {intro && <p className="mt-4 max-w-[60ch] text-[1.05rem] leading-relaxed text-muted">{intro}</p>}
        <div className="card-raised mt-8 p-5 sm:p-8">{children}</div>
        {footer && <p className="mt-6 text-center text-[0.95rem] text-muted">{footer}</p>}
      </div>
    </div>
  );
}

/** Brend hikoyasi paneli (faqat keng ekranda; bezak qismlari ekran o'quvchidan yashirin). */
function AuthStory() {
  const t = useTranslations("Auth.shell");
  return (
    <aside className="girih-surface hidden overflow-hidden rounded-[var(--radius-panel)] p-8 lg:block">
      <LogoMark className="h-16 w-16 [--accent:var(--hero-gold)] [--firuza:var(--hero-firuza)]" />
      <p className="mt-8 font-serif text-[1.75rem] leading-tight font-medium text-hero-ink">{t("title")}</p>
      <p className="on-girih-muted mt-4 leading-relaxed">{t("body")}</p>
      <p aria-hidden="true" className="mt-8 font-serif text-2xl tracking-[0.5em] text-hero-gold">
        PILLA
      </p>
    </aside>
  );
}

/** Forma yuklanayotganda: maydonlar o'rnida bo'sh qatorlar (o'lchami forma bilan bir xil, sahifa sakramaydi). */
export function FormSkeleton({ rows = 6, label }: { rows?: number; label: string }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-6">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} aria-hidden="true">
          <div className="h-4 w-32 rounded bg-surface-2" />
          <div className="mt-2 h-12 rounded-[10px] bg-surface-2" />
        </div>
      ))}
    </div>
  );
}
