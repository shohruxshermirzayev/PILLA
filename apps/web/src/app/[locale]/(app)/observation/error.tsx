"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { pageClass, primaryButton, quietButton, titleClass } from "@/components/observation/ui";
import { Link } from "@/i18n/navigation";

/**
 * P moduli bo'limidagi kutilmagan xato (sahifani chizishda). Xato sababi foydalanuvchiga ko'rsatilmaydi: faqat qayta
 * urinish va bosh sahifaga qaytish. Server xatolari jurnalda `digest` bo'yicha topiladi.
 */
export default function ObservationError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Observation");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[pilla-web] observation.render${digest ? `: ${digest}` : ""}`);
  }, [error]);
  return (
    <div className={pageClass}>
      <h1 ref={heading} tabIndex={-1} className={titleClass}>
        {t("errors.unavailableTitle")}
      </h1>
      <p role="alert" className="mt-3 max-w-[60ch] text-muted">
        {t("errors.unavailable")}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" className={primaryButton} onClick={() => retry()}>
          {t("workspace.retry")}
        </button>
        <Link href="/observation" className={quietButton}>
          {t("nav.home")}
        </Link>
      </div>
    </div>
  );
}
