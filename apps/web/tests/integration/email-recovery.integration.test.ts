import { authIdentifier } from "@pilla/shared";
import { apiConfig, type ApiConfig, createAuthAccount, removeTestAccounts } from "@pilla/supabase/test-support/api";
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Email orqali parolni tiklash — haqiqiy Supabase va haqiqiy SMTP (lokal Mailpit) bilan, oxirigacha:
 * so'rov → bazada token → nodemailer orqali xat → Mailpit'dan havola → yangi parol → shu parol bilan kirish.
 * Xat tashqariga chiqmaydi. `SUPABASE_*`, `SMTP_HOST`/`SMTP_PORT` (Mailpit SMTP) va `MAILPIT_URL` berilmasa o'tkaziladi.
 */
const config = apiConfig();
const mailpit = process.env.MAILPIT_URL?.replace(/\/+$/, "");
const smtpReady = Boolean(process.env.SMTP_HOST && process.env.SMTP_PORT && mailpit);
const SITE = "https://pilla.sinov.invalid";

const memoryCookies = () => {
  const values = new Map<string, string>();
  return {
    getAll: () => [...values].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (value === "" || options?.maxAge === 0) values.delete(name);
      else values.set(name, value);
    },
  };
};

describe.skipIf(!config || !smtpReady)("email orqali tiklash: haqiqiy Supabase + SMTP (Mailpit)", () => {
  const api = config as ApiConfig;
  const suffix = randomBytes(5).toString("hex");
  const startedAt = new Date();
  const created: string[] = [];
  let database: pg.Client;
  let counter = 0;

  let lib: typeof import("@/lib/auth/email-recovery");
  let signInWithUsername: typeof import("@/lib/auth/sign-in").signInWithUsername;
  let createRateLimiter: typeof import("@/lib/auth/rate-limit").createRateLimiter;
  let createSupabaseAdminClient: typeof import("@/lib/supabase/admin").createSupabaseAdminClient;
  let createSupabaseServerClient: typeof import("@/lib/supabase/server").createSupabaseServerClient;
  let createMailer: typeof import("@/lib/email/mailer").createMailer;

  const oldPassword = `Kitob-${randomBytes(9).toString("base64url")}`;
  const newPassword = `Daftar-${randomBytes(9).toString("base64url")}`;
  const nextIp = () => `198.51.100.${(counter += 1)}`;
  const phone = () => `+99897${String(Number.parseInt(suffix.slice(0, 5), 16) % 100_000).padStart(5, "0")}${String((counter += 1)).padStart(2, "0")}`;

  const createUser = async (label: string, options: { verified: boolean }) => {
    const username = `er_${label}_${suffix}`;
    const email = `er-${label}-${suffix}@pilla.test`;
    const id = await createAuthAccount(api, authIdentifier(username), oldPassword);
    created.push(id);
    await database.query(
      `insert into public.profiles (id, username, phone, status, first_name, last_name, email, email_verified_at)
       values ($1, $2, $3, 'active', 'Sinov', 'Foydalanuvchi', $4, $5)`,
      [id, username, phone(), email, options.verified ? new Date().toISOString() : null],
    );
    return { id, username, email };
  };

  /** Javobdan keyin bajariladigan xat yuborish (serverda `after()`): test javobni olgach uni kutib oladi. */
  const request = async (identifier: string) => {
    const admin = createSupabaseAdminClient();
    const deferred: (() => Promise<void>)[] = [];
    const result = await lib.requestEmailRecovery(
      {
        admin,
        limiter: createRateLimiter(admin),
        clientIp: nextIp(),
        mailer: createMailer(),
        siteUrl: SITE,
        locale: "uz",
        compose: ({ link, username }) => ({ to: "", subject: "PILLA: parolni tiklash", text: `${username}\n${link}` }),
        defer: (task) => void deferred.push(task),
      },
      { identifier },
    );
    for (const task of deferred) await task();
    return result;
  };
  const complete = (token: string, password = newPassword) => {
    const admin = createSupabaseAdminClient();
    return lib.completeEmailRecovery({ admin, limiter: createRateLimiter(admin), clientIp: nextIp() }, { token, password, passwordConfirm: password });
  };
  const signIn = async (username: string, secret: string) => {
    const admin = createSupabaseAdminClient();
    return signInWithUsername(
      { session: createSupabaseServerClient(memoryCookies()), limiter: createRateLimiter(admin), clientIp: nextIp() },
      { username, password: secret },
    );
  };

  /** Mailpit'dan shu manzilga kelgan xatlar (eng yangisi birinchi). */
  const inbox = async (email: string) => {
    const response = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    if (!response.ok) throw new Error(`Mailpit: ${response.status}`);
    const body = (await response.json()) as { messages: { ID: string }[] };
    return Promise.all(
      body.messages.map(async (message) => {
        const full = await fetch(`${mailpit}/api/v1/message/${message.ID}`);
        return (await full.json()) as { Text: string; Subject: string; To: { Address: string }[]; From: { Address: string } };
      }),
    );
  };
  const linkToken = (text: string) => /\/uz\/recover\/email#token=([0-9a-f]{64})/.exec(text)?.[1] ?? null;

  beforeAll(async () => {
    vi.stubEnv("SUPABASE_URL", api.url);
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", api.publicKey);
    vi.stubEnv("SUPABASE_SECRET_KEY", api.secretKey);
    vi.stubEnv("SMTP_FROM", process.env.SMTP_FROM ?? "PILLA <no-reply@pilla.test>");
    lib = await import("@/lib/auth/email-recovery");
    ({ signInWithUsername } = await import("@/lib/auth/sign-in"));
    ({ createRateLimiter } = await import("@/lib/auth/rate-limit"));
    ({ createSupabaseAdminClient } = await import("@/lib/supabase/admin"));
    ({ createSupabaseServerClient } = await import("@/lib/supabase/server"));
    ({ createMailer } = await import("@/lib/email/mailer"));
    database = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
    await database.connect();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (!database) return;
    try {
      // Tokenlar, xavfsizlik hodisalari va audit yozuvlari ham shu yerda (supabase/tests/support/api.ts CLEANUP_STEPS).
      await removeTestAccounts(database, api, created);
    } finally {
      try {
        await database.query("delete from private.rate_limits where window_start >= $1::timestamptz - interval '1 hour'", [startedAt.toISOString()]);
      } finally {
        await database.end();
      }
    }
  });

  it("xat Mailpit'ga keladi; havola bilan yangi parol o'rnatiladi; eski parol ishlamaydi; havola ikkinchi marta ishlamaydi", async () => {
    const user = await createUser("ok", { verified: true });
    expect(await request(user.username)).toEqual({ ok: true, value: { sent: true } });

    const messages = await inbox(user.email);
    expect(messages).toHaveLength(1);
    expect(messages[0]!.To.map((to) => to.Address)).toEqual([user.email]);
    expect(messages[0]!.Text).toContain(user.username);
    expect(messages[0]!.Text).toContain(`${SITE}/uz/recover/email#token=`);
    const token = linkToken(messages[0]!.Text);
    expect(token).toMatch(/^[0-9a-f]{64}$/);

    expect(await complete(token!)).toEqual({ ok: true, value: { userId: user.id } });
    expect((await signIn(user.username, newPassword)).ok).toBe(true);
    expect(await signIn(user.username, oldPassword)).toMatchObject({ ok: false, code: "INVALID_CREDENTIALS" });
    expect(await complete(token!, `${newPassword}-2`)).toEqual({ ok: false, code: "RECOVERY_LINK_INVALID" });
  });

  it("tasdiqlanmagan email va noma'lum hisob: javob bir xil, xat yuborilmaydi", async () => {
    const user = await createUser("unverified", { verified: false });
    expect(await request(user.email)).toEqual({ ok: true, value: { sent: true } });
    expect(await request(`er_yoq_${suffix}`)).toEqual({ ok: true, value: { sent: true } });
    expect(await inbox(user.email)).toEqual([]);
  });

  it("username'ga o'xshash parol tokenni yoqmaydi: shu havola bilan keyin kuchli parol o'rnatiladi", async () => {
    const user = await createUser("weak", { verified: true });
    await request(user.email);
    const token = linkToken((await inbox(user.email))[0]!.Text)!;
    expect(await complete(token, `${user.username}1`)).toMatchObject({ ok: false, fields: { password: "same_as_username" } });
    expect(await complete(token)).toEqual({ ok: true, value: { userId: user.id } });
  });

  it("yangi so'rov avvalgi havolani bekor qiladi", async () => {
    const user = await createUser("renew", { verified: true });
    await request(user.username);
    const first = linkToken((await inbox(user.email))[0]!.Text)!;
    await request(user.username);
    const all = await inbox(user.email);
    expect(all).toHaveLength(2);
    const second = all.map((message) => linkToken(message.Text)).find((token) => token !== first)!;
    expect(await complete(first)).toEqual({ ok: false, code: "RECOVERY_LINK_INVALID" });
    expect(await complete(second)).toEqual({ ok: true, value: { userId: user.id } });
  });
});
