import type { ReactNode } from "react";

/**
 * Kirish va ro'yxatdan o'tish sahifalarining qobig'i: sarlavha, qisqa izoh va forma yuzasi.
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
    <div className={`mx-auto w-full px-5 py-12 sm:px-8 sm:py-16 ${width === "wide" ? "max-w-3xl" : "max-w-lg"}`}>
      <h1 className="font-serif text-[clamp(2rem,5vw,2.75rem)] leading-[1.1] font-medium tracking-[-0.01em] text-balance">{title}</h1>
      {intro && <p className="mt-4 max-w-[60ch] text-[1.05rem] leading-relaxed text-muted">{intro}</p>}
      <div className="mt-8 rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgb(var(--shadow)/0.06),0_16px_40px_-24px_rgb(var(--shadow)/0.22)] sm:p-8">
        {children}
      </div>
      {footer && <p className="mt-6 text-center text-[0.95rem] text-muted">{footer}</p>}
    </div>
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
