import { describe, expect, it } from "vitest";
import { aiRequestHeaders, signAiRequest } from "../../src/lib/ai/signing";

// Kelishilgan sinov vektori — apps/ai/src/pilla_ai/internal_auth.py va apps/ai/tests/test_internal_auth.py bilan bir xil.
const VECTOR = {
  secret: "sinov-ichki-sir-faqat-test-uchun-0123456789",
  method: "POST",
  path: "/ai/_probe",
  query: "",
  timestamp: 1800000000,
  nonce: "AAAAAAAAAAAAAAAAAAAAAAAA",
  userId: "6f1c2a3e-1111-4222-8333-444455556666",
  body: "{}",
};

describe("AI ichki so'rov imzosi (AI-01 shartnomasi)", () => {
  it("kelishilgan sinov vektori bilan Python xizmati kutgan imzoni beradi", () => {
    expect(signAiRequest(VECTOR)).toBe("7fda9b13c327c2142f1657a9565591d6c91dc4928f3bbdcb2a8dd683e150f9c2");
  });

  it("tana, yo'l yoki foydalanuvchi o'zgarsa imzo o'zgaradi", () => {
    const base = signAiRequest(VECTOR);
    expect(signAiRequest({ ...VECTOR, body: '{"a":1}' })).not.toBe(base);
    expect(signAiRequest({ ...VECTOR, path: "/ai/generate" })).not.toBe(base);
    expect(signAiRequest({ ...VECTOR, userId: "boshqa" })).not.toBe(base);
  });

  it("qisqa sir, noto'g'ri nonce va so'rov satrli yo'l rad etiladi", () => {
    expect(() => signAiRequest({ ...VECTOR, secret: "qisqa" })).toThrow();
    expect(() => signAiRequest({ ...VECTOR, nonce: "qisqa" })).toThrow();
    expect(() => signAiRequest({ ...VECTOR, path: "/ai/_probe?x=1" })).toThrow();
  });

  it("sarlavhalar: har chaqiruvda yangi nonce, imzo shu nonce bilan", () => {
    const first = aiRequestHeaders({ ...VECTOR, timestamp: undefined, nonce: undefined });
    const second = aiRequestHeaders({ ...VECTOR, timestamp: undefined, nonce: undefined });
    expect(first["X-Pilla-Nonce"]).not.toBe(second["X-Pilla-Nonce"]);
    expect(first["X-Pilla-Nonce"]).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(first["X-Pilla-Signature"]).toBe(
      signAiRequest({ ...VECTOR, timestamp: Number(first["X-Pilla-Timestamp"]), nonce: first["X-Pilla-Nonce"]! }),
    );
  });
});
