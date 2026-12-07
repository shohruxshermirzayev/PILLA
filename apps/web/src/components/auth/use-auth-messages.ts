"use client";

import { useTranslations } from "next-intl";
import { FIELD_LENGTHS } from "@/lib/auth/field-limits";
import { type FormState, minutesUntilRetry } from "@/lib/auth/form-state";

/** Kalit oldindan ma'lum bo'lmagan tarjima chaqiruvi (maydon va xato kodi birikmasi). */
type DynamicTranslator = {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
};

/**
 * Server qaytargan xato kodlarini foydalanuvchi tilidagi matnga aylantiradi.
 * Avval maydonga xos matn (`fieldErrors.password.too_short`), bo'lmasa umumiy matn (`fieldErrors.too_short`).
 */
export function useAuthMessages() {
  const fieldErrors = useTranslations("Auth.fieldErrors") as unknown as DynamicTranslator;
  const errors = useTranslations("Auth.errors");

  const fieldError = (field: string, code: string | undefined): string | undefined => {
    if (!code) return undefined;
    if (fieldErrors.has(`${field}.${code}`)) return fieldErrors(`${field}.${code}`);
    if (code === "too_short" || code === "too_long") {
      const limits = FIELD_LENGTHS[field] ?? { min: 1, max: 1 };
      return fieldErrors(code, { min: limits.min, max: limits.max });
    }
    return fieldErrors.has(code) ? fieldErrors(code) : fieldErrors("invalid");
  };

  const formError = (state: FormState): string | undefined => {
    switch (state.code) {
      case undefined:
        return undefined;
      case "RATE_LIMITED":
        return errors("RATE_LIMITED", { minutes: minutesUntilRetry(state.retryAfterSeconds) });
      case "INVALID_CREDENTIALS":
      case "INVALID_RECOVERY":
      case "EMAIL_NOT_VERIFIED":
      case "EMAIL_UNAVAILABLE":
      case "RECOVERY_LINK_INVALID":
      case "UNAVAILABLE":
      case "INTERNAL":
        return errors(state.code);
      default:
        return errors("INVALID_INPUT");
    }
  };

  return { fieldError, formError };
}
