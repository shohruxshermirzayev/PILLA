"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";

/**
 * Sahifani chizishda kutilmagan xato (masalan, baza yoki server javob bermadi — audit M1). Sabab foydalanuvchiga
 * ko'rsatilmaydi: qayta urinish va bosh sahifa. Server jurnalida xato `digest` bo'yicha topiladi.
 */
export function RouteError({ error, retry, scope }: { error: unknown; retry: () => void; scope: string }) {
  const t = useTranslations("ErrorPage");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[pilla-web] ${scope}.render${digest ? `: ${digest}` : ""}`);
  }, [error, scope]);
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-16 sm:px-8">
      <h1 ref={heading} tabIndex={-1} className="font-serif text-3xl leading-tight font-medium outline-none">
        {t("title")}
      </h1>
      <p role="alert" className="mt-4 max-w-[60ch] text-lg text-muted">
        {t("description")}
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover"
        >
          {t("retry")}
        </button>
        <Link href="/" className="inline-flex min-h-12 items-center rounded-full border border-line px-6 font-medium hover:border-muted/60">
          {t("home")}
        </Link>
      </div>
    </div>
  );
}
