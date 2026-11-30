import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * Ochiq sayt — yig'ilgan ilova haqiqiy server sifatida: to'rt til, til prefiksi, topilmagan sahifa.
 * Matnlar tarjima fayllaridan olinadi: test sahifada aynan o'sha matn chiqishini tekshiradi.
 */
const LOCALES = ["uz", "uz-Cyrl", "ru", "en"] as const;

const messages = (locale: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url)), "utf8")) as {
    Home: { hero: { title: string }; modules: Record<string, { name: string }> };
  };

/** HTML ichidagi matn: teglar olib tashlanadi, belgilar asl holiga keltiriladi. */
const textOf = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("Ochiq sayt (veb-server)", () => {
  let supabase: FakeSupabase;
  let server: NextServer;

  beforeAll(async () => {
    supabase = await startFakeSupabase();
    server = await startNext({
      SUPABASE_URL: supabase.url,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_namuna_kalit_0123456789",
    });
  });

  afterAll(async () => {
    await server?.stop();
    await supabase?.stop();
  });

  it.each(LOCALES)("bosh sahifa %s tilida: til belgisi, sarlavha va besh modul", async (locale) => {
    const response = await fetch(`${server.url}/${locale}`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`lang="${locale}"`);
    const text = textOf(html);
    const expected = messages(locale);
    expect(text).toContain(expected.Home.hero.title);
    for (const code of ["pedagogy", "integration", "linguistics", "projects", "practice"]) {
      expect(text, code).toContain(expected.Home.modules[code]!.name);
    }
  });

  it("oʻzbek kirill sahifasi kirill yozuvida, lekin brend va modul harflari lotincha", async () => {
    const text = textOf(await (await fetch(`${server.url}/uz-Cyrl`)).text());
    expect(text).toContain("Ўрганувчидан ўргатувчига");
    expect(text).toContain("PILLA");
    expect(text).toContain("P → I → L → L → A");
    expect(text).not.toContain("П → И → Л → Л → А");
  });

  it("til prefiksi yoʻq manzil standart tilga yoʻnaltiriladi", async () => {
    const response = await fetch(`${server.url}/`, { redirect: "manual" });
    expect([307, 308]).toContain(response.status);
    expect(new URL(response.headers.get("location") ?? "", server.url).pathname).toBe("/uz");
  });

  it("brauzer tili rus boʻlsa rus tiliga yoʻnaltiriladi", async () => {
    const response = await fetch(`${server.url}/`, { redirect: "manual", headers: { "Accept-Language": "ru-RU,ru;q=0.9" } });
    expect(new URL(response.headers.get("location") ?? "", server.url).pathname).toBe("/ru");
  });

  it.each(LOCALES)("mavjud boʻlmagan sahifa %s tilida 404 qaytaradi va indekslanmaydi", async (locale) => {
    const response = await fetch(`${server.url}/${locale}/bunday-sahifa-yoq`);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('<meta name="robots" content="noindex"/>');
    // Sahifa matni ("topilmadi" xabari) brauzerda JavaScript bilan chiziladi: birinchi HTML javobida u yoʻq
    // (K-13). Brauzerda tekshirilgan (2026-11-30); avtomatik brauzer testi Playwright bilan qoʻshiladi.
  });

  it("kichik harfli yoki katta harfli til prefiksi toʻgʻri yozilishiga yoʻnaltiriladi (cheksiz yoʻnaltirishsiz)", async () => {
    const lower = await fetch(`${server.url}/uz-cyrl`, { redirect: "manual" });
    expect(new URL(lower.headers.get("location") ?? "", server.url).pathname).toBe("/uz-Cyrl");
    const upper = await fetch(`${server.url}/RU`, { redirect: "manual" });
    expect(new URL(upper.headers.get("location") ?? "", server.url).pathname).toBe("/ru");
    // Yoʻnaltirishlar oxir-oqibat sahifaga yetadi.
    expect((await fetch(`${server.url}/uz-cyrl`)).status).toBe(200);
  });

  it("nomaʼlum til prefiksi topilmaydi", async () => {
    expect((await fetch(`${server.url}/de`)).status).toBe(404);
  });
});
