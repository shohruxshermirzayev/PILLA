"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";

/**
 * Sarlavha menyusi: kompyuterda (≥ 1024 px) — profil tugmasi va o'ng tomonda ochiladigan panel; tor ekranda — «Menyu»
 * tugmasi va sarlavha ostidagi to'liq kenglikdagi panel. Bitta tugma: ko'rinishi va nomi ekran kengligiga qarab
 * almashadi (`profileLabel` / `menuLabel`; yashirin nom `display: none` bilan hisobga olinmaydi).
 *
 * Yopiladi: Escape (fokus tugmaga qaytadi), panel tashqarisiga bosish, boshqa sahifaga o'tish. Panel yopiq bo'lsa
 * `hidden` — ichidagi havolalar Tab bilan o'tilmaydi va ekran o'quvchiga ko'rinmaydi.
 */
export function HeaderMenu({ profileLabel, menuLabel, children }: { profileLabel: string; menuLabel: string; children: ReactNode }) {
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
        className="group inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 text-ink transition-[background-color,border-color,box-shadow] duration-200 hover:border-white/25 hover:bg-white/[0.08] hover:shadow-[0_0_16px_-4px_rgb(154_166_255/0.45)] aria-expanded:border-white/30 aria-expanded:bg-white/[0.1] lg:pr-2 lg:pl-1.5"
      >
        {/* Tor ekran: uch chiziq / yopish belgisi. */}
        <svg viewBox="0 0 24 24" className="h-5 w-5 lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span className="sr-only lg:hidden">{menuLabel}</span>
        {/* Kompyuter: profil belgisi va ochilish o'qi. */}
        <span aria-hidden="true" className="hidden h-8 w-8 place-items-center rounded-full bg-[linear-gradient(135deg,var(--hero-gold),#b8923f)] text-hero-on-gold lg:grid">
          <svg viewBox="0 0 24 24" className="h-[1.1rem] w-[1.1rem]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
            <circle cx="12" cy="8.5" r="3.5" />
            <path d="M5 19.5c1.4-3.2 4-4.8 7-4.8s5.6 1.6 7 4.8" />
          </svg>
        </span>
        <span className="sr-only hidden lg:inline">{profileLabel}</span>
        <svg viewBox="0 0 24 24" className="hidden h-4 w-4 text-muted transition-transform duration-200 group-aria-expanded:rotate-180 lg:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="nav-glass-panel absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem-var(--bottom-nav-h))] overflow-y-auto overscroll-contain border-x-0 p-4 sm:px-6 md:max-h-[calc(100dvh-4rem-var(--bottom-nav-h))] lg:inset-x-auto lg:top-[calc(100%+0.75rem)] lg:right-0 lg:w-80 lg:rounded-2xl lg:border-x lg:p-3"
      >
        {children}
      </div>
    </div>
  );
}
