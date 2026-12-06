"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  badgeCount,
  NOTIFICATIONS_CACHE_KEY,
  NOTIFICATIONS_CACHE_MS,
  NOTIFICATIONS_POLL_MS,
  NOTIFICATIONS_REFRESH_EVENT,
} from "@/lib/notifications/shared";

function readCache(): number | null {
  try {
    const raw = window.sessionStorage.getItem(NOTIFICATIONS_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { count?: unknown; at?: unknown };
    if (typeof value.count !== "number" || typeof value.at !== "number" || Date.now() - value.at > NOTIFICATIONS_CACHE_MS || value.at > Date.now()) return null;
    return value.count;
  } catch {
    return null;
  }
}

function writeCache(count: number) {
  try {
    window.sessionStorage.setItem(NOTIFICATIONS_CACHE_KEY, JSON.stringify({ count, at: Date.now() }));
  } catch {
    // Saqlash taqiqlangan (maxfiy rejim) — kesh ixtiyoriy.
  }
}

/**
 * Sarlavhadagi qo'ng'iroq: bildirishnomalar sahifasiga havola va o'qilmaganlar soni (sarlavha seansni o'qimaydi — son
 * mijozda so'raladi). Tab ichidagi 30 soniyalik kesh, sahifa ko'rinib turganda daqiqada bir yangilanadi.
 */
export function NotificationsNavLink({ className = "" }: { className?: string }) {
  const t = useTranslations("Notifications");
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stopped = false;
    const load = async (force = false) => {
      if (document.visibilityState !== "visible") return;
      const cached = force ? null : readCache();
      if (cached !== null) {
        await Promise.resolve();
        if (!stopped) setCount(cached);
        return;
      }
      try {
        const response = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!response.ok || stopped) return;
        const body = (await response.json()) as { count?: number };
        if (typeof body.count === "number") {
          writeCache(body.count);
          setCount(body.count);
        }
      } catch {
        // E'tiborsiz: belgi ixtiyoriy.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(true), NOTIFICATIONS_POLL_MS);
    const onVisible = () => void load();
    // Bildirishnomalar sahifasi aniq sonni keshga yozib, hodisa yuboradi — tarmoq so'rovisiz yangilanadi.
    const onRefresh = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, onRefresh);
    };
  }, []);
  // Nom ko'rinadigan matndan yig'iladi (WCAG 2.5.3): «Bildirishnomalar», son va ekran o'quvchi uchun «o'qilmagan».
  // Shisha sarlavhada belgi va burchakdagi son (chat havolasi bilan bir xil); nom ekran o'quvchi uchun.
  return (
    <Link
      href="/notifications"
      className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-ink transition-[background-color,border-color,box-shadow] duration-200 hover:border-white/25 hover:bg-white/[0.08] hover:shadow-[0_0_16px_-4px_rgb(154_166_255/0.45)] ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
      <span className="sr-only">{t("nav")}</span>
      {count > 0 && (
        <>
          <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-hero-gold px-1 text-[0.6875rem] leading-none font-bold text-hero-on-gold ring-2 ring-[#0d163c]">{badgeCount(count)}</span>
          <span className="sr-only">{t("unreadSr")}</span>
        </>
      )}
    </Link>
  );
}

/** Bildirishnomalar sahifasi serverdan olgan aniq sonni sarlavha belgisiga beradi (o'qildi belgisidan keyin darhol). */
export function NotificationsCountSync({ count }: { count: number }) {
  useEffect(() => {
    writeCache(count);
    window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
  }, [count]);
  return null;
}
