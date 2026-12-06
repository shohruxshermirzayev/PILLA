"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Sarlavhadagi profil menyusi. Tugma — foydalanuvchi avatari (keng ekranda ism va rol bilan, `trigger`); panel —
 * kompyuterda (≥ 1024 px) o'ng tomonda ixcham ro'yxat, tor ekranda sarlavha ostidagi to'liq kenglikdagi panel
 * (u yerda modullar ro'yxati ham bor).
 *
 * Yopiladi: Escape (fokus tugmaga qaytadi), panel tashqarisiga bosish, panel ichidagi havolani bosish (shu sahifadagi
 * langar ham), boshqa sahifaga o'tish. Panel yopiq bo'lsa `hidden` — ichidagi havolalar Tab bilan o'tilmaydi.
 */
export function HeaderMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  // Boshqa sahifaga o'tilganda menyu yopiladi (havola bosilgan bo'lsa ham, «Orqaga» bo'lsa ham).
  if (open && openedAt !== pathname) {
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpenedAt(pathname);
          setOpen((value) => !value);
        }}
        className="group inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.04] p-1.5 text-ink transition-[background-color,border-color,box-shadow] duration-200 hover:border-white/25 hover:bg-white/[0.08] hover:shadow-[0_0_16px_-4px_rgb(217_181_98/0.45)] aria-expanded:border-white/30 aria-expanded:bg-white/[0.1] lg:pr-2.5 min-[90rem]:pr-3"
      >
        {trigger}
        <svg viewBox="0 0 24 24" className="hidden h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-aria-expanded:rotate-180 lg:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id={panelId}
        hidden={!open}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a")) setOpen(false);
        }}
        className="nav-glass-panel absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem-var(--bottom-nav-h))] overflow-y-auto overscroll-contain border-x-0 p-4 sm:px-6 md:max-h-[calc(100dvh-4rem-var(--bottom-nav-h))] lg:inset-x-auto lg:top-[calc(100%+0.75rem)] lg:right-0 lg:w-80 lg:rounded-2xl lg:border-x lg:p-3"
      >
        {children}
      </div>
    </div>
  );
}
