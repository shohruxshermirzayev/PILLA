import { describe, expect, it } from "vitest";
import { isGmailHost, mailConfigProblems, normalizeSmtpPassword } from "@/lib/email/mail-config";

/** SMTP sozlamasi va Gmail (App Password) qoidalari (src/lib/email/mail-config.ts). Qiymatlar — soxta. */
const GMAIL = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: 465,
  SMTP_SECURE: "tls" as const,
  SMTP_USER: "pilla.sinov@gmail.com",
  SMTP_PASSWORD: "abcd efgh ijkl mnop",
  SMTP_FROM: "PILLA <pilla.sinov@gmail.com>",
};

describe("pochta sozlamasi", () => {
  it("SMTP_HOST yo'q — muammo yo'q (email o'chiq)", () => {
    expect(mailConfigProblems({})).toEqual([]);
  });

  it("Gmail: to'liq va to'g'ri App Password bilan — muammo yo'q; bo'sh joylar olib tashlanadi", () => {
    expect(mailConfigProblems(GMAIL)).toEqual([]);
    expect(normalizeSmtpPassword("smtp.gmail.com", "abcd efgh ijkl mnop")).toBe("abcdefghijklmnop");
    expect(normalizeSmtpPassword("mail.example.uz", "a b")).toBe("a b");
    expect(isGmailHost(" SMTP.Gmail.com ")).toBe(true);
  });

  it("Gmail: oddiy parolga o'xshagan qiymat rad etiladi (App Password 16 harf)", () => {
    for (const password of ["MeningParolim2026!", "abcd-efgh-ijkl-mnop", "abcdefghijklmno", "abcdefghijklmnopq"]) {
      expect(mailConfigProblems({ ...GMAIL, SMTP_PASSWORD: password }), password).toEqual(["SMTP_PASSWORD_NOT_APP_PASSWORD"]);
    }
  });

  it("Gmail: login, parol va yuboruvchi majburiy; yuboruvchi login manzili bo'lishi kerak", () => {
    expect(mailConfigProblems({ ...GMAIL, SMTP_USER: undefined })).toEqual(["SMTP_USER"]);
    expect(mailConfigProblems({ ...GMAIL, SMTP_PASSWORD: undefined })).toEqual(["SMTP_PASSWORD"]);
    expect(mailConfigProblems({ ...GMAIL, SMTP_FROM: undefined })).toEqual(["SMTP_FROM"]);
    expect(mailConfigProblems({ ...GMAIL, SMTP_FROM: "PILLA <no-reply@pilla.uz>" })).toEqual(["SMTP_FROM_NOT_GMAIL_USER"]);
  });

  it("tashqi serverga shifrsiz (SMTP_SECURE=off) ulanish rad etiladi; lokal Mailpit — ruxsat", () => {
    expect(mailConfigProblems({ ...GMAIL, SMTP_SECURE: "off" })).toContain("SMTP_SECURE_OFF_REMOTE");
    expect(mailConfigProblems({ SMTP_HOST: "127.0.0.1", SMTP_PORT: 54325, SMTP_SECURE: "off", SMTP_FROM: "PILLA <no-reply@pilla.test>" })).toEqual([]);
  });
});
