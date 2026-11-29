"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { THEMES, THEME_STORAGE_KEY, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();

function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    // Brauzer xotirasi yopiq bo'lsa (masalan, maxfiy rejimda) tizim sozlamasi ishlatiladi.
    return "system";
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function applyTheme(theme: Theme) {
  try {
    if (theme === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Saqlab bo'lmasa ham mavzu shu sahifada o'zgaradi.
  }
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}

const ICONS: Record<Theme, React.ReactNode> = {
  system: (
    <>
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M8.5 20h7M12 16.5V20" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </>
  ),
  dark: <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />,
};

function ThemeIcon({ theme }: { theme: Theme }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[theme]}
    </svg>
  );
}

/**
 * Mavzu tanlovi: tizim, yorug', qorong'i. Tanlov shu brauzerda saqlanadi.
 * `compact` — sarlavhadagi belgilar; `list` — telefon panelidagi yozuvli tugmalar
 * (bosiladigan maydon 44 px dan kichik emas).
 */
export function ThemeToggle({ variant = "compact" }: { variant?: "compact" | "list" }) {
  const t = useTranslations("Theme");
  // Serverda tanlov noma'lum: "tizim" deb chiziladi va brauzerda aniqlanadi.
  const current = useSyncExternalStore<Theme>(subscribe, readTheme, () => "system");

  if (variant === "list") {
    return (
      <div role="radiogroup" aria-label={t("label")} className="grid grid-cols-3 gap-1">
        {THEMES.map((theme) => {
          const selected = theme === current;
          return (
            <button
              key={theme}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => applyTheme(theme)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs leading-tight transition-colors duration-150 ${
                selected ? "bg-surface-2 font-medium" : "text-muted hover:text-ink"
              }`}
            >
              <ThemeIcon theme={theme} />
              {t(theme)}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div role="radiogroup" aria-label={t("label")} className="flex items-center rounded-full border border-line p-0.5">
      {THEMES.map((theme) => {
        const selected = theme === current;
        return (
          <button
            key={theme}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={t(theme)}
            title={t(theme)}
            onClick={() => applyTheme(theme)}
            className={`grid h-9 w-9 place-items-center rounded-full transition-colors duration-150 ${
              selected ? "bg-ink text-bg" : "text-muted hover:text-ink"
            }`}
          >
            <ThemeIcon theme={theme} />
          </button>
        );
      })}
    </div>
  );
}
