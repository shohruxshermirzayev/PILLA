import { describe, expect, it } from "vitest";
import { EnvironmentError, parseServerEnv } from "@/lib/env";

const valid = {
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789",
};

describe("Server muhit o'zgaruvchilari", () => {
  it("to'g'ri qiymatlar qabul qilinadi; maxfiy kalit majburiy emas", () => {
    expect(parseServerEnv(valid)).toEqual(valid);
    expect(parseServerEnv({ ...valid, SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789" })).toMatchObject({
      SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789",
    });
  });

  it("keraksiz o'zgaruvchilar natijaga kirmaydi", () => {
    expect(parseServerEnv({ ...valid, PATH: "/usr/bin", DATABASE_URL: "postgresql://x" })).toEqual(valid);
  });

  it("majburiy qiymat berilmagan bo'lsa xato: xabarda o'zgaruvchi nomi bor", () => {
    expect(() => parseServerEnv({})).toThrowError(EnvironmentError);
    try {
      parseServerEnv({ SUPABASE_PUBLISHABLE_KEY: valid.SUPABASE_PUBLISHABLE_KEY });
      expect.unreachable();
    } catch (error) {
      expect((error as EnvironmentError).variables).toEqual(["SUPABASE_URL"]);
      expect((error as Error).message).toContain("SUPABASE_URL");
    }
  });

  it.each(["54321", "ftp://127.0.0.1:54321", "postgresql://postgres@127.0.0.1/postgres", ""])(
    "Supabase manzili http yoki https bo'lishi shart: %s",
    (url) => {
      expect(() => parseServerEnv({ ...valid, SUPABASE_URL: url })).toThrowError(EnvironmentError);
    },
  );

  it("seans cookie'si doirasi ixtiyoriy: kichik harf va raqam, 16 belgigacha", () => {
    expect(parseServerEnv({ ...valid, SESSION_COOKIE_SCOPE: "iso" })).toMatchObject({ SESSION_COOKIE_SCOPE: "iso" });
    expect(parseServerEnv({ ...valid, SESSION_COOKIE_SCOPE: "" })).toEqual(valid);
    for (const scope of ["ISO", "iso-1", "x".repeat(17)]) {
      expect(() => parseServerEnv({ ...valid, SESSION_COOKIE_SCOPE: scope })).toThrowError(EnvironmentError);
    }
  });

  it("sinov to'lovi rejimi ixtiyoriy: faqat on yoki off", () => {
    expect(parseServerEnv({ ...valid, PAYMENTS_TEST_MODE: "on" })).toMatchObject({ PAYMENTS_TEST_MODE: "on" });
    expect(parseServerEnv({ ...valid, PAYMENTS_TEST_MODE: "" })).toEqual(valid);
    for (const mode of ["ON", "yes", "true", "1"]) {
      expect(() => parseServerEnv({ ...valid, PAYMENTS_TEST_MODE: mode })).toThrowError(EnvironmentError);
    }
  });

  it("juda qisqa kalit rad etiladi", () => {
    expect(() => parseServerEnv({ ...valid, SUPABASE_PUBLISHABLE_KEY: "qisqa" })).toThrowError(EnvironmentError);
    expect(() => parseServerEnv({ ...valid, SUPABASE_SECRET_KEY: "qisqa" })).toThrowError(EnvironmentError);
    // Bo'sh qiymat — "berilmagan" (KEY= yozilgan fayl yoki sinov serveri kalitni aniq o'chirgan).
    const blank = parseServerEnv({ ...valid, SUPABASE_SECRET_KEY: "", TRUSTED_PROXY_COUNT: "" });
    expect(blank.SUPABASE_SECRET_KEY).toBeUndefined();
    expect(blank.TRUSTED_PROXY_COUNT).toBeUndefined();
  });

  it("xato xabarida qiymatlar yo'q: faqat nomlar", () => {
    const secret = "juda-maxfiy-qiymat";
    try {
      parseServerEnv({ SUPABASE_URL: `ftp://${secret}`, SUPABASE_PUBLISHABLE_KEY: secret, SUPABASE_SECRET_KEY: secret });
      expect.unreachable();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).not.toContain(secret);
      expect((error as EnvironmentError).variables).toEqual([
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SECRET_KEY",
        "SUPABASE_URL",
      ]);
    }
  });

  it("umumiy tarmoqlar va ko'paytuvchi (H2): to'g'ri qiymatlar qabul qilinadi", () => {
    expect(
      parseServerEnv({ ...valid, RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24, 2001:db8::/48", RATE_LIMIT_SHARED_NETWORK_FACTOR: "30" }),
    ).toMatchObject({ RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24, 2001:db8::/48", RATE_LIMIT_SHARED_NETWORK_FACTOR: 30 });
  });

  it.each([
    ["RATE_LIMIT_SHARED_NETWORKS", "0.0.0.0/0"],
    ["RATE_LIMIT_SHARED_NETWORKS", "kampus"],
    ["RATE_LIMIT_SHARED_NETWORK_FACTOR", "0"],
    ["RATE_LIMIT_SHARED_NETWORK_FACTOR", "101"],
    ["RATE_LIMIT_SHARED_NETWORK_FACTOR", "2.5"],
  ])("umumiy tarmoq sozlamasi noto'g'ri (%s=%s) — xato, nomi bilan", (key, value) => {
    try {
      parseServerEnv({ ...valid, [key]: value });
      expect.unreachable();
    } catch (error) {
      expect((error as EnvironmentError).variables).toEqual([key]);
    }
  });
});
