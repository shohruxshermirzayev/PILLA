import { type ServerEnv, serverEnv } from "@/lib/env";
import {
  clientIpFromForwardedFor,
  DEFAULT_SHARED_NETWORK_FACTOR,
  ipLimitScale,
  parseSharedNetworks,
  type SharedNetworks,
} from "./client-ip";

export interface ClientNetwork {
  /**
   * So'rov egasining manzili (`TRUSTED_PROXY_COUNT` ga ko'ra), aniqlanmasa `null`. Faqat urinishlar chegarasi uchun;
   * jurnalga yozilmaydi va saqlanmaydi (bazaga faqat xeshi tushadi).
   */
  clientIp: string | null;
  /** IP chegaralari ko'paytuvchisi (`ipRule`): umumiy tarmoqdan (`RATE_LIMIT_SHARED_NETWORKS`) bo'lsa > 1. */
  ipLimitScale: number;
}

type NetworkEnv = Partial<Pick<ServerEnv, "TRUSTED_PROXY_COUNT" | "RATE_LIMIT_SHARED_NETWORKS" | "RATE_LIMIT_SHARED_NETWORK_FACTOR">>;

let parsed: { source: string | undefined; networks: SharedNetworks } | undefined;

function sharedNetworks(source: string | undefined): SharedNetworks {
  if (parsed && parsed.source === source) return parsed.networks;
  // Qiymat ishga tushishda tekshirilgan (env.ts); bu yerda yaroqsiz bo'lsa — umumiy tarmoq yo'q (qat'iy tomonga).
  const networks = parseSharedNetworks(source) ?? parseSharedNetworks(undefined)!;
  parsed = { source, networks };
  return networks;
}

/**
 * Manzil va IP chegaralari ko'paytuvchisi. Ko'paytuvchi faqat ishonchli proksi qo'shgan yozuvga qarab beriladi —
 * mijoz `X-Forwarded-For` ga umumiy tarmoq manzilini yozib chegarani chetlab o'ta olmaydi (`clientIpFromForwardedFor`).
 */
export function clientNetworkFromHeaders(headers: Pick<Headers, "get">, env: NetworkEnv = serverEnv()): ClientNetwork {
  const clientIp = clientIpFromForwardedFor(headers.get("x-forwarded-for"), env.TRUSTED_PROXY_COUNT ?? 1);
  const factor = env.RATE_LIMIT_SHARED_NETWORK_FACTOR ?? DEFAULT_SHARED_NETWORK_FACTOR;
  return { clientIp, ipLimitScale: ipLimitScale(clientIp, sharedNetworks(env.RATE_LIMIT_SHARED_NETWORKS), factor) };
}
