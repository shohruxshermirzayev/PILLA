import { format } from "node:util";

/**
 * Tuzilgan (JSON) jurnal: `LOG_FORMAT=json` bo'lganda server ishga tushishida yoqiladi (`instrumentation-node.ts`).
 *
 * Kod bo'ylab jurnal yozuvlari allaqachon qisqa kod ko'rinishida (`[pilla-web] auth.email_recovery.mail_failed code=…`,
 * qiymatlarsiz). Bu yerda ular bitta qatorli JSON'ga o'raladi: `{"ts":…,"level":"error","service":"web","msg":…}` —
 * Docker jurnali, Loki, Grafana yoki boshqa yig'uvchi ularni maydonlar bo'yicha qidiradi. Qo'shimcha ma'lumot qo'shilmaydi
 * (so'rov tanasi, cookie, IP yo'q).
 */
export type LogLevel = "debug" | "info" | "warn" | "error";

export function jsonLogLine(level: LogLevel, service: string, args: unknown[], now: Date = new Date()): string {
  return JSON.stringify({ ts: now.toISOString(), level, service, msg: format(...args) });
}

let installed = false;

export interface LogWriter {
  out: (line: string) => void;
  err: (line: string) => void;
}

const processWriter: LogWriter = {
  out: (line) => {
    process.stdout.write(line);
  },
  err: (line) => {
    process.stderr.write(line);
  },
};

export function installJsonConsole(service: string, write: LogWriter = processWriter): void {
  if (installed) return;
  installed = true;
  const emit = (level: LogLevel, stream: "out" | "err") => (...args: unknown[]) => write[stream](`${jsonLogLine(level, service, args)}\n`);
  console.debug = emit("debug", "out");
  console.log = emit("info", "out");
  console.info = emit("info", "out");
  console.warn = emit("warn", "err");
  console.error = emit("error", "err");
}
