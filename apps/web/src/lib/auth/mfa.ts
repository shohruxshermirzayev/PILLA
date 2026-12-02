import "server-only";
import { accessV2 } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Ikki bosqichli kirish (AUTH-08, TOTP). Ixtiyoriy (D-67): foydalanuvchi hisob sahifasida yoqadi; yoqilgan bo'lsa
 * kirishda kod so'raladi va rol huquqlari bazada faqat kod bilan tasdiqlangan (`aal2`) seansda amal qiladi.
 */
export interface MfaState {
  /** Xodim roli (Admin, Expert): TOTP'ni yoqish tavsiya etiladi (majburiy emas, D-67). */
  staff: boolean;
  /** Foydalanuvchida tasdiqlangan TOTP omili bor (TOTP yoqilgan). */
  enrolled: boolean;
  /** Seans ikki bosqichli kirishdan o'tganmi. */
  verified: boolean;
  /** Tasdiqlangan TOTP omili (bo'lsa): kirishda kod shu omil bilan tekshiriladi. */
  factorId: string | null;
}

export function requiresMfa(roles: readonly string[]): boolean {
  return roles.some((role) => (accessV2.ROLES_REQUIRING_MFA as readonly string[]).includes(role));
}

/**
 * TOTP ixtiyoriy (D-67): yoqilmagan bo'lsa parol bilan kirgan seans yetarli; yoqilgan bo'lsa seans kod bilan
 * tasdiqlangan bo'lishi shart. Bazadagi `private.mfa_satisfied()` bilan bir xil qoida.
 */
export function mfaSatisfied(state: Pick<MfaState, "enrolled" | "verified">): boolean {
  return !state.enrolled || state.verified;
}

/**
 * `aal` — tekshirilgan tokendagi daraja (`getClaims()` natijasi). Omillar ro'yxati Auth xizmatidan so'raladi
 * (faqat tasdiqlangan omillar).
 */
export async function loadMfaState(session: SupabaseClient, roles: readonly string[], aal: string | null): Promise<MfaState> {
  const { data: factors } = await session.auth.mfa.listFactors();
  const factorId = factors?.totp?.[0]?.id ?? null;
  return { staff: requiresMfa(roles), enrolled: factorId !== null, verified: aal === "aal2", factorId };
}

export type TotpEnrollment = { factorId: string; qrCode: string; secret: string };

/**
 * Yangi TOTP omili. Avvalgi tugallanmagan (tasdiqlanmagan) omillar o'chiriladi: foydalanuvchi sozlashni
 * qayta boshlasa eski QR kod ishlamay qoladi.
 */
export async function startTotpEnrollment(session: SupabaseClient): Promise<TotpEnrollment | null> {
  const { data: factors, error: listError } = await session.auth.mfa.listFactors();
  if (listError) return null;
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") await session.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await session.auth.mfa.enroll({
    factorType: "totp",
    issuer: "PILLA",
    // Nom foydalanuvchi omillari orasida takrorlanmasligi kerak.
    friendlyName: `PILLA ${new Date().toISOString()}`,
  });
  if (error || !data) return null;
  return { factorId: data.id, qrCode: qrCodeDataUrl(data.totp.qr_code), secret: data.totp.secret };
}

/** Auth xizmati QR kodni SVG matni yoki tayyor `data:` manzil sifatida qaytaradi. */
export function qrCodeDataUrl(qrCode: string): string {
  return qrCode.startsWith("data:") ? qrCode : `data:image/svg+xml;utf-8,${encodeURIComponent(qrCode)}`;
}

/** Kodni tekshiradi; muvaffaqiyatli bo'lsa seans `aal2` ga ko'tariladi va cookie'ga yoziladi. */
export async function verifyTotpCode(
  session: SupabaseClient,
  factorId: string,
  code: string,
): Promise<"ok" | "invalid" | "rate_limited" | "unavailable"> {
  const { error } = await session.auth.mfa.challengeAndVerify({ factorId, code });
  if (!error) return "ok";
  if (error.status === 429) return "rate_limited";
  if (error.status === undefined || error.status === 0 || error.status >= 500) return "unavailable";
  return "invalid";
}
