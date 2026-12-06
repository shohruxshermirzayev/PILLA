"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribeFullscreen(callback: () => void) {
  document.addEventListener("fullscreenchange", callback);
  return () => document.removeEventListener("fullscreenchange", callback);
}
const noSubscribe = () => () => undefined;

/** Taqdimot: to'liq ekran tugmasi (brauzer ruxsat bersa) va Esc bilan chiqish havolasiga o'tish. */
export function PresentControls({ exitHref, fullscreenLabel, exitFullscreenLabel }: { exitHref: string; fullscreenLabel: string; exitFullscreenLabel: string }) {
  const supported = useSyncExternalStore(noSubscribe, () => document.fullscreenEnabled, () => false);
  const full = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement), () => false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // To'liq ekranda Esc avval brauzerning o'zi chiqaradi; oddiy rejimda — markaz sahifasiga qaytish.
      if (event.key === "Escape" && !document.fullscreenElement) window.location.assign(exitHref);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [exitHref]);
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
      className="inline-flex min-h-11 items-center rounded-full border border-white/25 px-4 text-[0.95rem] font-medium hover:border-white/50"
    >
      {full ? exitFullscreenLabel : fullscreenLabel}
    </button>
  );
}

/** Hisobot: chop etish (yoki PDF sifatida saqlash) oynasini ochadi. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary print:hidden">
      {label}
    </button>
  );
}
