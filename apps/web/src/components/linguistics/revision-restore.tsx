"use client";

import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { type LinguisticsActionState, restoreRevisionAction } from "@/app/[locale]/(app)/linguistics/actions";
import type { RevisionKind } from "@/lib/linguistics/server";
import { primaryButton, quietButton, smallButton } from "./ui";

/**
 * «Shu versiyani tiklash»: ikki bosqichli tasdiq (sahifa ichida, dialog oynasisiz). Tiklangach muharrir sahifasi
 * yangilanadi; boshqa oynada o'zgargan bo'lsa (eskirgan reviziya) — tushunarli xabar.
 */
export function RestoreRevisionButton({ locale, kind, id, revision, current }: { locale: string; kind: RevisionKind; id: string; revision: number; current: number }) {
  const t = useTranslations("Linguistics.history");
  const tErrors = useTranslations("Linguistics.errors");
  const [state, action, pending] = useActionState<LinguisticsActionState, FormData>(restoreRevisionAction, { attempt: 0 });
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);
  const submit = () => {
    const data = new FormData();
    data.set("locale", locale);
    data.set("kind", kind);
    data.set("id", id);
    data.set("revision", String(revision));
    data.set("current", String(current));
    startTransition(() => action(data));
  };
  return (
    <div className="grid gap-2">
      {!confirming ? (
        <div>
          <button type="button" className={smallButton} onClick={() => setConfirming(true)}>
            {t("restore")}
          </button>
        </div>
      ) : (
        <div role="group" aria-label={t("restoreConfirmLabel", { revision })} className="grid gap-2 rounded-lg border border-line bg-surface-2 px-3 py-3">
          <p className="text-[0.95rem]">{t("restoreConfirm", { revision })}</p>
          <div className="flex flex-wrap gap-2">
            <button ref={confirmRef} type="button" disabled={pending} className={primaryButton} onClick={submit}>
              {pending ? t("restoring") : t("restoreYes")}
            </button>
            <button type="button" disabled={pending} className={quietButton} onClick={() => setConfirming(false)}>
              {t("restoreCancel")}
            </button>
          </div>
        </div>
      )}
      {state.error && (
        <p role="alert" className="text-[0.95rem] text-danger">
          {state.error === "stale" ? t("restoreStale") : state.error === "invalidState" ? t("restoreNotDraft") : tErrors(state.error)}
        </p>
      )}
    </div>
  );
}
