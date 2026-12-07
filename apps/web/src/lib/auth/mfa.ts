import "server-only";
import { accessV2 } from "@pilla/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Ikki bosqichli kirish (AUTH-08, TOTP). Odatda ixtiyoriy (D-67): foydalanuvchi hisob sahifasida yoqadi; yoqilgan bo'lsa
 * kirishda kod so'raladi va rol huquqlari bazada faqat kod bilan tasdiqlangan (`aal2`) seansda amal qiladi.
 *
 * Bazadagi `staff_mfa_required` bayrog'i yoqilgan bo'lsa (production, docs/deploy/ADMIN-MFA.md), xodim (Admin, Expert)
 * uchun TOTP MAJBURIY: yoqmagan xodim avval TOTP'ni sozlaydi, rol huquqlari bazada ham ishlamaydi
 * (supabase/migrations/20261212110000_staff_mfa_required.sql). Qurilma yo'qolsa — bir martalik tiklash kodlari.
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
  /** Xodim va bazada `staff_mfa_required` yoqilgan: TOTP majburiy. */
  required: boolean;
}

export function requiresMfa(roles: readonly string[]): boolean {
  return roles.some((role) => (accessV2.ROLES_REQUIRING_MFA as readonly string[]).includes(role));
}

/**
 * TOTP yoqilmagan bo'lsa parol bilan kirgan seans yetarli (majburiy bo'lmasa); yoqilgan bo'lsa seans kod bilan
 * tasdiqlangan bo'lishi shart. Bazadagi `private.mfa_satisfied()` bilan bir xil qoida.
 */
export function mfaSatisfied(state: Pick<MfaState, "enrolled" | "verified"> & { required?: boolean }): boolean {
  if (state.required && !state.enrolled) return false;
  return !state.enrolled || state.verified;
}

/**
 * `aal` — tekshirilgan tokendagi daraja (`getClaims()` natijasi). Omillar ro'yxati Auth xizmatidan so'raladi
 * (faqat tasdiqlangan omillar).
 */
export async function loadMfaState(session: SupabaseClient, roles: readonly string[], aal: string | null): Promise<MfaState> {
  const staff = requiresMfa(roles);
  const [{ data: factors }, flag] = await Promise.all([
    session.auth.mfa.listFactors(),
    staff ? session.rpc("staff_mfa_required") : Promise.resolve({ data: false, error: null }),
  ]);
  const factorId = factors?.totp?.[0]?.id ?? null;
  // Bayroqni o'qib bo'lmasa — ehtiyot tomoni: xodim uchun majburiy deb hisoblanadi (baza baribir o'zi tekshiradi).
  const required = staff && (flag.error ? true : flag.data === true);
  return { staff, enrolled: factorId !== null, verified: aal === "aal2", factorId, required };
}

/** Yangi 10 ta tiklash kodi (eskilari bekor). Faqat aal2 seans tekshirilgandan keyin chaqiriladi. */
export async function issueRecoveryCodes(admin: SupabaseClient, userId: string): Promise<string[] | null> {
  const { data, error } = await admin.rpc("issue_mfa_recovery_codes", { p_user_id: userId });
  if (error || !Array.isArray(data)) return null;
  return data.filter((code): code is string => typeof code === "string");
}

/**
 * Tiklash kodi bilan TOTP'ni o'chirish (qurilma yo'qolgan). Kod to'g'ri bo'lsa: barcha kodlar bekor, TOTP omillari
 * o'chiriladi va BARCHA seanslar tugatiladi — foydalanuvchi parol bilan qayta kiradi va TOTP'ni qayta sozlaydi.
 */
export async function recoverWithCode(admin: SupabaseClient, userId: string, code: string): Promise<"ok" | "invalid" | "unavailable"> {
  const { data, error } = await admin.rpc("consume_mfa_recovery_code", { p_user_id: userId, p_code: code });
  if (error) return "unavailable";
  if (data !== true) return "invalid";
  const { data: listed, error: listError } = await admin.auth.admin.mfa.listFactors({ userId });
  if (listError) return "unavailable";
  for (const factor of listed?.factors ?? []) {
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
    if (deleteError) return "unavailable";
  }
  const { error: revokeError } = await admin.rpc("revoke_user_sessions", { p_user_id: userId });
  return revokeError ? "unavailable" : "ok";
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
