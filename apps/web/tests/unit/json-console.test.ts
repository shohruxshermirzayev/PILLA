import { describe, expect, it } from "vitest";
import { installJsonConsole, jsonLogLine } from "@/lib/log/json-console";

describe("tuzilgan jurnal (LOG_FORMAT=json)", () => {
  it("bitta qatorli JSON: vaqt, daraja, xizmat, xabar", () => {
    const line = jsonLogLine("error", "web", ["[pilla-web] auth.mail_failed code=%s", "EAUTH"], new Date("2026-12-07T00:00:00Z"));
    expect(JSON.parse(line)).toEqual({ ts: "2026-12-07T00:00:00.000Z", level: "error", service: "web", msg: "[pilla-web] auth.mail_failed code=EAUTH" });
    expect(line).not.toContain("\n");
  });

  it("console chaqiruvlari JSON qatorlarga aylanadi (xato — stderr, qolgani — stdout)", () => {
    const out: string[] = [];
    const err: string[] = [];
    const original = { log: console.log, info: console.info, warn: console.warn, error: console.error, debug: console.debug };
    try {
      installJsonConsole("web", {
        out: (line) => {
          out.push(line);
        },
        err: (line) => {
          err.push(line);
        },
      });
      console.log("salom");
      console.error("yomon %d", 2);
    } finally {
      Object.assign(console, original);
    }
    expect(out.map((line) => JSON.parse(line).msg)).toEqual(["salom"]);
    expect(err.map((line) => JSON.parse(line))).toMatchObject([{ level: "error", msg: "yomon 2" }]);
  });
});
