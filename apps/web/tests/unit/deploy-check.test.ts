import { describe, expect, it } from "vitest";
import { deploymentFindings, formatFinding } from "@/lib/deploy-check";

/** Namuna qiymatlar — haqiqiy kalit emas. */
const good: Record<string, string> = {
  DEPLOY_ENV: "production",
  NODE_ENV: "production",
  SUPABASE_URL: "http://gateway:8000",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example_000000",
  // Boshqa testlardagi umumiy namuna: maxfiy kalit skaneri (tools/ci/scan-secrets.mjs) uni kalit deb hisoblamaydi.
  SUPABASE_SECRET_KEY: "sb_secret_namuna_kalit_0123456789",
  SITE_URL: "https://pilla.example",
  TRUSTED_PROXY_COUNT: "1",
  RATE_LIMIT_SHARED_NETWORKS: "203.0.113.0/24",
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: "465",
  SMTP_SECURE: "tls",
  SMTP_USER: "pilla.example@gmail.com",
  SMTP_PASSWORD: "abcdefghijklmnop",
  SMTP_FROM: "PILLA <pilla.example@gmail.com>",
  AI_SERVICE_URL: "http://ai:8000",
  AI_INTERNAL_SECRET: "x".repeat(48),
};

const codes = (env: Record<string, string | undefined>) => deploymentFindings(env).map((finding) => `${finding.level}:${finding.code}`);

describe("deploymentFindings — ishchi/sinov serveri sozlamasi", () => {
  it("DEPLOY_ENV berilmasa (lokal, CI) tekshiruv bajarilmaydi", () => {
    expect(deploymentFindings({ ...good, DEPLOY_ENV: undefined, PAYMENTS_TEST_MODE: "on" })).toEqual([]);
  });

  it("to'g'ri ishchi sozlama — topilma yo'q", () => {
    expect(codes(good)).toEqual([]);
  });

  it("universitet tarmoqlari (RATE_LIMIT_SHARED_NETWORKS) berilmasa — ogohlantirish (H2: kampus NAT)", () => {
    expect(codes({ ...good, RATE_LIMIT_SHARED_NETWORKS: undefined })).toEqual(["warning:RATE_LIMIT_SHARED_NETWORKS_UNSET"]);
    expect(codes({ ...good, RATE_LIMIT_SHARED_NETWORKS: "" })).toEqual(["warning:RATE_LIMIT_SHARED_NETWORKS_UNSET"]);
  });

  it("noma'lum DEPLOY_ENV — xato", () => {
    expect(codes({ ...good, DEPLOY_ENV: "prod" })).toEqual(["error:DEPLOY_ENV_INVALID"]);
  });

  it("xavfli qiymatlar xato sifatida topiladi", () => {
    const found = codes({
      ...good,
      SITE_URL: "http://localhost:3000",
      TRUSTED_PROXY_COUNT: "",
      PAYMENTS_TEST_MODE: "on",
      SUPABASE_SECRET_KEY: "",
      AI_INTERNAL_SECRET: "",
    });
    expect(found).toEqual(
      expect.arrayContaining([
        "error:SITE_URL_NOT_HTTPS",
        "error:SITE_URL_LOCAL",
        "error:TRUSTED_PROXY_COUNT_IMPLICIT",
        "error:PAYMENTS_TEST_MODE_ON",
        "error:SUPABASE_SECRET_KEY_MISSING",
        "error:AI_PARTIAL",
      ]),
    );
  });

  it("Gmail uchun oddiy parol (App Password emas) — xato; qiymat natijaga tushmaydi", () => {
    const findings = deploymentFindings({ ...good, SMTP_PASSWORD: "MyRealPassword123!" });
    expect(findings.map(formatFinding)).toEqual(["[error] MAIL_SMTP_PASSWORD_NOT_APP_PASSWORD (SMTP_PASSWORD)"]);
    expect(JSON.stringify(findings)).not.toContain("MyRealPassword123!");
  });

  it("pochta yo'q: ishchi serverda xato, sinov serverida ogohlantirish", () => {
    const noMail = { ...good, SMTP_HOST: "", SMTP_PORT: "", SMTP_SECURE: "", SMTP_USER: "", SMTP_PASSWORD: "", SMTP_FROM: "" };
    expect(codes(noMail)).toEqual(["error:SMTP_MISSING"]);
    expect(codes({ ...noMail, DEPLOY_ENV: "staging" })).toEqual(["warning:SMTP_MISSING"]);
  });

  it("bir nechta web nusxasi — umumiy (bazadagi) chegara hisobi shart", () => {
    expect(codes({ ...good, WEB_REPLICAS: "2" })).toEqual(["error:RATE_LIMIT_NOT_SHARED"]);
    expect(codes({ ...good, WEB_REPLICAS: "2", RATE_LIMIT_STORE: "database" })).toEqual([]);
    expect(codes({ ...good, WEB_REPLICAS: "0" })).toEqual(["error:WEB_REPLICAS_INVALID"]);
  });

  it("muhit sxemasi buzilgan — faqat o'zgaruvchi nomlari", () => {
    const findings = deploymentFindings({ ...good, SUPABASE_URL: "not a url" });
    expect(findings).toEqual([{ level: "error", code: "ENV_INVALID", variables: ["SUPABASE_URL"] }]);
  });

  it("NODE_ENV production emas — ogohlantirish", () => {
    expect(codes({ ...good, NODE_ENV: "development" })).toEqual(["warning:NODE_ENV_NOT_PRODUCTION"]);
  });
});
