import { describe, expect, it } from "vitest";
import { DEFAULT_SHARED_NETWORK_FACTOR, ipBucket, ipLimitScale, parseSharedNetworks } from "@/lib/auth/client-ip";
import { clientNetworkFromHeaders } from "@/lib/auth/request";

// Umumiy tarmoq: universitet NAT/proksi manzillari — butun auditoriya bitta manzildan chiqadi (H2).
describe("umumiy tarmoqlar (RATE_LIMIT_SHARED_NETWORKS)", () => {
  it("IPv4 va IPv6 tarmoqlari vergul bilan; manzil tarmoq ichida yoki tashqarisida", () => {
    const networks = parseSharedNetworks(" 203.0.113.0/24, 2001:db8:10::/48 ")!;
    expect(networks.has("203.0.113.7")).toBe(true);
    expect(networks.has("203.0.114.7")).toBe(false);
    expect(networks.has(ipBucket("2001:db8:10:5::abcd")!)).toBe(true);
    expect(networks.has(ipBucket("2001:db8:11::1")!)).toBe(false);
  });

  it("prefikssiz IPv4 manzil — bitta manzil (/32)", () => {
    const networks = parseSharedNetworks("198.51.100.20")!;
    expect(networks.has("198.51.100.20")).toBe(true);
    expect(networks.has("198.51.100.21")).toBe(false);
  });

  it("berilmagan yoki bo'sh — umumiy tarmoq yo'q", () => {
    for (const value of [undefined, null, "", "  ", " , "]) {
      const networks = parseSharedNetworks(value)!;
      expect(networks.size).toBe(0);
      expect(networks.has("203.0.113.7")).toBe(false);
    }
  });

  it.each([
    "abc",
    "203.0.113.0/33",
    "203.0.113.0/",
    "203.0.113/24",
    "203.0.113.0/24;198.51.100.0/24",
    // IPv6 manzillar /64 guruhlarda sanaladi (ipBucket): /64 dan tor tarmoq ma'nosiz.
    "2001:db8::/80",
    "2001:db8::1",
    // Butun Internet umumiy tarmoq bo'lmaydi: IP chegarasini hamma uchun o'chirib qo'yish xatosidan.
    "0.0.0.0/0",
    "203.0.0.0/7",
    "::/0",
  ])("yaroqsiz qiymat (%s) — null", (value) => {
    expect(parseSharedNetworks(value)).toBeNull();
  });

  it("chegara ko'paytuvchisi: faqat umumiy tarmoqdagi manzil uchun", () => {
    const networks = parseSharedNetworks("203.0.113.0/24")!;
    expect(ipLimitScale("203.0.113.7", networks, 25)).toBe(25);
    expect(ipLimitScale("198.51.100.1", networks, 25)).toBe(1);
    expect(ipLimitScale(null, networks, 25)).toBe(1);
    expect(ipLimitScale("203.0.113.7", networks)).toBe(DEFAULT_SHARED_NETWORK_FACTOR);
    expect(DEFAULT_SHARED_NETWORK_FACTOR).toBe(20);
  });
});

describe("so'rov sarlavhalaridan manzil va chegara ko'paytuvchisi", () => {
  const headers = (forwardedFor: string) => new Headers({ "x-forwarded-for": forwardedFor });

  it("umumiy tarmoqdagi manzil — sozlangan ko'paytuvchi; boshqasi — 1", () => {
    const env = { TRUSTED_PROXY_COUNT: 1, RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24", RATE_LIMIT_SHARED_NETWORK_FACTOR: 30 };
    expect(clientNetworkFromHeaders(headers("10.0.0.1, 203.0.113.7"), env)).toEqual({ clientIp: "203.0.113.7", ipLimitScale: 30 });
    expect(clientNetworkFromHeaders(headers("198.51.100.1"), env)).toEqual({ clientIp: "198.51.100.1", ipLimitScale: 1 });
  });

  it("mijoz o'zi yozgan manzil umumiy tarmoqqa kirgizmaydi (faqat ishonchli proksi qo'shgan yozuv)", () => {
    const env = { TRUSTED_PROXY_COUNT: 1, RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24" };
    expect(clientNetworkFromHeaders(headers("203.0.113.7, 198.51.100.1"), env)).toEqual({ clientIp: "198.51.100.1", ipLimitScale: 1 });
  });

  it("ko'paytuvchi berilmasa — standart; tarmoqlar berilmasa — hamma uchun 1", () => {
    expect(clientNetworkFromHeaders(headers("203.0.113.7"), { RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24" })).toEqual({
      clientIp: "203.0.113.7",
      ipLimitScale: DEFAULT_SHARED_NETWORK_FACTOR,
    });
    expect(clientNetworkFromHeaders(headers("203.0.113.7"), {})).toEqual({ clientIp: "203.0.113.7", ipLimitScale: 1 });
  });
});
