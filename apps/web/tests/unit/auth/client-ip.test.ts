import { describe, expect, it } from "vitest";
import { clientIpFromForwardedFor, ipBucket } from "@/lib/auth/client-ip";

describe("so'rov egasining manzili (X-Forwarded-For)", () => {
  it("bitta ishonchli proksi: eng o'ngdagi yozuv — proksi ko'rgan haqiqiy manzil", () => {
    expect(clientIpFromForwardedFor("203.0.113.7", 1)).toBe("203.0.113.7");
    expect(clientIpFromForwardedFor("198.51.100.1, 203.0.113.7", 1)).toBe("203.0.113.7");
  });

  it("mijoz o'zi yozgan soxta manzillar hisobga olinmaydi", () => {
    // Hujumchi sarlavhaga "10.0.0.1, 10.0.0.2" yozgan; proksi uning haqiqiy manzilini o'ngga qo'shgan.
    expect(clientIpFromForwardedFor("10.0.0.1, 10.0.0.2, 203.0.113.7", 1)).toBe("203.0.113.7");
  });

  it("ikkita ishonchli proksi: o'ngdan ikkinchi yozuv", () => {
    expect(clientIpFromForwardedFor("10.0.0.1, 203.0.113.7, 192.0.2.10", 2)).toBe("203.0.113.7");
  });

  it("ro'yxat kutilganidan qisqa bo'lsa birinchi yozuv olinadi", () => {
    expect(clientIpFromForwardedFor("203.0.113.7", 3)).toBe("203.0.113.7");
  });

  it("proksi yo'q deb sozlangan bo'lsa ham eng o'ngdagi yozuv olinadi (taxminiy)", () => {
    expect(clientIpFromForwardedFor("198.51.100.1, 203.0.113.7", 0)).toBe("203.0.113.7");
  });

  it("standart holatda bitta proksi", () => {
    expect(clientIpFromForwardedFor("198.51.100.1, 203.0.113.7")).toBe("203.0.113.7");
  });

  it.each([null, undefined, "", "  ", ",", "unknown", "manzil-emas", "999.1.1.1", "203.0.113"])(
    "sarlavha yo'q yoki yaroqsiz (%j) bo'lsa manzil aniqlanmaydi",
    (header) => {
      expect(clientIpFromForwardedFor(header)).toBeNull();
    },
  );

  it("bo'shliqlar va port qismi olib tashlanadi", () => {
    expect(clientIpFromForwardedFor("  203.0.113.7  ")).toBe("203.0.113.7");
    expect(clientIpFromForwardedFor("203.0.113.7:51234")).toBe("203.0.113.7");
    expect(clientIpFromForwardedFor("[2001:db8:1:2::9]:443")).toBe("2001:db8:1:2::/64");
  });
});

describe("manzilni sanash guruhiga keltirish", () => {
  it("IPv4 manzil o'zgarmaydi", () => {
    expect(ipBucket("203.0.113.7")).toBe("203.0.113.7");
  });

  it("IPv6 manzil /64 tarmoqqa keltiriladi: bir tarmoqdagi manzillar bitta guruh", () => {
    expect(ipBucket("2001:db8:85a3:1::8a2e:370:7334")).toBe("2001:db8:85a3:1::/64");
    expect(ipBucket("2001:0DB8:85A3:0001:ffff:ffff:ffff:ffff")).toBe("2001:db8:85a3:1::/64");
    expect(ipBucket("2001:db8:85a3:2::1")).toBe("2001:db8:85a3:2::/64");
  });

  it("qisqartirilgan IPv6 manzillar to'g'ri yoyiladi", () => {
    expect(ipBucket("::1")).toBe("0:0:0:0::/64");
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0::/64");
    // Tarmoq interfeysi belgisi (%eth0) manzilning qismi emas.
    expect(ipBucket("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("IPv4 manzilning IPv6 ko'rinishi o'sha IPv4 manzilga keltiriladi", () => {
    expect(ipBucket("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });

  it.each(["", "localhost", "203.0.113.7.1", "2001:db8:::1", "<script>"])("yaroqsiz qiymat %j uchun bo'sh natija", (value) => {
    expect(ipBucket(value)).toBeNull();
  });
});
