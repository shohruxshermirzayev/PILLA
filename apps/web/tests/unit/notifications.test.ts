import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  badgeCount,
  EXPERT_MODULES,
  isNotificationId,
  isSafeNotificationLink,
  NOTIFICATION_KINDS,
  notificationMessageKey,
  notificationText,
  pickKey,
  PRACTICE_ITEMS,
} from "@/lib/notifications/shared";

const MIGRATION = readFileSync(new URL("../../../../supabase/migrations/20261207130000_notifications.sql", import.meta.url), "utf8");
// L-1 yozma javob qarori bildirishnomasini funksiyaning o'zi yozadi: tur = 'linguistics.essay_' || qaror.
const ESSAYS = readFileSync(new URL("../../../../supabase/migrations/20261207160000_linguistic_essays.sql", import.meta.url), "utf8");
// Karta to'lovi cheki: Adminlarga yangi chek, foydalanuvchiga qaror — funksiyalarning o'zi yozadi.
const CARD = readFileSync(new URL("../../../../supabase/migrations/20261213100000_card_payments.sql", import.meta.url), "utf8");

describe("bildirishnomalar: umumiy yordamchilar", () => {
  it("havola faqat ilova ichidagi nisbiy manzil (bazadagi cheklov bilan bir xil)", () => {
    for (const link of ["/app", "/projects", "/integration/0190f2a0-1234-7abc-8def-0123456789ab", "/practice/0190f2a0-1234-7abc-8def-0123456789ab?tab=assessment"]) {
      expect(isSafeNotificationLink(link)).toBe(true);
    }
    for (const link of ["//evil.example", "https://evil.example", "/a//b", "javascript:alert(1)", "/a b", "app", "", "/\\evil", `/${"a".repeat(300)}`, null, 42]) {
      expect(isSafeNotificationLink(link)).toBe(false);
    }
  });

  it("tur → tarjima kaliti; noma'lum tur — umumiy matn", () => {
    expect(notificationMessageKey("registration.approved")).toBe("registration_approved");
    expect(notificationMessageKey("practice.assessment_confirmed")).toBe("practice_assessment_confirmed");
    expect(notificationMessageKey("projects.changes_requested")).toBe("projects_changes_requested");
    expect(notificationMessageKey("chat.thread_started")).toBe("other");
    expect(notificationMessageKey(undefined)).toBe("other");
  });

  it("har bir tur uchun to'rt tilda matn bor; baza xaritasi yozadigan turlar ro'yxat bilan bir xil", () => {
    for (const locale of ["uz", "uz-Cyrl", "ru", "en"]) {
      const kinds = (JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as { Notifications: { kinds: Record<string, string> } }).Notifications.kinds;
      for (const kind of NOTIFICATION_KINDS) expect(kinds[notificationMessageKey(kind)], `${locale}: ${kind}`).toBeTruthy();
      expect(kinds.other).toBeTruthy();
    }
    const fromSql = new Set([...MIGRATION.matchAll(/'((?:registration|observation|integration|projects|practice|experts)\.[a-z_]+)'/g)].map((m) => m[1]));
    // Xaritadagi audit amallari (`v_kind := new.action` — tur = amal) ham turlar qatorida.
    if (ESSAYS.includes("'linguistics.essay_' || p_decision") && /p_decision not in \('accepted', 'returned'\)/.test(ESSAYS)) {
      fromSql.add("linguistics.essay_accepted");
      fromSql.add("linguistics.essay_returned");
    }
    for (const match of CARD.matchAll(/'(payments\.receipt_[a-z_]+)'/g)) fromSql.add(match[1]!);
    for (const kind of NOTIFICATION_KINDS) expect(fromSql.has(kind), kind).toBe(true);
  });

  it("karta to'lovi: Adminga ism, loyiha, summa va AI xulosasi (noma'lum xulosa — umumiy); foydalanuvchiga loyiha nomi", () => {
    const t = (key: string, values?: Record<string, string>) => `${key}${values ? JSON.stringify(values) : ""}`;
    expect(notificationText(t, "payments.receipt_submitted", { user_name: "Elyor Xaridorov", project_title: "Qo'llanma", amount_uzs: 10000, verdict: "suspicious" })).toBe(
      'kinds.payments_receipt_submitted{"user":"Elyor Xaridorov","project":"Qo\'llanma","amount":"10 000","verdict":"verdicts.suspicious"}',
    );
    expect(notificationText(t, "payments.receipt_submitted", { verdict: "approved", amount_uzs: "x" })).toContain('"verdict":"verdicts.other"');
    expect(notificationText(t, "payments.receipt_rejected", { project_title: "Qo'llanma" })).toBe('kinds.payments_receipt_rejected{"project":"Qo\'llanma"}');
  });

  it("metadata qiymati ro'yxatda bo'lmasa — `other`", () => {
    expect(pickKey(PRACTICE_ITEMS, "lesson")).toBe("lesson");
    expect(pickKey(PRACTICE_ITEMS, "<script>")).toBe("other");
    expect(pickKey(EXPERT_MODULES, "innovative_lessons")).toBe("innovative_lessons");
    expect(pickKey(EXPERT_MODULES, 1)).toBe("other");
  });

  it("identifikator va belgi soni", () => {
    expect(isNotificationId("0190F2A0-1234-7ABC-8DEF-0123456789AB")).toBe(true);
    expect(isNotificationId("../x")).toBe(false);
    expect(badgeCount(7)).toBe("7");
    expect(badgeCount(120)).toBe("99+");
  });
});
