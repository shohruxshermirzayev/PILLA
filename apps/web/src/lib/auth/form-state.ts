import type { AuthErrorCode, AuthFailure } from "./result";

/**
 * Forma amali (server action) qaytaradigan holat. Xato kod bilan; matnni forma foydalanuvchi tilida
 * ko'rsatadi. `values` — xatodan keyin forma qayta to'ldirilishi uchun kiritilgan qiymatlar (parollarsiz).
 * `attempt` har bir yuborishda o'zgaradi: forma shu qiymat bilan qayta chiziladi.
 */
export interface FormState<Field extends string = string> {
  attempt: number;
  code?: AuthErrorCode;
  fields?: Partial<Record<Field, string>>;
  retryAfterSeconds?: number;
  attemptsLeft?: number;
  values?: Partial<Record<Field, string>>;
}

export const initialFormState: FormState = { attempt: 0 };

/** Formadagi matn qiymati: fayl yoki yo'q qiymat bo'sh satrga aylanadi. */
export function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function stateFromFailure<Field extends string>(
  previous: FormState<Field>,
  failure: AuthFailure<Field>,
  values: Partial<Record<Field, string>>,
): FormState<Field> {
  return {
    attempt: previous.attempt + 1,
    code: failure.code,
    fields: failure.fields,
    retryAfterSeconds: failure.retryAfterSeconds,
    attemptsLeft: failure.attemptsLeft,
    values,
  };
}

/** Qayta urinishgacha qolgan vaqt, daqiqada (kamida 1). */
export function minutesUntilRetry(seconds: number | undefined): number {
  return Math.max(1, Math.ceil((seconds ?? 60) / 60));
}
