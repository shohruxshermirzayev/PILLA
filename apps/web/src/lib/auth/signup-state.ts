import type { FormState } from "./form-state";
import type { RegistrationField } from "./registration-schema";

/**
 * Ro'yxatdan o'tish bosqichlari: email → kod → ma'lumotlar. Bosqich forma amali holatida (useActionState) yuradi:
 * JavaScript'siz ham server javobi keyingi bosqichni chizadi. Chipta faqat httpOnly cookie'da — holatda emas.
 * `email` va `verified` faqat ko'rsatish uchun: arizada email bazada chiptadan olinadi.
 */
export type SignupStage = "email" | "code" | "details";
export type SignupField = RegistrationField | "code";

export interface SignupState extends FormState<SignupField> {
  stage: SignupStage;
  email?: string;
  verified?: boolean;
  /** Yangi kod yuborildi (eski kod yopildi). */
  resent?: boolean;
}

export const initialSignupState: SignupState = { attempt: 0, stage: "email" };
