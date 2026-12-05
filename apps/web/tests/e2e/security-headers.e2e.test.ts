import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/** Xavfsizlik sarlavhalari (D-54) — yig'ilgan ilova haqiqiy server sifatida. */
describe("xavfsizlik sarlavhalari", () => {
  let supabase: FakeSupabase;
  let server: NextServer;

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    server = await startNext({ SUPABASE_URL: supabase.url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789" });
  });
  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  const paths = ["/uz", "/uz/login", "/uz/register", "/api/health", "/uz/mavjud-emas"];

  it.each(paths)("%s: sahifani begona saytga joylab bo'lmaydi, tur almashmaydi, havola manbai cheklangan", async (path) => {
    const response = await fetch(`${server.url}${path}`, { redirect: "manual" });
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=");
    expect(response.headers.get("permissions-policy")).toContain("camera=()");
  });

  it("Content-Security-Policy: tashqi manbalar yopiq, sahifani ramkaga joylash taqiqlangan", async () => {
    const csp = (await fetch(`${server.url}/uz`)).headers.get("content-security-policy") ?? "";
    const directives = Object.fromEntries(
      csp.split(";").map((part) => {
        const [name, ...values] = part.trim().split(/\s+/);
        return [name, values.join(" ")];
      }),
    );
    expect(directives["default-src"]).toBe("'self'");
    expect(directives["script-src"]).toBe("'self' 'unsafe-inline'");
    expect(directives["connect-src"]).toBe("'self'");
    // P moduli videosi o'z serverimizdan; tanlangan faylning davomiyligini o'qish uchun blob:.
    expect(directives["media-src"]).toBe("'self' blob:");
    expect(directives["object-src"]).toBe("'none'");
    expect(directives["frame-ancestors"]).toBe("'none'");
    expect(directives["form-action"]).toBe("'self'");
    expect(directives["base-uri"]).toBe("'self'");
    // Ishchi rejimda `eval` yo'q.
    expect(csp).not.toContain("unsafe-eval");
  });
});
