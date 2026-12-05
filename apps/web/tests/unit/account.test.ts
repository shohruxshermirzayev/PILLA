import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveMissingProfile } from "@/lib/account";

/**
 * Profil topilmaganda sababni aniqlash (hisob sahifasi). `getClaims` tokenni faqat imzo bo'yicha tekshiradi:
 * bir xil kalitli boshqa muhitning tokeni yoki o'chirilgan hisob tokeni ham o'tadi. Sabab Auth'ning o'zidan
 * (`getUser`) so'raladi. Jurnalga faqat hodisa nomi va texnik kod yoziladi.
 */
type GetUser = Parameters<typeof resolveMissingProfile>[0]["getUser"];
const auth = (result: Awaited<ReturnType<GetUser>>) => ({ getUser: (async () => result) as GetUser });
const authError = (name: string, status: number | undefined, code?: string) =>
  Object.assign(new Error("namuna"), { name, status, code, __isAuthError: true }) as never;

describe("resolveMissingProfile", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  afterEach(() => log.mockClear());

  it("Auth'da foydalanuvchi bor — profil yo'q (ro'yxatdan o'tish yarim yo'lda uzilgan)", async () => {
    const result = await resolveMissingProfile(auth({ data: { user: { id: "u1" } as never }, error: null }));
    expect(result).toBe("missing_profile");
    expect(log).toHaveBeenCalledWith("[pilla-web] auth.account.missing_profile");
  });

  it.each([
    ["foydalanuvchi o'chirilgan yoki boshqa muhitniki", 403, "user_not_found"],
    ["seans bu Auth'da yo'q", 403, "session_not_found"],
    ["token yaroqsiz", 401, "bad_jwt"],
  ])("Auth tanimaydi (%s) — seans eskirgan", async (_label, status, code) => {
    const result = await resolveMissingProfile(auth({ data: { user: null }, error: authError("AuthApiError", status, code) }));
    expect(result).toBe("stale_session");
    expect(log).toHaveBeenCalledWith(`[pilla-web] auth.account.stale_session status=${status} code=${code}`);
  });

  it("seans umuman yo'q (xato kodsiz) — seans eskirgan", async () => {
    expect(await resolveMissingProfile(auth({ data: { user: null }, error: authError("AuthSessionMissingError", 400) }))).toBe("stale_session");
  });

  it.each([
    ["tarmoq xatosi", authError("AuthRetryableFetchError", 0)],
    ["Auth ichki xatosi", authError("AuthApiError", 503, "unexpected_failure")],
    ["holat noma'lum", authError("AuthUnknownError", undefined)],
  ])("Auth javob bermadi (%s) — xizmat vaqtincha mavjud emas, seans yopilmaydi", async (_label, error) => {
    expect(await resolveMissingProfile(auth({ data: { user: null }, error }))).toBe("unavailable");
  });

  it("jurnalda foydalanuvchi identifikatori yoki xato matni yo'q", async () => {
    await resolveMissingProfile(auth({ data: { user: null }, error: authError("AuthApiError", 403, "user_not_found") }));
    expect(String(log.mock.calls)).not.toContain("namuna");
  });
});
