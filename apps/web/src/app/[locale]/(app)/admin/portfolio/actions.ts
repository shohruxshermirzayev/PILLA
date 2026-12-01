"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { hasLocale } from "next-intl";
import { formText } from "@/lib/auth/form-state";
import { EnvironmentError } from "@/lib/env";
import { mapDatabaseError, type PortfolioApiError } from "@/lib/portfolio/api";
import { removeAchievementFiles } from "@/lib/portfolio/server";
import { type AchievementFieldError, isUuid, parseAchievementFields } from "@/lib/portfolio/shared";
import { routing } from "@/i18n/routing";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Admin portfoliosi amallari. Har biri Adminning o'z seansi bilan baza funksiyasini chaqiradi: ruxsat (Admin,
 * ikki bosqichli kirish), holat qoidalari va audit bazada. Bu yerda faqat kiritilgan qiymat shakli tekshiriladi.
 */
export interface PortfolioActionState {
  attempt: number;
  error?: PortfolioApiError | AchievementFieldError;
  saved?: boolean;
}

async function call(previous: PortfolioActionState, name: string, args: Record<string, unknown>): Promise<PortfolioActionState> {
  try {
    const session = createSupabaseServerClient(await cookies());
    const { error } = await session.rpc(name, args);
    if (error) {
      const mapped = mapDatabaseError(error.code);
      if (mapped === "failed") console.error(`[pilla-web] portfolio.${name}: ${error.code}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  refresh();
  return { attempt: previous.attempt + 1, saved: true };
}

export async function updateAchievementAction(previous: PortfolioActionState, formData: FormData): Promise<PortfolioActionState> {
  const id = formText(formData, "id");
  if (!isUuid(id)) return { attempt: previous.attempt + 1, error: "notFound" };
  const fields = parseAchievementFields(formData);
  if (!fields.ok) return { attempt: previous.attempt + 1, error: fields.error };
  return call(previous, "update_portfolio_achievement", {
    p_id: id,
    p_category: fields.value.category,
    p_title: fields.value.title,
    p_issuer: fields.value.issuer,
    p_issued_on: fields.value.issuedOn,
    p_description: fields.value.description,
    p_sort_order: fields.value.sortOrder,
    p_section: fields.value.section,
  });
}

export async function setAchievementStatusAction(previous: PortfolioActionState, formData: FormData): Promise<PortfolioActionState> {
  const id = formText(formData, "id");
  const status = formText(formData, "status");
  if (!isUuid(id) || (status !== "draft" && status !== "published")) return { attempt: previous.attempt + 1, error: "invalid" };
  return call(previous, "set_portfolio_achievement_status", { p_id: id, p_status: status });
}

export async function setRotationAction(previous: PortfolioActionState, formData: FormData): Promise<PortfolioActionState> {
  const id = formText(formData, "id");
  const rotation = Number(formText(formData, "rotation"));
  if (!isUuid(id) || ![0, 90, 180, 270].includes(rotation)) return { attempt: previous.attempt + 1, error: "invalid" };
  return call(previous, "set_portfolio_rotation", { p_id: id, p_rotation: rotation });
}

export async function restartPreviewsAction(previous: PortfolioActionState, formData: FormData): Promise<PortfolioActionState> {
  const id = formText(formData, "id");
  if (!isUuid(id)) return { attempt: previous.attempt + 1, error: "notFound" };
  return call(previous, "restart_portfolio_previews", { p_id: id });
}

/** O'chirish: baza qatori, keyin fayllar (Storage API). Muvaffaqiyatli bo'lsa ro'yxatga qaytadi. */
export async function deleteAchievementAction(previous: PortfolioActionState, formData: FormData): Promise<PortfolioActionState> {
  const id = formText(formData, "id");
  const requested = formText(formData, "locale");
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  if (!isUuid(id) || formText(formData, "confirm") !== "yes") return { attempt: previous.attempt + 1, error: "invalid" };
  try {
    const session = createSupabaseServerClient(await cookies());
    const { error } = await session.rpc("delete_portfolio_achievement", { p_id: id });
    if (error) {
      const mapped = mapDatabaseError(error.code);
      if (mapped === "failed") console.error(`[pilla-web] portfolio.delete: ${error.code}`);
      return { attempt: previous.attempt + 1, error: mapped };
    }
    await removeAchievementFiles(session, id);
  } catch (error) {
    if (!(error instanceof EnvironmentError)) throw error;
    console.error(`[pilla-web] ${error.message}`);
    return { attempt: previous.attempt + 1, error: "failed" };
  }
  redirect(`/${locale}/admin/portfolio?deleted=1`);
}
