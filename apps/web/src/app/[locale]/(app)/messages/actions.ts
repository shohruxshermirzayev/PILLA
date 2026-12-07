"use server";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { allowChatRequest, CHAT_RATE } from "@/lib/chat/server";
import { CHAT_LIMITS, type ChatError, cleanBody, isChatId, isChatStatus, mapChatError } from "@/lib/chat/shared";
import { EnvironmentError } from "@/lib/env";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Ichki chat amallari. Har biri foydalanuvchining o'z seansi bilan baza funksiyasini chaqiradi: kim nimani ko'ra va
 * yoza olishi, yopiq suhbat, chegaralar (daqiqasiga 20 xabar, soatiga 10 suhbat) va audit — bazada.
 * `client` — forma ochilganda yaratilgan identifikator: ikki marta bosilsa ham xabar bir marta yoziladi.
 */
export interface ChatActionState {
  attempt: number;
  error?: ChatError;
  field?: string;
  done?: boolean;
}

type RpcResult = { ok: true; data: unknown } | { ok: false; error: ChatError; hint?: string };

async function userSession(): Promise<SupabaseClient | null> {
  try {
    return await getSupabaseServerClient();
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return null;
  }
}

async function rpc(name: string, args: Record<string, unknown>): Promise<RpcResult> {
  const session = await userSession();
  if (!session) return { ok: false, error: "failed" };
  const { data: claims } = await session.auth.getClaims();
  const subject = claims?.claims?.sub ? String(claims.claims.sub) : null;
  if (!subject) return { ok: false, error: "signedOut" };
  if (!(await allowChatRequest(CHAT_RATE.write, subject)).ok) return { ok: false, error: "rateLimited" };
  const { data, error } = await session.rpc(name, args);
  if (error) {
    const mapped = mapChatError(error.code, error.hint);
    if (mapped === "failed") console.error(`[pilla-web] chat.${name}: ${String(error.code).slice(0, 40)}`);
    return { ok: false, error: mapped, hint: typeof error.hint === "string" ? error.hint : undefined };
  }
  return { ok: true, data };
}

const localeOf = (formData: FormData): Locale => {
  const value = formData.get("locale");
  return typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
};
const field = (formData: FormData, name: string) => formData.get(name);
const clientId = (formData: FormData) => {
  const value = field(formData, "client");
  return isChatId(value) ? value.toLowerCase() : randomUUID();
};
const fail = (previous: ChatActionState, error: ChatError, hint?: string): ChatActionState => ({ attempt: previous.attempt + 1, error, field: hint });

/** Yangi suhbat: talaba — Admin jamoasiga; Admin — tanlangan foydalanuvchiga (`owner`). */
export async function startThread(previous: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const subject = cleanBody(field(formData, "subject")).replace(/\s+/g, " ");
  const body = cleanBody(field(formData, "body"));
  if (subject.length < CHAT_LIMITS.subjectMin || subject.length > CHAT_LIMITS.subjectMax) return fail(previous, "invalid", "subject");
  if (body.length < 1 || body.length > CHAT_LIMITS.bodyMax) return fail(previous, "invalid", "body");
  const owner = field(formData, "owner");
  if (owner !== null && owner !== "" && !isChatId(owner)) return fail(previous, "invalid", "owner");
  const result = await rpc("ch_start_thread", {
    p_subject: subject,
    p_body: body,
    p_client: clientId(formData),
    p_owner: typeof owner === "string" && owner ? owner.toLowerCase() : null,
  });
  if (!result.ok) return fail(previous, result.error, result.hint);
  redirect(getPathname({ href: `/messages/${String(result.data)}`, locale: localeOf(formData) }));
}

export async function sendMessage(previous: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const thread = field(formData, "thread");
  if (!isChatId(thread)) return fail(previous, "notFound");
  const body = cleanBody(field(formData, "body"));
  if (body.length < 1 || body.length > CHAT_LIMITS.bodyMax) return fail(previous, "invalid", "body");
  const result = await rpc("ch_send", { p_thread: thread.toLowerCase(), p_body: body, p_client: clientId(formData) });
  if (!result.ok) return fail(previous, result.error, result.hint);
  refresh();
  return { attempt: previous.attempt + 1, done: true };
}

/** Yopish (egasi yoki Admin) va qayta ochish (faqat Admin). */
export async function setThreadStatus(previous: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const thread = field(formData, "thread");
  const status = field(formData, "status");
  if (!isChatId(thread) || !isChatStatus(status)) return fail(previous, "invalid");
  const result = await rpc("ch_set_status", { p_thread: thread.toLowerCase(), p_status: status });
  if (!result.ok) return fail(previous, result.error, result.hint);
  refresh();
  return { attempt: previous.attempt + 1, done: true };
}

/** Moderatsiya: xabarni yashirish (faqat Admin, sabab bilan; audit bazada). */
export async function hideMessage(previous: ChatActionState, formData: FormData): Promise<ChatActionState> {
  const message = field(formData, "message");
  const reason = cleanBody(field(formData, "reason"));
  if (!isChatId(message)) return fail(previous, "notFound");
  if (reason.length < 3 || reason.length > 500) return fail(previous, "invalid", "reason");
  const result = await rpc("ch_hide_message", { p_message: message.toLowerCase(), p_reason: reason });
  if (!result.ok) return fail(previous, result.error, result.hint);
  refresh();
  return { attempt: previous.attempt + 1, done: true };
}
