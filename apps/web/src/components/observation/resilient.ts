import { unstable_rethrow } from "next/navigation";

/**
 * Server amali tarmoq uzilishi yoki server xatosi bilan tashlansa (`throw`), `useActionState` xatoni eng yaqin xato
 * chegarasiga uzatadi va forma (kiritilgan matn bilan) yo'qoladi. Bu o'ram xatoni oddiy natijaga aylantiradi:
 * forma joyida qoladi, «Amal bajarilmadi» xabari chiqadi, kiritilgan qiymatlar `values` da qaytadi. Muvaffaqiyatli amal
 * redirect qilsa (Next amal promise'ini redirect xatosi bilan rad etadi), u xato deb hisoblanmaydi.
 */
export function resilient<S extends { attempt: number; error?: unknown; values?: Record<string, string> }>(
  action: (previous: S, formData: FormData) => Promise<S>,
): (previous: S, formData: FormData) => Promise<S> {
  return async (previous, formData) => {
    try {
      return await action(previous, formData);
    } catch (error) {
      // Next.js'ning ichki xatolari (redirect, notFound) — bu muvaffaqiyat yoki boshqa sahifaga o'tish: qayta tashlanadi.
      unstable_rethrow(error);
      const values: Record<string, string> = {};
      for (const [name, value] of formData.entries()) if (typeof value === "string") values[name] = value;
      return { ...previous, attempt: previous.attempt + 1, error: "failed", saved: undefined, values } as S;
    }
  };
}
