"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { FormMessage } from "@/components/forms/fields";

const subscribe = () => () => undefined;

/**
 * "Arizangiz yuborildi" xabari (ro'yxatdan o'tgach avtomatik kirish bo'lmagan holat, `?registered=1`).
 * Manzil so'rovi brauzerda o'qiladi: sahifa to'liq oldindan tayyorlangan bo'lib qoladi va kirish formasi
 * JavaScript'siz ham xato xabarini ko'rsatadi.
 */
export function RegisteredNotice() {
  const t = useTranslations("Auth.login");
  const registered = useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(window.location.search).get("registered") === "1",
    () => false,
  );
  if (!registered) return null;
  return (
    <div className="mb-6">
      <FormMessage tone="success">{t("registered")}</FormMessage>
    </div>
  );
}
