import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FakeSupabase, startFakeSupabase } from "../support/fake-supabase";

const KEY = "sb_publishable_namuna_kalit_0123456789";

describe("Supabase server mijozlari", () => {
  let supabase: FakeSupabase;

  beforeEach(async () => {
    supabase = await startFakeSupabase();
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", supabase.url);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", KEY);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await supabase.stop();
  });

  it("anonim mijoz muhitdagi manzil va ochiq kalit bilan ishlaydi", async () => {
    const { createSupabaseAnonClient } = await import("@/lib/supabase/server");
    const { data, error } = await createSupabaseAnonClient().rpc("health");
    expect(error).toBeNull();
    expect(data).toBe("ok");
    expect(supabase.requests.at(-1)).toMatchObject({ path: "/rest/v1/rpc/health", apikey: KEY });
  });

  it("seansli mijoz seansni berilgan cookie omboridan o'qiydi; seans bo'lmasa foydalanuvchi yo'q", async () => {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const reads: number[] = [];
    const client = createSupabaseServerClient({
      getAll: () => {
        reads.push(Date.now());
        return [];
      },
      set: () => undefined,
    });
    const { data } = await client.auth.getSession();
    expect(data.session).toBeNull();
    expect(reads.length).toBeGreaterThan(0);
  });

  it("muhit sozlanmagan bo'lsa mijoz yaratilmaydi", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const { createSupabaseAnonClient } = await import("@/lib/supabase/server");
    expect(() => createSupabaseAnonClient()).toThrowError(/SUPABASE_URL/);
  });
});
