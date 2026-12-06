import type { SupabaseClient } from "@supabase/supabase-js";
import type { RateLimiter, RateLimitRule } from "@/lib/auth/rate-limit";
import { RateLimitUnavailableError } from "@/lib/auth/rate-limit";

/**
 * Birlik testlari uchun soxta qismlar: urinishlar hisoblagichi va Supabase mijozlari.
 * Haqiqiy Supabase bilan xuddi shu amallar `tests/integration` da sinaladi.
 */
export interface FakeLimiter extends RateLimiter {
  /** `qoida|subyekt` → urinishlar soni. */
  counts: Map<string, number>;
  /** Chaqiruvlar tartibi: `count:qoida|subyekt` yoki `record:qoida|subyekt`. */
  calls: string[];
  set(rule: RateLimitRule, subject: string, value: number): void;
  /** Bundan keyin hisoblagich "ishlamaydi" (baza javob bermayapti). */
  breakDown(): void;
}

export function fakeLimiter(): FakeLimiter {
  const counts = new Map<string, number>();
  const calls: string[] = [];
  let broken = false;
  const key = (rule: RateLimitRule, subject: string) => `${rule.name}|${subject}`;
  return {
    counts,
    calls,
    set: (rule, subject, value) => void counts.set(key(rule, subject), value),
    breakDown: () => {
      broken = true;
    },
    count: async (rule, subject) => {
      if (broken) throw new RateLimitUnavailableError();
      calls.push(`count:${key(rule, subject)}`);
      return counts.get(key(rule, subject)) ?? 0;
    },
    record: async (rule, subject) => {
      if (broken) throw new RateLimitUnavailableError();
      calls.push(`record:${key(rule, subject)}`);
      const next = (counts.get(key(rule, subject)) ?? 0) + 1;
      counts.set(key(rule, subject), next);
      return next;
    },
  };
}

export interface ServiceErrorShape {
  status?: number;
  code?: string;
  name?: string;
  message?: string;
}

type SignInOutcome = { userId: string } | { error: ServiceErrorShape };

/** Seansli mijozning kirish qismi: `signInWithPassword` chaqiruvlarini yozib boradi. */
export function fakeSessionClient(outcome: SignInOutcome | ((email: string, password: string) => SignInOutcome)) {
  const attempts: { email: string; password: string }[] = [];
  const client = {
    auth: {
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        attempts.push({ email, password });
        const result = typeof outcome === "function" ? outcome(email, password) : outcome;
        return "error" in result
          ? { data: { user: null, session: null }, error: result.error }
          : { data: { user: { id: result.userId }, session: {} }, error: null };
      },
    },
  };
  return { client: client as unknown as SupabaseClient, attempts };
}

export interface FakeAdminOptions {
  /** Har bir `createUser` chaqiruvi uchun navbatdagi javob; tugasa oxirgisi takrorlanadi. */
  createUser?: ({ id: string } | { error: ServiceErrorShape })[];
  deleteUser?: { error: ServiceErrorShape | null };
  updateUserById?: { error: ServiceErrorShape | null };
  /** RPC nomi → javob. */
  rpc?: Record<string, { data?: unknown; error?: { code?: string; message?: string; hint?: string } | null; status?: number }>;
}

/** Maxfiy kalitli mijozning ro'yxatdan o'tishda ishlatiladigan qismi; chaqiruvlarni yozib boradi. */
export function fakeAdminClient(options: FakeAdminOptions = {}) {
  const calls: { method: string; args: unknown }[] = [];
  const createResponses = [...(options.createUser ?? [{ id: "00000000-0000-7000-8000-000000000001" }])];
  const client = {
    auth: {
      admin: {
        createUser: async (attributes: unknown) => {
          calls.push({ method: "createUser", args: attributes });
          const response = createResponses.length > 1 ? createResponses.shift()! : createResponses[0]!;
          return "error" in response ? { data: { user: null }, error: response.error } : { data: { user: { id: response.id } }, error: null };
        },
        updateUserById: async (id: string, attributes: unknown) => {
          calls.push({ method: "updateUserById", args: { id, attributes } });
          return { data: {}, error: options.updateUserById?.error ?? null };
        },
        deleteUser: async (id: string) => {
          calls.push({ method: "deleteUser", args: id });
          return { data: {}, error: options.deleteUser?.error ?? null };
        },
      },
    },
    rpc: async (name: string, args: unknown) => {
      calls.push({ method: `rpc:${name}`, args });
      const response = options.rpc?.[name] ?? { data: null, error: null, status: 204 };
      return { data: response.data ?? null, error: response.error ?? null, status: response.status ?? (response.error ? 400 : 200) };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}
