"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

export interface GalleryPage {
  src: string;
  alt: string;
}

/**
 * Hujjat sahifalari: kichik rasmlar to'ri va kattalashtirib ko'rish oynasi (`<dialog>`).
 *
 * JavaScript'siz ham ishlaydi: har bir rasm to'liq o'lchamdagi rasmga havola. JavaScript bilan havola oynani
 * ochadi: sahifalar orasida o'tish (tugmalar va ←/→), haqiqiy o'lchamda ko'rish, Esc bilan yopish.
 */
export function PageGallery({
  pages,
  title,
  optimize = false,
}: {
  pages: GalleryPage[];
  title: string;
  /**
   * Kichik rasmlarni Next.js rasm optimallashtiruvchisi orqali berish (faqat ochiq sahifada). Optimallashtiruvchi
   * rasmni cookie'siz oladi, shuning uchun Admin ko'radigan qoralama rasmlari uchun o'chiq qoladi.
   */
  optimize?: boolean;
}) {
  const t = useTranslations("Portfolio.gallery");
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const previousButton = useRef<HTMLButtonElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const open = (index: number, from: HTMLElement) => {
    opener.current = from;
    setCurrent(index);
    setZoomed(false);
    setIsOpen(true);
    dialog.current?.showModal();
  };

  const go = (step: number) => {
    setCurrent((index) => Math.min(pages.length - 1, Math.max(0, index + step)));
    setZoomed(false);
  };

  // Oyna ochiq paytda ←/→ fokus qayerda bo'lishidan qat'i nazar ishlaydi (fokus o'chgan tugmadan tushib qolsa ham).
  const last = pages.length - 1;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      const step = event.key === "ArrowRight" ? 1 : -1;
      setCurrent((index) => Math.min(last, Math.max(0, index + step)));
      setZoomed(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, last]);

  // Fokusdagi tugma o'chib qolsa (birinchi yoki oxirgi sahifa), fokus qo'shni tugmaga o'tadi — oynada qoladi.
  useEffect(() => {
    if (!isOpen) return;
    const focused = document.activeElement;
    if (focused === nextButton.current && current === pages.length - 1) previousButton.current?.focus();
    if (focused === previousButton.current && current === 0) nextButton.current?.focus();
  }, [current, isOpen, pages.length]);

  const page = pages[current];
  const control =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-[0.95rem] transition-colors duration-150 hover:border-muted/60 disabled:opacity-40";

  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((item, index) => (
          <li key={item.src}>
            <a
              href={item.src}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                open(index, event.currentTarget);
              }}
              className="group block overflow-hidden rounded-xl border border-line bg-surface transition-shadow duration-150 hover:shadow-[0_12px_32px_-14px_rgb(42_27_46/0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="relative block aspect-[4/3] bg-surface-2">
                <Image src={item.src} alt={item.alt} fill sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 92vw" unoptimized={!optimize} className="object-contain p-4 drop-shadow-[0_6px_12px_rgb(42_27_46/0.25)]" />
              </span>
              <span className="block border-t border-line bg-surface px-3 py-2 text-sm text-muted">
                {t("page", { page: index + 1, total: pages.length })}
              </span>
            </a>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label={title}
        className="m-0 h-dvh max-h-none w-dvw max-w-none bg-bg p-0 text-ink backdrop:bg-black/70"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onClose={() => {
          setIsOpen(false);
          opener.current?.focus();
        }}
      >
        {page && (
          <div className="flex h-full flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
              <p className="font-medium" aria-live="polite">
                {t("page", { page: current + 1, total: pages.length })}
              </p>
              <div className="flex flex-wrap gap-2">
                <button ref={previousButton} type="button" className={control} onClick={() => go(-1)} disabled={current === 0} aria-label={t("previous")}>
                  ←
                </button>
                <button ref={nextButton} type="button" className={control} onClick={() => go(1)} disabled={current === pages.length - 1} aria-label={t("next")}>
                  →
                </button>
                <button type="button" className={control} onClick={() => setZoomed((value) => !value)} aria-pressed={zoomed}>
                  {zoomed ? t("fit") : t("actualSize")}
                </button>
                <button type="button" className={control} onClick={() => dialog.current?.close()}>
                  {t("close")}
                </button>
              </div>
            </div>
            <div className={`flex-1 overflow-auto p-4 ${zoomed ? "" : "flex items-center justify-center"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- to'liq o'lchamdagi sahifa */}
              <img src={page.src} alt={page.alt} className={zoomed ? "max-w-none bg-white" : "max-h-full max-w-full bg-white object-contain"} />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
