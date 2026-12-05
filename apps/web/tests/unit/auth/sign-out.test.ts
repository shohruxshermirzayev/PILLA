import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSessionCookies, signOut } from "@/lib/auth/sign-out";
import { EnvironmentError } from "@/lib/env";
import { isSessionCookie, SESSION_COOKIE_NAME, sessionCookieName, sessionCookieOptions } from "@/lib/supabase/session-cookie";

/** Xotiradagi cookie ombori: yozilgan har bir cookie sozlamasi bilan saqlanadi. */
const memoryCookies = (initial: Record<string, string>) => {
  const values = new Map(Object.entries(initial));
  const written: { name: string; value: string; options?: Record<string, unknown> }[] = [];
  return {
    written,
    store: {
      getAll: () => [...values].map(([name, value]) => ({ name, value })),
      set: (name: string, value: string, options?: Record<string, unknown>) => {
        written.push({ name, value, options });
        if (value === "") values.delete(name);
        else values.set(name, value);
      },
    },
    names: () => [...values.keys()].sort(),
  };
};

const sessionClient = (error: unknown = null) => {
  const scopes: unknown[] = [];
  const client = {
    auth: {
      signOut: async (options: unknown) => {
        scopes.push(options);
        return { error };
      },
    },
  };
  return { client: client as unknown as SupabaseClient, scopes };
};

describe("seans cookie'si", () => {
  it("seansga tegishli nomlar: asosiy, bo'laklari va kod tekshiruvchisi", () => {
    for (const name of [SESSION_COOKIE_NAME, `${SESSION_COOKIE_NAME}.0`, `${SESSION_COOKIE_NAME}.12`, `${SESSION_COOKIE_NAME}-code-verifier`]) {
      expect(isSessionCookie(name), name).toBe(true);
    }
  });

  it.each(["NEXT_LOCALE", "theme", "pilla-sessionx", "x-pilla-session", "pilla", "sb-127-auth-token", ""])(
    "boshqa cookie (%j) seansga tegishli emas",
    (name) => {
      expect(isSessionCookie(name)).toBe(false);
    },
  );

  it("cookie brauzer skriptiga yopiq, boshqa saytdan yuborilgan POST so'roviga qo'shilmaydi", () => {
    expect(sessionCookieOptions()).toMatchObject({ name: SESSION_COOKIE_NAME, httpOnly: true, sameSite: "lax", path: "/" });
  });

  describe("ishchi rejim", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("ishchi rejimda cookie faqat HTTPS orqali yuboriladi", () => {
      vi.stubEnv("NODE_ENV", "production");
      expect(sessionCookieOptions().secure).toBe(true);
    });

    it("ishlab chiqish rejimida HTTP orqali ham ishlaydi", () => {
      vi.stubEnv("NODE_ENV", "development");
      expect(sessionCookieOptions().secure).toBe(false);
    });
  });
});

describe("seans cookie'si doirasi (lokal va sinov muhitlarini ajratish)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("doira berilmasa — standart nom (asosiy muhit va mavjud seanslar o'zgarmaydi)", () => {
    vi.stubEnv("SESSION_COOKIE_SCOPE", "");
    expect(sessionCookieName()).toBe("pilla-session");
    expect(sessionCookieOptions().name).toBe("pilla-session");
  });

  it("doira `iso` — `pilla-iso-session`; asosiy muhit cookie'lari bu muhitniki emas va aksincha", () => {
    vi.stubEnv("SESSION_COOKIE_SCOPE", "iso");
    expect(sessionCookieName()).toBe("pilla-iso-session");
    expect(sessionCookieOptions().name).toBe("pilla-iso-session");
    for (const name of ["pilla-iso-session", "pilla-iso-session.0", "pilla-iso-session-code-verifier"]) expect(isSessionCookie(name), name).toBe(true);
    for (const name of ["pilla-session", "pilla-session.0", "pilla-session-code-verifier"]) expect(isSessionCookie(name), name).toBe(false);

    vi.stubEnv("SESSION_COOKIE_SCOPE", "");
    for (const name of ["pilla-iso-session", "pilla-iso-session.0"]) expect(isSessionCookie(name), name).toBe(false);
  });

  it.each(["ISO", "iso-test", "a".repeat(17), "../x", "iso session"])("noto'g'ri doira (%j) — jim e'tiborsiz qoldirilmaydi, xato", (scope) => {
    vi.stubEnv("SESSION_COOKIE_SCOPE", scope);
    expect(() => sessionCookieName()).toThrowError(EnvironmentError);
  });
});

describe("chiqish", () => {
  let logged: string[];

  beforeEach(() => {
    logged = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void logged.push(args.join(" ")));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const initial = {
    [SESSION_COOKIE_NAME + ".0"]: "bolak-0",
    [SESSION_COOKIE_NAME + ".1"]: "bolak-1",
    NEXT_LOCALE: "ru",
    theme: "dark",
  };

  it("faqat joriy seans tugatiladi: boshqa qurilmalardagi seanslar ochiq qoladi", async () => {
    const session = sessionClient();
    await signOut(session.client, memoryCookies(initial).store);
    expect(session.scopes).toEqual([{ scope: "local" }]);
  });

  it("seans cookie'lari o'chiriladi; boshqa cookie'larga tegilmaydi", async () => {
    const cookies = memoryCookies(initial);
    await signOut(sessionClient().client, cookies.store);
    expect(cookies.names()).toEqual(["NEXT_LOCALE", "theme"]);
  });

  it("o'chirishda cookie o'sha sozlamalar bilan va muddati tugagan holda yoziladi", () => {
    const cookies = memoryCookies(initial);
    clearSessionCookies(cookies.store);
    expect(cookies.written).toHaveLength(2);
    for (const cookie of cookies.written) {
      expect(cookie.value).toBe("");
      expect(cookie.options).toMatchObject({ maxAge: 0, path: "/", httpOnly: true, sameSite: "lax" });
      expect(cookie.options).not.toHaveProperty("name");
    }
  });

  it("Auth'ga yetib bo'lmasa ham foydalanuvchi shu brauzerda tizimdan chiqadi", async () => {
    const cookies = memoryCookies(initial);
    await signOut(sessionClient({ name: "AuthRetryableFetchError", status: 0 }).client, cookies.store);
    expect(cookies.names()).toEqual(["NEXT_LOCALE", "theme"]);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain("sign_out.remote_failed");
  });

  it("seans bo'lmasa ham xatosiz bajariladi", async () => {
    const cookies = memoryCookies({ NEXT_LOCALE: "uz" });
    await expect(signOut(sessionClient().client, cookies.store)).resolves.toBeUndefined();
    expect(cookies.written).toEqual([]);
  });
});
