import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildHealthReport, checkDatabase } from "@/lib/health";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";

const KEY = "sb_publishable_namuna_kalit_0123456789";

describe("Salomatlik tekshiruvi (mantiq)", () => {
  let supabase: FakeSupabase;
  const client = () =>
    createClient(supabase.url, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  beforeEach(async () => {
    supabase = await startFakeSupabase();
  });
  afterEach(async () => {
    await supabase.stop();
  });

  it('baza javob bersa — "up"; so\'rov ochiq kalit bilan salomatlik funksiyasiga ketadi', async () => {
    expect(await checkDatabase(client())).toBe("up");
    expect(supabase.requests).toEqual([{ method: "POST", path: "/rest/v1/rpc/health", apikey: KEY }]);
  });

  it('REST xizmati xato qaytarsa — "down"', async () => {
    supabase.setMode("error");
    expect(await checkDatabase(client())).toBe("down");
  });

  it('kutilmagan javob kelsa — "down"', async () => {
    supabase.setMode("wrong");
    expect(await checkDatabase(client())).toBe("down");
  });

  it('ulanib bo\'lmasa — "down" (xato tashqariga otilmaydi)', async () => {
    const unreachable = client();
    await supabase.stop();
    expect(await checkDatabase(unreachable)).toBe("down");
  });

  it('javob vaqt chegarasidan oshsa — "down"', async () => {
    supabase.setMode("slow");
    const started = Date.now();
    expect(await checkDatabase(client(), 200)).toBe("down");
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('hisobot: baza "up" bo\'lsa holat "ok", aks holda "degraded"', () => {
    const now = new Date("2026-11-30T05:00:00.000Z");
    expect(buildHealthReport("up", now)).toEqual({
      status: "ok",
      service: "pilla-web",
      time: "2026-11-30T05:00:00.000Z",
      checks: { database: "up" },
    });
    expect(buildHealthReport("down", now)).toMatchObject({ status: "degraded", checks: { database: "down" } });
  });
});
