"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { FormMessage } from "@/components/forms/fields";

const subscribe = () => () => undefined;

/**
 * "Arizangiz yuborildi" (`?registered=1`) va "parol yangilandi" (`?recovered=1`) xabarlari.
 * Manzil so'rovi brauzerda o'qiladi: sahifa to'liq oldindan tayyorlangan bo'lib qoladi va kirish formasi
 * JavaScript'siz ham xato xabarini ko'rsatadi.
 */
export function RegisteredNotice() {
  const t = useTranslations("Auth.login");
  const notice = useSyncExternalStore(
    subscribe,
    () => {
      const query = new URLSearchParams(window.location.search);
      if (query.get("registered") === "1") return "registered";
      if (query.get("recovered") === "1") return "recovered";
      return query.get("mfaReset") === "1" ? "mfaReset" : null;
    },
    () => null,
  );
  if (!notice) return null;
  return (
    <div className="mb-6">
      <FormMessage tone="success">{t(notice)}</FormMessage>
    </div>
  );
}
