"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { describedBy, FieldFrame, inputClass } from "@/components/forms/fields";
import { useAuthMessages } from "./use-auth-messages";

type Check = { state: "idle" | "checking" | "available" } | { state: "unavailable"; reason: string };

/** Kiritish to'xtagach shuncha vaqtdan keyin tekshiriladi: har bir harfga so'rov yuborilmaydi. */
const CHECK_DELAY_MS = 450;

/**
 * Foydalanuvchi nomi maydoni: yozib bo'lingach nom bandligi tekshiriladi (`/api/auth/username-available`).
 * Tekshiruv qulaylik uchun: yakuniy tekshiruvni ariza yuborilganda server qiladi. Tekshiruv ishlamasa
 * (tarmoq, chegara) xabar ko'rsatilmaydi.
 */
export function UsernameField({ id, defaultValue, error }: { id: string; defaultValue?: string; error?: string }) {
  const t = useTranslations("Auth.fields.username");
  const { fieldError } = useAuthMessages();
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current?.abort();
    },
    [],
  );

  const onChange = (value: string) => {
    clearTimeout(timer.current);
    request.current?.abort();
    const username = value.trim();
    if (username.length < 3) {
      setCheck({ state: "idle" });
      return;
    }
    setCheck({ state: "checking" });
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const response = await fetch(`/api/auth/username-available?username=${encodeURIComponent(username)}`, {
          signal: controller.signal,
        });
        if (!response.ok) return setCheck({ state: "idle" });
        const body = (await response.json()) as { available: boolean; reason?: string };
        setCheck(body.available ? { state: "available" } : { state: "unavailable", reason: body.reason ?? "invalid" });
      } catch {
        if (!controller.signal.aborted) setCheck({ state: "idle" });
      }
    }, CHECK_DELAY_MS);
  };

  const shownError = check.state === "unavailable" ? fieldError("username", check.reason) : check.state === "available" ? undefined : error;
  const status =
    check.state === "checking" ? (
      <p className="mt-1.5 text-sm text-muted">{t("checking")}</p>
    ) : check.state === "available" ? (
      <p className="mt-1.5 flex items-center gap-1.5 text-sm text-success">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
          <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {t("available")}
      </p>
    ) : null;

  return (
    <FieldFrame id={id} label={t("label")} hint={t("hint")} error={shownError} status={status} className="sm:col-span-2">
      <input
        id={id}
        name="username"
        className={inputClass}
        defaultValue={defaultValue}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("placeholder")}
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={30}
        required
        aria-invalid={shownError ? true : undefined}
        aria-describedby={describedBy(id, { hint: "hint", error: shownError, status: true })}
      />
    </FieldFrame>
  );
}
