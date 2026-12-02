import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";
import { type NextServer, startNext } from "../support/next-server";

/**
 * Ochiq portfolio sahifasi — yig'ilgan ilova haqiqiy server sifatida, Supabase o'rnida soxta server: bo'sh holat,
 * baza xatosi (xato matni chiqmaydi), guruhlar tartibi, hujjat sahifasi va topilmagan hujjat. Haqiqiy Supabase
 * bilan oqim — `tests/browser/portfolio.spec.ts`.
 */
type Messages = {
  Portfolio: {
    owner: { name: string };
    public: { empty: string; unavailable: string; retry: string; previousDocument: string; nextDocument: string };
    fields: { sections: Record<string, string>; section: string };
  };
  NotFound: { title: string };
};
const messages = (locale: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../messages/${locale}.json`, import.meta.url)), "utf8")) as Messages;
const uz = messages("uz");

const textOf = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

const row = (id: string, section: string, title: string, issuedOn: string) => ({
  id,
  category: "certificate",
  section,
  title,
  issuer: "Namuna tashkiloti",
  issued_on: issuedOn,
  description: null,
  revision: "00000000-0000-4000-8000-0000000000aa",
  page_count: 1,
  published_at: "2026-12-01T10:00:00Z",
});
const ids = {
  training: "11111111-1111-4111-8111-111111111111",
  state: "22222222-2222-4222-8222-222222222222",
  institute: "33333333-3333-4333-8333-333333333333",
  missing: "44444444-4444-4444-8444-444444444444",
};

describe("Ochiq portfolio sahifasi (veb-server)", () => {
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
  beforeEach(() => {
    supabase.portfolio.length = 0;
    supabase.setFunctionFailing("published_portfolio_achievements", false);
  });

  it("hujjat yo'q — bo'sh holat matni", async () => {
    const response = await fetch(`${server.url}/uz/portfolio`);
    expect(response.status).toBe(200);
    const text = textOf(await response.text());
    expect(text).toContain(uz.Portfolio.owner.name);
    expect(text).toContain(uz.Portfolio.public.empty);
  });

  it("baza xatosi — tushunarli xabar va qayta urinish havolasi; texnik tafsilot chiqmaydi", async () => {
    supabase.setFunctionFailing("published_portfolio_achievements", true);
    const html = await (await fetch(`${server.url}/uz/portfolio`)).text();
    const text = textOf(html);
    expect(text).toContain(uz.Portfolio.public.unavailable);
    expect(text).toContain(uz.Portfolio.public.retry);
    expect(html).not.toContain("10.0.0.5");
    expect(html).not.toContain("XX000");
  });

  it("guruhlar belgilangan tartibda, 4 tilda; kelgan tartibdan qat'i nazar", async () => {
    supabase.portfolio.push(
      row(ids.institute, "institute", "Faxriy yorliq (namuna)", "2025-09-30"),
      row(ids.training, "professional_development", "Malaka kursi (namuna)", "2025-06-08"),
      row(ids.state, "state_award", "Koʻkrak nishoni (namuna)", "2019-12-06"),
    );
    for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
      const text = textOf(await (await fetch(`${server.url}/${locale}/portfolio`)).text());
      const sections = messages(locale).Portfolio.fields.sections;
      const positions = ["state_award", "professional_development", "institute"].map((code) => text.lastIndexOf(sections[code]!));
      expect(positions.every((position) => position >= 0), locale).toBe(true);
      expect([...positions].sort((a, b) => a - b), locale).toEqual(positions);
      expect(text, locale).not.toContain(sections.international);
    }
  });

  it("hujjat sahifasi: ma'lumotlar va qo'shni hujjatlar; topilmagan va noto'g'ri id — topilmadi", async () => {
    supabase.portfolio.push(
      row(ids.state, "state_award", "Koʻkrak nishoni (namuna)", "2019-12-06"),
      row(ids.training, "professional_development", "Malaka kursi (namuna)", "2025-06-08"),
      row(ids.institute, "institute", "Faxriy yorliq (namuna)", "2025-09-30"),
    );
    const text = textOf(await (await fetch(`${server.url}/uz/portfolio/${ids.training}`)).text());
    expect(text).toContain("Malaka kursi (namuna)");
    expect(text).toContain(uz.Portfolio.fields.sections.professional_development);
    expect(text).toContain(uz.Portfolio.public.previousDocument);
    expect(text).toContain("Koʻkrak nishoni (namuna)");
    expect(text).toContain(uz.Portfolio.public.nextDocument);
    expect(text).toContain("Faxriy yorliq (namuna)");

    // Topilmagan hujjat: sahifa oqim bilan yuboriladi (cacheComponents), shuning uchun HTTP holati 200 bo'lib qoladi,
    // lekin qidiruv tizimlari uchun `noindex` va "topilmadi" mazmuni javobda bor (brauzer uni darhol ko'rsatadi —
    // tests/browser/portfolio.spec.ts). Hujjat nomi va boshqa ma'lumot chiqmaydi.
    for (const id of [ids.missing, "mavjud-emas"]) {
      const html = await (await fetch(`${server.url}/uz/portfolio/${id}`)).text();
      expect(html, id).toContain('<meta name="robots" content="noindex"/>');
      expect(html, id).toContain(uz.NotFound.title);
      expect(html, id).not.toContain("Malaka kursi (namuna)");
    }
  });
});
