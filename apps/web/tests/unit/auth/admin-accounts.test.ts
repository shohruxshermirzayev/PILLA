import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminAccount, parseAdminAccount, unusablePassword, usernameBase } from "@/lib/auth/admin-accounts";

const USER_ID = "0191d2f0-7b5e-7c1a-9f3e-0123456789ab";
const CODE = "ABCD-EFGH-JKLM";

type RpcReply = { data?: unknown; error?: { code?: string } | null; status?: number };

/** Supabase mijozining shu oqimda ishlatiladigan qismi: RPC javobi funksiya bilan (argumentga qarab), chaqiruvlar yoziladi. */
function fakeClient(rpc: Record<string, (args: Record<string, unknown>) => RpcReply> = {}, auth: { createError?: { code?: string; status?: number }; deleteError?: { code?: string } } = {}) {
  const calls: { method: string; args: unknown }[] = [];
  const client = {
    rpc: async (name: string, args: Record<string, unknown> = {}) => {
      calls.push({ method: `rpc:${name}`, args });
      const reply = rpc[name]?.(args) ?? { data: null };
      return { data: reply.data ?? null, error: reply.error ?? null, status: reply.status ?? (reply.error ? 400 : 200) };
    },
    auth: {
      admin: {
        createUser: async (attributes: Record<string, unknown>) => {
          calls.push({ method: "createUser", args: attributes });
          return auth.createError ? { data: { user: null }, error: auth.createError } : { data: { user: { id: USER_ID } }, error: null };
        },
        deleteUser: async (id: string) => {
          calls.push({ method: "deleteUser", args: id });
          return { data: {}, error: auth.deleteError ?? null };
        },
      },
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const form = (overrides: Record<string, string> = {}) => ({
  username: "",
  lastName: " Karimova ",
  firstName: "Aziza",
  patronymic: "",
  phone: "90 123 45 67",
  role: "student",
  locale: "ru",
  ...overrides,
});

const permitted = () => ({ data: true });
const created = () => ({ data: CODE });

describe("Admin emailsiz hisob ochadi", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("username ism-familiyadan; Auth hisobi tasodifiy (ko'rsatilmaydigan) parol bilan; profil Admin seansi bilan; natija — username va kod", async () => {
    const session = fakeClient({ can_manage_users: permitted, admin_create_account: created });
    const admin = fakeClient({ username_available: () => ({ data: true }) });
    const result = await createAdminAccount({ session: session.client, admin: admin.client }, form());

    expect(result).toEqual({ ok: true, value: { username: "karimova.aziza", code: CODE } });
    expect(session.calls[0]).toEqual({ method: "rpc:can_manage_users", args: {} });
    const createCall = admin.calls.find((call) => call.method === "createUser")!.args as Record<string, unknown>;
    expect(createCall).toMatchObject({ email: "karimova.aziza@users.pilla.invalid", email_confirm: true });
    expect(createCall.password).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(session.calls[1]).toEqual({
      method: "rpc:admin_create_account",
      args: {
        p_user_id: USER_ID,
        p_username: "karimova.aziza",
        p_phone: "+998901234567",
        p_first_name: "Aziza",
        p_last_name: "Karimova",
        p_patronymic: null,
        p_role: "student",
        p_locale: "ru",
      },
    });
    // Maxfiy kalitli mijoz profil va rol yozmaydi: faqat Auth va username bandligi.
    expect(admin.calls.map((call) => call.method)).toEqual(["rpc:username_available", "createUser"]);
  });

  it("ruxsat bo'lmasa Auth hisobi umuman yaratilmaydi", async () => {
    const session = fakeClient({ can_manage_users: () => ({ data: false }) });
    const admin = fakeClient();
    expect(await createAdminAccount({ session: session.client, admin: admin.client }, form())).toEqual({ ok: false, code: "NOT_PERMITTED" });
    expect(admin.calls).toEqual([]);
  });

  it("band nom — keyingi raqam bilan (karimova.aziza2, ...)", async () => {
    const session = fakeClient({ can_manage_users: permitted, admin_create_account: created });
    const taken = new Set(["karimova.aziza", "karimova.aziza2"]);
    const admin = fakeClient({ username_available: (args) => ({ data: !taken.has(String(args.p_username)) }) });
    const result = await createAdminAccount({ session: session.client, admin: admin.client }, form());
    expect(result.ok && result.value.username).toBe("karimova.aziza3");
  });

  it("Admin yozgan username band bo'lsa — maydon xatosi, Auth hisobi yaratilmaydi", async () => {
    const session = fakeClient({ can_manage_users: permitted });
    const admin = fakeClient({ username_available: () => ({ data: false }) });
    const result = await createAdminAccount({ session: session.client, admin: admin.client }, form({ username: "Aziza_K" }));
    expect(result).toEqual({ ok: false, code: "USERNAME_TAKEN", fields: { username: "taken" } });
    expect(admin.calls).toEqual([{ method: "rpc:username_available", args: { p_username: "aziza_k" } }]);
  });

  it("profil yaratilmasa Auth hisobi qaytarib o'chiriladi; band telefon — maydon xatosi", async () => {
    const session = fakeClient({ can_manage_users: permitted, admin_create_account: () => ({ error: { code: "PL011" } }) });
    const admin = fakeClient({ username_available: () => ({ data: true }) });
    const result = await createAdminAccount({ session: session.client, admin: admin.client }, form());
    expect(result).toEqual({ ok: false, code: "PHONE_TAKEN", fields: { phone: "taken" } });
    expect(admin.calls.at(-1)).toEqual({ method: "deleteUser", args: USER_ID });
  });

  it("baza ruxsat bermasa (PL001) ham Auth hisobi o'chiriladi", async () => {
    const session = fakeClient({ can_manage_users: permitted, admin_create_account: () => ({ error: { code: "PL001" } }) });
    const admin = fakeClient({ username_available: () => ({ data: true }) });
    expect(await createAdminAccount({ session: session.client, admin: admin.client }, form())).toEqual({ ok: false, code: "NOT_PERMITTED" });
    expect(admin.calls.at(-1)).toEqual({ method: "deleteUser", args: USER_ID });
  });

  it("Auth'da nom band (email_exists) — maydon xatosi; Auth ishlamasa — UNAVAILABLE", async () => {
    const session = fakeClient({ can_manage_users: permitted });
    const exists = fakeClient({ username_available: () => ({ data: true }) }, { createError: { code: "email_exists", status: 422 } });
    expect(await createAdminAccount({ session: session.client, admin: exists.client }, form())).toEqual({
      ok: false,
      code: "USERNAME_TAKEN",
      fields: { username: "taken" },
    });
    const down = fakeClient({ username_available: () => ({ data: true }) }, { createError: { status: 503 } });
    expect(await createAdminAccount({ session: session.client, admin: down.client }, form())).toEqual({ ok: false, code: "UNAVAILABLE" });
  });

  it("maydonlar tekshiriladi: Admin roli, noto'g'ri telefon va username, bo'sh ism — baza va Auth'ga murojaat yo'q", async () => {
    const session = fakeClient();
    const admin = fakeClient();
    const result = await createAdminAccount(
      { session: session.client, admin: admin.client },
      form({ role: "admin", phone: "12", username: "1abc", firstName: " ", locale: "de" }),
    );
    expect(result).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      fields: { role: "invalid", phone: "invalid", username: "invalid_start", firstName: "required", locale: "invalid" },
    });
    expect(session.calls).toEqual([]);
    expect(admin.calls).toEqual([]);
  });

  it("forma qiymatlari me'yorlanadi: bo'sh otasining ismi — null, username kichik harfga", () => {
    const parsed = parseAdminAccount(form({ patronymic: "  ", username: " Ali.V " }));
    expect(parsed).toEqual({
      ok: true,
      value: { username: "ali.v", lastName: "Karimova", firstName: "Aziza", patronymic: null, phone: "+998901234567", role: "student", locale: "ru" },
    });
  });

  it("username asosi: kirill va o'zbek harflari lotinga, belgilar olib tashlanadi, 27 belgigacha, harf bilan boshlanadi", () => {
    expect(usernameBase("Азиза", "Каримова")).toBe("karimova.aziza");
    expect(usernameBase("Gʻayrat", "Oʻrinov")).toBe("orinov.gayrat");
    expect(usernameBase("Шоҳруҳ", "Қодиров")).toBe("qodirov.shohruh");
    // «й» alohida harf (NFKD uni «и» ga ajratib yubormasin).
    expect(usernameBase("Ғайрат", "Йўлдошев")).toBe("yoldoshev.gayrat");
    expect(usernameBase("José", "Müller")).toBe("muller.jose");
    expect(usernameBase("Ali", "Valiyev-Toshmatov")).toBe("valiyevtoshmatov.ali");
    expect(usernameBase("Aleksandr", "Konstantinopolskiy-Vasilevskiy").length).toBeLessThanOrEqual(27);
    expect(usernameBase("1", "2")).toMatch(/^[a-z][a-z0-9.]{2,26}$/);
    expect(usernameBase("", "Li")).toBe("li.user");
  });

  it("ko'rsatilmaydigan parol har safar yangi va 72 baytdan qisqa", () => {
    const first = unusablePassword();
    expect(first).not.toBe(unusablePassword());
    expect(new TextEncoder().encode(first).length).toBeLessThanOrEqual(72);
  });
});
