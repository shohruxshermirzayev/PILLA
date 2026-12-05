"use client";

import { useTranslations } from "next-intl";

/** Brauzerning chop etish oynasi (PDF sifatida saqlash ham shu yerdan). */
export function PrintButton() {
  const t = useTranslations("Practice.print");
  return (
    <button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 font-medium print:hidden">
      {t("button")}
    </button>
  );
}
