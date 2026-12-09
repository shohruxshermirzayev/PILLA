import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { anonymizeAccount } from "../../../src/lib/auth/anonymize-account";

const USER = "0b7f3c1e-2d4a-4b6c-8e9f-1a2b3c4d5e6f";

/** Soxta mijozlar: chaqiruvlar tartibi va javoblar. */
function fakes(options: { rpcError?: { code: string }; authError?: { status: number }; files?: string[]; listError?: boolean; removeError?: boolean } = {}) {
  const calls: string[] = [];
  let files = [...(options.files ?? [])];
  const session = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push(`rpc:${name}:${String(args.p_user_id)}`);
      return { data: null, error: options.rpcError ?? null };
    },
  } as unknown as SupabaseClient;
  const admin = {
    auth: {
      admin: {
        deleteUser: async (id: string, soft: boolean) => {
          calls.push(`deleteUser:${id}:${soft}`);
          return { data: null, error: options.authError ?? null };
        },
      },
    },
    storage: {
      from: (bucket: string) => ({
        list: async (prefix: string) => {
          calls.push(`list:${bucket}:${prefix}`);
          if (options.listError) return { data: null, error: { message: "x" } };
          return { data: files.map((name) => ({ id: name, name })), error: null };
        },
        remove: async (paths: string[]) => {
          calls.push(`remove:${bucket}:${paths.length}`);
          if (options.removeError) return { data: null, error: { message: "x" } };
          files = files.filter((name) => !paths.includes(`${USER}/${name}`));
          return { data: [], error: null };
        },
      }),
    },
  } as unknown as SupabaseClient;
  const logs: string[] = [];
  return { session, admin, calls, logs, log: (event: string, fields: Record<string, unknown>) => logs.push(`${event} ${JSON.stringify(fields)}`) };
}

describe("hisobni anonimlashtirish (Admin, audit H3)", () => {
  it("profil anonim → Auth yumshoq o'chiriladi → yopiq videolar o'chadi", async () => {
    const f = fakes({ files: ["a.mp4", "b.mp4"] });
    expect(await anonymizeAccount(f, USER)).toEqual({ ok: true, videosRemoved: 2 });
    expect(f.calls).toEqual([
      `rpc:anonymize_profile:${USER}`,
      `deleteUser:${USER}:true`,
      `list:private-videos:${USER}`,
      "remove:private-videos:2",
    ]);
  });

  it.each([
    ["PL001", "notFound"],
    ["PL003", "ownAccount"],
    ["PL004", "lastAdmin"],
    ["XX000", "failed"],
  ])("baza rad etsa (%s) Auth va fayllarga tegilmaydi → %s", async (code, error) => {
    const f = fakes({ rpcError: { code }, files: ["a.mp4"] });
    expect(await anonymizeAccount(f, USER)).toEqual({ ok: false, error });
    expect(f.calls).toEqual([`rpc:anonymize_profile:${USER}`]);
  });

  it("allaqachon anonim (PL002): faqat tozalash qayta uriniladi", async () => {
    const f = fakes({ rpcError: { code: "PL002" } });
    expect(await anonymizeAccount(f, USER)).toEqual({ ok: true, videosRemoved: 0 });
    expect(f.calls.slice(1)).toEqual([`deleteUser:${USER}:true`, `list:private-videos:${USER}`]);
  });

  it("Auth yoki Storage xatosi — cleanupFailed; jurnalda shaxsiy ma'lumot va id yo'q", async () => {
    for (const options of [{ authError: { status: 500 } }, { listError: true }, { removeError: true, files: ["a.mp4"] }]) {
      const f = fakes(options);
      expect(await anonymizeAccount(f, USER)).toEqual({ ok: false, error: "cleanupFailed" });
      expect(f.logs.join("\n")).not.toContain(USER);
    }
    // Auth hisobi allaqachon yo'q (404) — xato emas.
    expect(await anonymizeAccount(fakes({ authError: { status: 404 } }), USER)).toEqual({ ok: true, videosRemoved: 0 });
  });
});
