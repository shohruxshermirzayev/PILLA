import { createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Next.js serveri → AI xizmati ichki so'rov imzosi (AI-01 shartnomasi: `apps/ai/src/pilla_ai/internal_auth.py`).
 *
 *   bodyDigest = hex(SHA-256(tana))
 *   message    = "v1" \n METHOD \n path \n query \n timestamp \n nonce \n userId \n bodyDigest
 *   signature  = hex(HMAC-SHA256(AI_INTERNAL_SECRET, message))
 *
 * Faqat serverda ishlatiladi: sir brauzerga chiqmaydi (`NEXT_PUBLIC_` siz). Bu modul faqat imzo; AI chaqiruvi
 * (L mentori va boshqalar) hali ulanmagan — tasdiqlangan prompt va vazifa manzili (AI-03) kerak.
 */
export const AI_SIGNATURE_VERSION = "v1";
export const AI_MIN_SECRET_LENGTH = 32;

export interface AiSignatureInput {
  secret: string;
  method: string;
  path: string;
  /** `?` belgisiz; bo'lmasa bo'sh satr. */
  query: string;
  timestamp: number;
  nonce: string;
  userId: string;
  body: string | Uint8Array;
}

const NONCE_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export function signAiRequest(input: AiSignatureInput): string {
  if (input.secret.length < AI_MIN_SECRET_LENGTH) throw new Error("AI_INTERNAL_SECRET too short");
  if (!NONCE_PATTERN.test(input.nonce)) throw new Error("invalid nonce");
  if (input.userId.length < 1 || input.userId.length > 128) throw new Error("invalid user id");
  if (input.path.includes("?")) throw new Error("path must not contain a query");
  const digest = createHash("sha256").update(input.body).digest("hex");
  const message = [AI_SIGNATURE_VERSION, input.method.toUpperCase(), input.path, input.query, String(input.timestamp), input.nonce, input.userId, digest].join("\n");
  return createHmac("sha256", input.secret).update(message).digest("hex");
}

/** So'rov sarlavhalari: har chaqiruvga yangi nonce va joriy vaqt. */
export function aiRequestHeaders(input: Omit<AiSignatureInput, "timestamp" | "nonce"> & { timestamp?: number; nonce?: string }): Record<string, string> {
  const timestamp = input.timestamp ?? Math.floor(Date.now() / 1000);
  const nonce = input.nonce ?? randomBytes(18).toString("base64url");
  const signature = signAiRequest({ ...input, timestamp, nonce });
  return {
    "X-Pilla-Timestamp": String(timestamp),
    "X-Pilla-Nonce": nonce,
    "X-Pilla-User": input.userId,
    "X-Pilla-Signature": signature,
  };
}
