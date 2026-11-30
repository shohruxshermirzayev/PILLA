import { isIP } from "node:net";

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
