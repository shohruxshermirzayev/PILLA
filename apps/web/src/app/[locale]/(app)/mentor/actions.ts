"use server";

import { askMentor } from "@/lib/ai/mentor";
import { isMentorLevel, MENTOR_QUESTION_MAX, type MentorAnswer, type MentorFailure, type MentorLevel } from "@/lib/ai/mentor-shared";
import { requireChatUser } from "@/lib/chat/server";
import { resolveScript } from "@/lib/linguistics/script-pref";
import { transliterate } from "@/lib/linguistics/scripts";

export type MentorState =
  | { status: "idle"; question: string; level: MentorLevel }
  | { status: "error"; question: string; level: MentorLevel; reason: MentorFailure | "question" }
  | { status: "done"; question: string; level: MentorLevel; value: MentorAnswer };

/** Savol yuboriladi; foydalanuvchi faol va MFA talabi bajarilgan bo'lishi shart (chat bilan bir xil talab). */
export async function askMentorAction(_prev: MentorState, formData: FormData): Promise<MentorState> {
  const locale = String(formData.get("locale") ?? "uz");
  const question = String(formData.get("question") ?? "").trim();
  const rawLevel = formData.get("level");
  const level: MentorLevel = isMentorLevel(rawLevel) ? rawLevel : "intermediate";
  const access = await requireChatUser(locale);
  if ("unavailable" in access) return { status: "error", question, level, reason: "unavailable" };
  if (question.length < 3 || question.length > MENTOR_QUESTION_MAX) return { status: "error", question, level, reason: "question" };
  const outcome = await askMentor(access.userId, question, level);
  if (!outcome.ok) return { status: "error", question, level, reason: outcome.reason };
  return { status: "done", question, level, value: await inScript(outcome.value, locale) };
}

/**
 * L moduli: talaba tanlagan o'quv yozuvi (kirill / yangi lotin) — mentor javobi ham shu yozuvda. Faqat o'zbekcha
 * interfeysda: rus va ingliz tilidagi javob o'girilmaydi (lotin harflari kirillga aylanib, matn buzilardi).
 */
async function inScript(value: MentorAnswer, locale: string): Promise<MentorAnswer> {
  if (locale !== "uz" && locale !== "uz-Cyrl") return value;
  const script = await resolveScript(locale);
  if (script === "latn") return value;
  const convert = (text: string) => transliterate(text, script);
  return {
    ...value,
    answer: convert(value.answer),
    unsourcedClaims: value.unsourcedClaims.map(convert),
    warnings: value.warnings.map(convert),
    openQuestions: value.openQuestions.map(convert),
    script,
  };
}
