import { createHmac } from 'node:crypto';

/**
 * Ishlab turgan Supabase to'plamiga HTTP so'rovlar (REST API va Auth) — faqat to'liq yo'lda.
 *
 * Sozlama muhitdan olinadi (`supabase status -o env` beradigan qiymatlar). Berilmagan bo'lsa
 * `apiConfig()` `null` qaytaradi va API testlari o'tkazib yuboriladi: jarayon ichidagi bazada
 * REST API yo'q.
 */
export interface ApiConfig {
  url: string;
  /** Brauzerga beriladigan ochiq kalit. */
  publicKey: string;
  /** Faqat serverda turadigan maxfiy kalit. */
  secretKey: string;
}

export function apiConfig(): ApiConfig | null {
  const url = process.env.SUPABASE_API_URL;
  const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secretKey || !process.env.SUPABASE_DB_URL) return null;
  return { url, publicKey, secretKey };
}

export interface ApiResponse<T = unknown> {
  status: number;
  body: T;
}

export interface RequestOptions {
  method?: string;
  /** `apikey` sarlavhasi; ko'rsatilmasa ochiq kalit. */
  key?: string;
  /** Foydalanuvchi tokeni; ko'rsatilmasa kalitning o'zi yuboriladi (kalit egasi nomidan so'rov). */
  token?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function request<T = unknown>(
  config: ApiConfig,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const key = options.key ?? config.publicKey;
  const response = await fetch(`${config.url}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${options.token ?? key}`,
      ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body: body as T };
}

/** RFC 6238 (TOTP, HMAC-SHA1, 30 soniya, 6 raqam): ikki bosqichli kirishdan haqiqatan o'tish uchun. */
export function totp(base32Secret: string, time = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of base32Secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  }
  const bytes = (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30_000)));
  const digest = createHmac('sha1', Buffer.from(bytes)).update(counter).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}
