"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasLocale, type Locale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { isVariantScript } from "@/lib/linguistics/scripts";
import { isUuid } from "@/lib/linguistics/shared";
import { createAutoVariant } from "@/lib/linguistics/variant-drafts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Mavzuning kirill yoki yangi lotin avtomatik qoralamasini yaratish (muharrir: Admin yoki biriktirilgan Expert —
 * bazada tekshiriladi). Muvaffaqiyatli bo'lsa — yangi qoralama muharririga.
 */
export async function createVariantAction(formData: FormData): Promise<void> {
  const value = formData.get("locale");
  const locale: Locale = typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
  const id = formData.get("id");
  const script = formData.get("script");
  if (!isUuid(id) || !isVariantScript(script)) redirect(getPathname({ href: "/linguistics/manage/scripts?failed=1", locale }));
  const session = createSupabaseServerClient(await cookies());
  const result = await createAutoVariant(session, id, script);
  if (!result.ok) redirect(getPathname({ href: `/linguistics/manage/scripts?script=${script}&failed=1`, locale }));
  redirect(getPathname({ href: `/linguistics/manage/lectures/${result.lectureId}?variant=1`, locale }));
}

/** Avtomatik qoralama mutaxassis tomonidan moslashtirildi (`auto` → `manual`). */
export async function markVariantReviewedAction(formData: FormData): Promise<void> {
  const value = formData.get("locale");
  const locale: Locale = typeof value === "string" && hasLocale(routing.locales, value) ? value : routing.defaultLocale;
  const id = formData.get("id");
  const kind = formData.get("kind");
  const back = formData.get("back");
  if (!isUuid(id) || (kind !== "lecture" && kind !== "exercise" && kind !== "test" && kind !== "essay_task")) return;
  const session = createSupabaseServerClient(await cookies());
  const { error } = await session.rpc("lg_mark_variant_manual", { p_kind: kind, p_id: id });
  if (error) console.error(`[pilla-web] linguistics.variant.reviewed: ${error.code ?? "empty"}`);
  const target = typeof back === "string" && /^\/linguistics\/manage\/(lectures|exercises|tests|essays)\/[0-9a-f-]{36}$/.test(back) ? back : "/linguistics/manage";
  redirect(getPathname({ href: target, locale }));
}
