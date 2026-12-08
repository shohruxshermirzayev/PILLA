import { BlockList, isIP } from "node:net";

/**
 * So'rov egasining IP manzili — urinishlar chegarasi uchun (AUTH-11).
 *
 * `X-Forwarded-For` ro'yxatida har bir proksi o'ziga ulangan manzilni o'ngga qo'shadi. Chapdagi
 * yozuvlarni mijozning o'zi yozgan bo'lishi mumkin, shuning uchun faqat ishonchli proksilar qo'shgan
 * qismga ishoniladi: bitta proksi bo'lsa — eng o'ngdagi yozuv, ikkita bo'lsa — o'ngdan ikkinchisi.
 *
 * Server oldida proksi bo'lmasa (`trustedProxyCount = 0`) sarlavhani mijoz to'liq boshqaradi: natija
 * faqat taxminiy. Bunday holatda ham hisob (username) bo'yicha chegara ishlaydi.
 *
 * Manzil aniqlanmasa `null`: chaqiruvchi bunday so'rovlarni bitta umumiy guruhda sanaydi.
 */
export function clientIpFromForwardedFor(header: string | null | undefined, trustedProxyCount = 1): string | null {
  if (!header) return null;
  const entries = header
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) return null;
  const index = Math.max(entries.length - Math.max(trustedProxyCount, 1), 0);
  return ipBucket(entries[index]!);
}

/**
 * Manzilni sanash uchun guruhga keltiradi: IPv4 — o'zi; IPv6 — /64 tarmoq (bitta foydalanuvchi odatda
 * butun /64 ni boshqaradi, alohida manzillarni sanash chegarani chetlab o'tishga imkon berardi).
 * Yaroqsiz qiymat uchun `null`.
 */
export function ipBucket(value: string): string | null {
  let address = value.trim();
  // "[2001:db8::1]:443" yoki "203.0.113.7:443" ko'rinishidagi port qismi olib tashlanadi.
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(address);
  if (bracketed) address = bracketed[1]!;
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(address)) address = address.slice(0, address.lastIndexOf(":"));

  const version = isIP(address);
  if (version === 4) return address;
  if (version !== 6) return null;

  const lower = address.toLowerCase().split("%")[0]!;
  // IPv4 manzilning IPv6 ko'rinishi (::ffff:203.0.113.7) — o'sha IPv4 manzil.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  if (mapped && isIP(mapped[1]!) === 4) return mapped[1]!;

  const [head = "", tail = ""] = lower.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = lower.includes("::") ? Math.max(8 - headGroups.length - tailGroups.length, 0) : 0;
  const groups = [...headGroups, ...Array<string>(missing).fill("0"), ...tailGroups];
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}

/**
 * Umumiy tarmoq uchun IP chegaralari ko'paytuvchisi (`RATE_LIMIT_SHARED_NETWORK_FACTOR` berilmasa). Universitet
 * NAT/proksisi ortida butun auditoriya bitta manzildan chiqadi: oddiy chegara semestr boshida ro'yxatdan o'tishni
 * to'xtatib qo'yardi (PRE-PRODUCTION-AUDIT-2026-12-08.md, H2).
 */
export const DEFAULT_SHARED_NETWORK_FACTOR = 20;

/** Umumiy tarmoqlar ro'yxati. `has` — `ipBucket` qaytargan qiymat (IPv4 manzil yoki IPv6 `/64` guruh) uchun. */
export interface SharedNetworks {
  readonly size: number;
  has(bucket: string): boolean;
}

/**
 * Prefiks chegaralari. IPv6 manzillar `/64` guruhda sanaladi, shuning uchun undan tor tarmoq ma'nosiz. Juda keng tarmoq
 * (IPv4 `/8` dan, IPv6 `/16` dan keng) — sozlash xatosi: IP chegarasini butun Internet uchun yumshatib qo'yardi.
 */
const PREFIX = { ipv4: { min: 8, max: 32 }, ipv6: { min: 16, max: 64 } } as const;

/**
 * `RATE_LIMIT_SHARED_NETWORKS` qiymati: vergul bilan ajratilgan tarmoqlar, masalan `203.0.113.0/24, 2001:db8:10::/48`.
 * Prefikssiz IPv4 manzil — bitta manzil (`/32`). Bo'sh yoki berilmagan — umumiy tarmoq yo'q. Yaroqsiz bo'lsa `null`.
 */
export function parseSharedNetworks(value: string | null | undefined): SharedNetworks | null {
  const list = new BlockList();
  let size = 0;
  for (const raw of (value ?? "").split(",")) {
    const entry = raw.trim();
    if (entry === "") continue;
    const match = /^([^/\s]+)(?:\/(\d{1,3}))?$/.exec(entry);
    if (!match) return null;
    const address = match[1]!;
    const family = isIP(address) === 4 ? "ipv4" : isIP(address) === 6 ? "ipv6" : null;
    if (!family) return null;
    if (match[2] === undefined && family === "ipv6") return null;
    const prefix = match[2] === undefined ? 32 : Number(match[2]);
    if (prefix < PREFIX[family].min || prefix > PREFIX[family].max) return null;
    list.addSubnet(address, prefix, family);
    size += 1;
  }
  return {
    size,
    has(bucket) {
      if (size === 0) return false;
      const address = bucket.endsWith("::/64") ? bucket.slice(0, -"/64".length) : bucket;
      const version = isIP(address);
      if (version === 0) return false;
      return list.check(address, version === 4 ? "ipv4" : "ipv6");
    },
  };
}

/** IP chegaralari uchun ko'paytuvchi: manzil umumiy tarmoqda bo'lsa `factor`, aks holda (yoki aniqlanmasa) 1. */
export function ipLimitScale(clientIp: string | null, networks: SharedNetworks, factor = DEFAULT_SHARED_NETWORK_FACTOR): number {
  return clientIp !== null && networks.has(clientIp) ? factor : 1;
}
