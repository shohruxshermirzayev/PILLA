"use server";

import { askMentor } from "@/lib/ai/mentor";
import { isMentorLevel, MENTOR_QUESTION_MAX, type MentorAnswer, type MentorFailure, type MentorLevel } from "@/lib/ai/mentor-shared";
import { requireChatUser } from "@/lib/chat/server";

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
  return outcome.ok ? { status: "done", question, level, value: outcome.value } : { status: "error", question, level, reason: outcome.reason };
}
