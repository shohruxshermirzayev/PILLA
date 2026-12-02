import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Admin bo'limiga kirish (src/lib/admin.ts, `checkAdminAccess`) — ixtiyoriy TOTP (D-67) holatlari. Supabase o'rnida
 * soxta seans: tokendagi daraja (`aal`), faol rollar va tasdiqlangan TOTP omillari boshqariladi.
 */
type Fake = { sub: string | null; aal: string; roles: string[]; rolesError: boolean; factors: string[] };
let fake: Fake;

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseServerClient: async () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      is: () => chain,
      then: (resolve: (value: unknown) => void) =>
        resolve(fake.rolesError ? { data: null, error: { code: "XX000" } } : { data: fake.roles.map((role_code) => ({ role_code })), error: null }),
    };
    return {
      auth: {
        getClaims: async () => ({ data: fake.sub ? { claims: { sub: fake.sub, aal: fake.aal } } : null, error: null }),
        mfa: { listFactors: async () => ({ data: { totp: fake.factors.map((id) => ({ id })) }, error: null }) },
      },
      from: () => chain,
    };
  },
}));

const { checkAdminAccess } = await import("@/lib/admin");

beforeEach(() => {
  fake = { sub: "4c6d936b-eab3-4060-a3eb-006a411c6d9f", aal: "aal1", roles: ["admin"], rolesError: false, factors: [] };
});

describe("Admin bo'limiga kirish: ixtiyoriy TOTP", () => {
  it("TOTP yoqilmagan Admin — parol bilan kirgan (aal1) seansda kiradi", async () => {
    expect(await checkAdminAccess()).toMatchObject({ kind: "ok", userId: fake.sub });
  });

  it("TOTP yoqilgan Admin — kod kiritilmagan (aal1) seansda kira olmaydi (chetlab o'tib bo'lmaydi)", async () => {
    fake.factors = ["f1"];
    expect(await checkAdminAccess()).toEqual({ kind: "needs_mfa" });
  });

  it("TOTP yoqilgan Admin — kod bilan tasdiqlangan (aal2) seansda kiradi", async () => {
    fake.factors = ["f1"];
    fake.aal = "aal2";
    expect(await checkAdminAccess()).toMatchObject({ kind: "ok" });
  });

  it("Admin emas — topilmadi; kirmagan — kirish sahifasi; rollarni o'qib bo'lmasa — xizmat ishlamayapti", async () => {
    fake.roles = ["student", "expert"];
    expect(await checkAdminAccess()).toEqual({ kind: "forbidden" });
    fake.sub = null;
    expect(await checkAdminAccess()).toEqual({ kind: "signed_out" });
    fake.sub = "4c6d936b-eab3-4060-a3eb-006a411c6d9f";
    fake.rolesError = true;
    expect(await checkAdminAccess()).toEqual({ kind: "unavailable" });
  });
});
