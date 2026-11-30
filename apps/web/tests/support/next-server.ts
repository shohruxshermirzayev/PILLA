import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const appDir = fileURLToPath(new URL("../../", import.meta.url));
const nextBin = fileURLToPath(new URL("../../node_modules/next/dist/bin/next", import.meta.url));

/** Bo'sh portni operatsion tizimdan so'raydi. */
export async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

export interface NextServer {
  url: string;
  /** Server chiqargan matn (stdout va stderr). */
  output(): string;
  stop(): Promise<void>;
}

export interface StartedProcess {
  child: ChildProcess;
  output(): string;
  /** Jarayon tugaganda chiqish kodi bilan bajariladi. */
  exited: Promise<number | null>;
}

/**
 * Yig'ilgan ilovani ishchi rejimda (`next start`) alohida jarayon sifatida ishga tushiradi.
 * Muhit to'liq berilgan qiymatlardan iborat: sinovchi kompyuteridagi sozlamalar aralashmaydi.
 */
export function spawnNext(port: number, env: Record<string, string>): StartedProcess {
  if (!existsSync(`${appDir}.next/BUILD_ID`)) {
    throw new Error("Ilova yig'ilmagan: avval `pnpm --filter @pilla/web build` ni bajaring.");
  }
  let output = "";
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: appDir,
    env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const exited = new Promise<number | null>((resolve) => child.once("exit", (code) => resolve(code)));
  return { child, output: () => output, exited };
}

/** Serverni ishga tushiradi va u so'rovlarga javob bera boshlaguncha kutadi. */
export async function startNext(env: Record<string, string>): Promise<NextServer> {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const started = spawnNext(port, env);

  const deadline = Date.now() + 60_000;
  let ready = false;
  while (Date.now() < deadline && started.child.exitCode === null) {
    try {
      await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) });
      ready = true;
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  if (!ready) {
    started.child.kill("SIGKILL");
    throw new Error(`Server ishga tushmadi:\n${started.output()}`);
  }

  return {
    url,
    output: started.output,
    stop: async () => {
      started.child.kill("SIGTERM");
      const timer = setTimeout(() => started.child.kill("SIGKILL"), 5000);
      await started.exited;
      clearTimeout(timer);
    },
  };
}
