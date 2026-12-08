import "server-only";
import { type ServerEnv, serverEnv } from "@/lib/env";
import { formatCardNumber } from "./card-shared";

/**
 * Administrator kartasi (karta orqali to'lov, L-2). Qiymatlar FAQAT server muhitida (`PAYMENT_CARD_NUMBER` va h.k.):
 * repozitoriyda, bazada, loglarda va API javoblarida yo'q. Karta faqat to'lov oynasida (katalog sahifasi, to'lov
 * kerak bo'lgan kirgan foydalanuvchi) ko'rsatiladi. AI xizmatiga faqat oxirgi 4 raqam boradi.
 * Karta berilmasa — karta orqali to'lov o'chiq (ikkinchi qulf: bazadagi `card_payments_enabled`).
 */
export interface CardPaymentConfig {
  cardNumber: string;
  cardDisplay: string;
  last4: string;
  holder: string | null;
  phone: string | null;
  telegram: string | null;
  telegramUrl: string | null;
}

export function cardPaymentConfig(env: ServerEnv = serverEnv()): CardPaymentConfig | null {
  const number = env.PAYMENT_CARD_NUMBER;
  if (!number) return null;
  const handle = env.PAYMENT_ADMIN_TELEGRAM?.replace(/^@/, "") ?? null;
  return {
    cardNumber: number,
    cardDisplay: formatCardNumber(number),
    last4: number.slice(-4),
    holder: env.PAYMENT_CARD_HOLDER ?? null,
    phone: env.PAYMENT_ADMIN_PHONE ?? null,
    telegram: handle ? `@${handle}` : null,
    telegramUrl: handle ? `https://t.me/${handle}` : null,
  };
}
